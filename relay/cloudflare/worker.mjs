// The same website as relay/server.mjs, for Cloudflare. A Room passes sealed bytes on, an Account keeps one locked box. Neither can read what is inside.
import { DurableObject } from 'cloudflare:workers'
import { createHash } from 'node:crypto'
import { Accounts } from '../accounts.mjs'
import { ups } from '../count.mjs'
import { ASLEEP, BUSY, BYTES_GUEST, BYTES_HOST, Budget, FROM, IDLE, LINE, MAX_COMPUTERS, MAX_EACH, MAX_PEOPLE, MOST_GUEST, MOST_HOST, OVER, PER_DAY, PER_ROOM, allowance, hallOf, place, roomOf, untilTomorrow } from '../room.mjs'
import { box, homeRules, pageRules, boxRules, plain } from '../page.mjs'
const answer = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...plain } })
/** A film goes out in the parts the browser asks for. The file store only sends whole files, without saying how long they are, and Safari does not play those. scripts/site.mjs writes the lengths down. */
let sizes; async function clip(q, u, env) {
  const get = p => env.ASSETS.fetch(new Request(new URL(p, u))), r = await get(u.pathname), size = r.status === 200 && (sizes ||= await get('/film/sizes.json').then(x => x.ok ? x.json() : null))?.[u.pathname.slice(6)]; if (!size) return new Response(null, { status: 404 })
  const h = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=604800', ...plain }, m = (q.headers.get('range') || '').match(/^bytes=(\d*)-(\d*)$/); if (!m || !(m[1] + m[2])) return new Response(r.body, { headers: { ...h, 'content-length': String(size) } })
  let skip = m[1] ? +m[1] : Math.max(0, size - m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1, left = end - skip + 1; if (left < 1) return new Response(null, { status: 416, headers: { ...h, 'content-range': `bytes */${size}` } })
  const part = { ...h, 'content-range': `bytes ${skip}-${end}/${size}`, 'content-length': String(left) }, cut = new TransformStream({ transform(c, out) { if (skip >= c.length) { skip -= c.length; return } c = c.subarray(skip, skip + left); skip = 0; left -= c.length; out.enqueue(c); if (!left) out.terminate() } })
  const body = r.body.pipeThrough(cut); return new Response(globalThis.FixedLengthStream ? body.pipeThrough(new FixedLengthStream(+part['content-length'])) : body, { status: 206, headers: part })
}
const safe = { 'strict-transport-security': 'max-age=15552000' }, send = (w, v) => { try { w.send(v instanceof Uint8Array ? v : JSON.stringify(v)) } catch {} }, shut = (w, code = 1000) => { try { w.close(code) } catch {} }, spent = new WeakMap(), spoke = new WeakMap(), full = new Map()
/** Says “that was it for today” or “full right now” in a way the other side understands, without waking anything else. */
const done = (code = OVER) => { const { 0: theirs, 1: mine } = new WebSocketPair(); mine.accept(); mine.close(code, 'limit'); return new Response(null, { status: 101, webSocket: theirs }) }
/** An address as the hall gets it: enough to tell two apart, only for today. */
const mark = ip => ip && createHash('sha256').update(Math.floor(Date.now() / 864e5) + ' ' + ip).digest('hex').slice(0, 24), long = (q, most) => !(Number(q.headers.get('content-length') || NaN) <= most)
/** Many computers wait here, each in a room of its own, and people knock at one of them. One hall costs the same with one room or a thousand, so sharing it keeps the bill small.
 *  It may sleep while nobody talks, so what it knows is written on the lines themselves. Every search is for one room only. */
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); const part = (v, usual) => Math.max(1, Math.floor((Number(v) || usual) / Math.max(1, Number(env.HALLS) || 1))); this.most = { people: part(env.MAX_PEOPLE, MAX_PEOPLE), computers: part(env.MAX_COMPUTERS, MAX_COMPUTERS), each: Number(env.MAX_EACH) || MAX_EACH }; this.budget = new Budget(ctx.storage.kv, { day: Math.floor((Number(env.PER_DAY) || PER_DAY) / Math.max(1, Number(env.HALLS) || 1)), room: Number(env.PER_ROOM) || PER_ROOM, ...(env.PER_FROM && { from: Number(env.PER_FROM) }) }); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"ping":1}', '{"pong":1}')) }
  lines(kind, room) { return this.ctx.getWebSockets(kind + room).filter(w => w.readyState === 1).map(w => [w, w.deserializeAttachment()]) }
  host(room) { return this.lines('host', room).find(([, a]) => a.ok)?.[0] }
  /** Which of these computers are here. */
  here(rooms) { return rooms.filter(r => this.host(r)) }
  count(what = 'people') { return this.ctx.getWebSockets(what).filter(w => w.readyState === 1).length }
  full(what) { return this.count(what) >= this.most[what] }
  async fetch(q) {
    const [, kind, room] = new URL(q.url).pathname.match(/^\/(host|v)\/([0-9a-f]{32})$/), from = q.headers.get('x-from') || '', over = this.budget.take(room, LINE, from); if (over) { if (over !== 'from') this.end(over === 'all' ? null : room); return new Response(over, { status: 429 }) } const what = kind === 'v' ? 'people' : 'computers', tag = what + ' ' + from; if (from && this.count(tag) >= FROM[what]) return new Response('busy', { status: 429 }); const { 0: theirs, 1: mine } = new WebSocketPair()
    if (kind === 'v') { const all = this.lines('guest', room), h = this.host(room); if (!h) return new Response(null, { status: 503 }); if (all.length >= this.most.each || this.full('people')) return new Response('busy', { status: 429 }); let id; do id = crypto.getRandomValues(new Uint32Array(1))[0]; while (!id || all.some(([, a]) => a.id === id)); this.ctx.acceptWebSocket(mine, ['guest' + room, room + id, 'people', tag]); mine.serializeAttachment({ room, id, from }); send(h, { open: id }) }
    else { if (!this.host(room) && this.full('computers')) return new Response('busy', { status: 429 }); const waiting = this.lines('host', room).filter(([, a]) => !a.ok).sort((x, y) => x[1].at - y[1].at); while (waiting.length > 3) shut(waiting.shift()[0]); this.ctx.acceptWebSocket(mine, ['host' + room, 'computers', tag]); mine.serializeAttachment({ room, at: Date.now(), from }) }
    return new Response(null, { status: 101, webSocket: theirs })
  }
  webSocketMessage(w, m) {
    const a = w.deserializeAttachment(), { room } = a; if (m.byteLength > 70004 || m.length > 2000) return shut(w); if (!spent.has(w)) spent.set(w, a.id ? allowance(MOST_GUEST, BYTES_GUEST) : allowance(MOST_HOST, BYTES_HOST)); if (!spent.get(w)(m.byteLength)) return shut(w)
    const over = this.budget.take(room, 1, a.from); if (over === 'from') return shut(w, OVER); if (over) return this.end(over === 'all' ? null : room)
    if (a.id) { spoke.set(w, Date.now()); const h = this.host(room); if (!h || typeof m === 'string') return shut(w); const b = new Uint8Array(m), x = new Uint8Array(b.length + 4); new DataView(x.buffer).setUint32(0, a.id); x.set(b, 4); return send(h, x) }
    if (typeof m === 'string') {
      let v; try { v = JSON.parse(m) } catch { return shut(w) }
      if (!a.ok) { if (typeof v?.secret !== 'string' || !/^[0-9a-f]{64}$/.test(v.secret) || roomOf(v.secret) !== room) return shut(w); for (const [o] of this.lines('host', room)) if (o !== w) shut(o); for (const [g] of this.lines('guest', room)) shut(g); w.serializeAttachment({ ...a, ok: true }); return send(w, { room }) }
      if (Number.isInteger(v?.close)) for (const g of this.ctx.getWebSockets(room + v.close)) shut(g); return
    }
    if (!a.ok) return shut(w); const b = new Uint8Array(m); if (b.length < 5) return; const g = this.ctx.getWebSockets(room + new DataView(m).getUint32(0))[0]; if (!g) return; if (!spoke.has(g)) spoke.set(g, Date.now()); if (Date.now() - spoke.get(g) > ASLEEP) return shut(g, IDLE); send(g, b.slice(4))
  }
  /** Everyone goes home until tomorrow, or only the people of one computer. */
  end(room) { for (const w of room ? [...this.ctx.getWebSockets('host' + room), ...this.ctx.getWebSockets('guest' + room)] : this.ctx.getWebSockets()) shut(w, OVER) }
  webSocketClose(w) { shut(w); this.left(w) }
  webSocketError(w) { this.left(w) }
  left(w) { const a = w.deserializeAttachment(); if (!a) return; if (a.id) { const h = this.host(a.room); if (h) send(h, { gone: a.id }) } else if (a.ok && !this.lines('host', a.room).some(([o, x]) => o !== w && x.ok)) for (const [g] of this.lines('guest', a.room)) shut(g) }
}
export class Account extends DurableObject {
  async deed(what, v, from) {
    const s = this.ctx.storage, all = new Accounts({ get: () => s.get('account'), put: (_, a) => s.put('account', a) }); all.tries = new Map((await s.get('tries')) || []); const was = JSON.stringify([...all.tries]); let out
    try { out = [200, await all[what](v, from)] } catch (e) { if (!e.status) throw e; out = [e.status, { error: e.message }] } if (JSON.stringify([...all.tries]) !== was) { await s.put('tries', [...all.tries]); if (all.tries.size) await s.setAlarm(1000 + Math.max(...[...all.tries.values()].map(t => t.until))) } return out
  }
  /** Wrong tries are forgotten again, and a name that never had an account leaves nothing behind. */
  async alarm() { const s = this.ctx.storage, left = ((await s.get('tries')) || []).filter(([, t]) => t.until > Date.now()); if (left.length) { await s.put('tries', left); await s.setAlarm(1000 + Math.max(...left.map(([, t]) => t.until))) } else if (await s.get('account')) await s.delete('tries'); else await s.deleteAll() }
}
export default {
  async fetch(q, env) {
    const u = new URL(q.url), path = u.pathname, ip = place(q.headers.get('cf-connecting-ip'))
    // Nothing here is for reading along: a plain http address leads to the safe one.
    if (u.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) return Response.redirect('https://' + u.host + path + u.search, 301)
    const line = path.match(/^\/(host|v)\/([0-9a-f]{32})$/)
    if (line) { if (q.headers.get('upgrade') !== 'websocket') return new Response(null, { status: 426 }); const o = q.headers.get('origin'); if (o && (line[1] === 'host' || o !== u.origin)) return new Response(null, { status: 403 }); if (!(await env.LINES.limit({ key: ip })).success) return new Response(null, { status: 429 }); const hall = hallOf(line[2], env.HALLS), closed = k => (full.get(k) || 0) > Date.now(); if (closed(hall) || closed(line[2])) return done(); const h = new Headers(q.headers); h.set('x-from', mark(ip)); const r = await env.ROOMS.getByName(hall).fetch(new Request(q, { headers: h })); if (r.status !== 429) return r; const why = await r.text(); if (why === 'busy') return done(BUSY); if (why === 'from') return done(); if (full.size > 5000) full.clear(); full.set(why === 'all' ? hall : line[2], Date.now() + untilTomorrow()); return done() }
    // How many people there are. Only easelbot.com has a table for it, see scripts/online.sh. Made up versions can't fill it: a day has at most 80 rows.
    if (path === '/count') { if (q.method !== 'POST' || !env.COUNTS) return new Response(null, { status: 404 }); if (q.headers.get('origin')) return new Response(null, { status: 403 }); if (!(await env.NEW.limit({ key: 'count ' + ip })).success) return new Response(null, { status: 429 }); if (long(q, 300)) return new Response(null, { status: 413 }); let l; try { l = ups(await q.json()) } catch {} if (!l) return new Response(null, { status: 400 }); const up = env.COUNTS.prepare('INSERT INTO people (day, what, n) SELECT ?1, ?2, 1 WHERE (SELECT COUNT(*) FROM people WHERE day = ?1) < 80 OR EXISTS (SELECT 1 FROM people WHERE day = ?1 AND what = ?2) ON CONFLICT (day, what) DO UPDATE SET n = n + 1'); await env.COUNTS.batch(l.map(x => up.bind(...x))); return new Response(null, { status: 204 }) }
    if (q.method === 'POST' && /^\/(account\/(make|open|save)|online)$/.test(path)) {
      const from = q.headers.get('sec-fetch-site'); if (from && from !== 'same-origin') return answer({ error: 'Not from here.' }, 403); if (!(await env[path === '/account/make' ? 'NEW' : 'ASKS'].limit({ key: ip })).success) return answer({ error: 'Too many tries. Wait a minute.' }, 429)
      if (long(q, 1e5)) return answer({ error: 'That is too large.' }, 413); const s = await q.text(); if (s.length > 1e5) return answer({ error: 'That is too large.' }, 413); let v; try { v = JSON.parse(s) } catch { return answer({ error: 'Could not read that.' }, 400) }
      if (path === '/online') { const l = (Array.isArray(v?.rooms) ? v.rooms : []).filter(r => /^[0-9a-f]{32}$/.test(r)).slice(0, 20), halls = new Map(); for (const r of l) { const h = hallOf(r, env.HALLS); halls.set(h, [...(halls.get(h) || []), r]) } return answer({ on: (await Promise.all([...halls].map(([h, rooms]) => env.ROOMS.getByName(h).here(rooms)))).flat() }) }
      const name = String(v?.name || '').trim().toLowerCase().slice(0, 80); if (!name) return answer({ error: 'Type your account name.' }, 400); const [status, out] = await env.ACCOUNTS.getByName(name).deed(path.slice(9), v, ip); return answer(out, status)
    }
    if (u.hostname.startsWith('www.')) return Response.redirect(`https://${u.hostname.slice(4)}${path}${u.search}`, 301)
    if (path.startsWith('/film/') && q.method === 'GET') return clip(q, u, env)
    const name = path.match(/^\/([a-z0-9-]+)\/?$/)?.[1]
    const landing = path === '/' || (name && !['open', 'add', 'online', 'count'].includes(name))
    if ((q.method !== 'GET' && !(q.method === 'HEAD' && landing)) || path === '/page.html' || path === '/home.html' || path.startsWith('/pages/')) return new Response(null, { status: 404 })
    if (path === '/box.html') return new Response(box, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': boxRules, ...plain } })
    if (landing && !u.hostname.endsWith('.workers.dev')) {
      const asset = name ? `/pages/${name}.html` : '/home.html'
      const r = await env.ASSETS.fetch(new Request(new URL(asset, u), { headers: q.headers }))
      if (r.status !== 404) {
        if (name && path.endsWith('/')) return Response.redirect(u.origin + '/' + name + u.search, 301)
        const h = new Headers(r.headers)
        for (const [k, x] of Object.entries({ ...plain, ...safe, 'content-security-policy': homeRules, 'cache-control': 'no-cache, no-transform' })) h.set(k, x)
        return new Response(q.method === 'HEAD' || r.status === 304 ? null : r.body, { status: r.status, headers: h })
      }
    }
    if (landing && name) return new Response(null, { status: 404 })
    const page = path === '/' || path === '/open' || path === '/add' || /^\/r\/[0-9a-f]{32}$/.test(path), r = await env.ASSETS.fetch(new Request(new URL(page ? '/page.html' : path, u), { headers: q.headers })), h = new Headers(r.headers); for (const [k, x] of Object.entries(plain)) h.set(k, x); if (page) { for (const [k, x] of Object.entries(safe)) h.set(k, x); h.set('content-security-policy', pageRules(u.host, u.protocol === 'https:')); h.set('cache-control', 'no-cache, no-transform') } return new Response(r.body, { status: r.status, headers: h })
  }
}
