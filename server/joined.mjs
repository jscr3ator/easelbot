// Canvases of other people, opened in your own Easelbot. The page comes from this computer, everything else through a sealed line to theirs.
// When you ask your own AI, it works here, in a copy, with your own account. Only words, pictures and the changes go back.
import { createServer } from 'node:http'
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import { Caller, Remote, text as words } from '../public/tunnel.js'
import { accept } from './socket.mjs'
import { git, startHistory } from './changes.mjs'
import { isHome } from './network.mjs'
import { sealed } from './hands.mjs'
import { travels } from './mates.mjs'
import { BUSY, OVER, untilTomorrow } from '../relay/room.mjs'
const bad = (m, status = 400) => Object.assign(new Error(m), { status }), id = (n = 8) => randomBytes(n).toString('hex'), sha = s => createHash('sha256').update(s || '').digest()
/** Where a link leads. Only a safe website, or a computer at home. */
/** A link someone was sent works once. One handed over by a browser that is already in (`k`) carries that browser's own key instead. */
export function readLink(s) {
  let u; try { u = new URL(String(s).trim()) } catch { throw bad('Paste the whole link you were sent.') } const room = u.pathname.match(/^\/r\/([0-9a-f]{32})$/)?.[1], far = u.hash.match(/^#([\w-]{43})\.(k?)([0-9a-f]{48})$/), near = u.hash.match(/^#([tk])=([0-9a-f]{48})\.([\w-]{43})$/), pass = (k, v) => k === 'k' ? { key: v } : { ticket: v }, here = /^(localhost|127\.0\.0\.1)$/.test(u.hostname)
  if (room && far && (u.protocol === 'https:' || here)) return { url: `${u.protocol === 'https:' ? 'wss' : 'ws'}://${u.host}/v/${room}`, print: far[1], ...pass(far[2], far[3]) }
  if (near && u.protocol === 'http:' && (isHome(u.hostname) || here)) return { url: `ws://${u.host}/line`, print: near[3], ...pass(near[1], near[2]) }; throw bad('That is not a link to a shared canvas. Paste the whole link, with everything after the #.')
}
const body = async (q, most = 26e6) => { const l = []; let n = 0; for await (const c of q) { n += c.length; if (n > most) throw bad('That is too large.', 413); l.push(c) } return Buffer.concat(l) }
export class Joined {
  constructor({ home, boards, models, page }) { Object.assign(this, { home, boards, models, page }); this.file = join(home, 'joined.json'); this.list = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : []; this.doors = new Map(); this.runs = new Map(); this.asking = new Map() }
  save() { writeFileSync(this.file + '.tmp', JSON.stringify(this.list), { mode: 0o600 }); renameSync(this.file + '.tmp', this.file) }
  all() { return this.list.map(({ id, owner, role, at }) => ({ id, owner, role, at })) }
  dial(p) {
    if (this.rest?.get(p.url) > Date.now()) return Promise.reject(bad('The Easelbot website is full right now, or reached its limit for today. Try again later.', 503))
    return new Promise((ok, no) => { const w = new WebSocket(p.url); w.binaryType = 'arraybuffer'; const line = new Caller(p.print, b => w.readyState === 1 && w.send(b), () => {}, () => w.close()), r = new Remote(line), late = setTimeout(() => w.close(), 12000); r.ping = () => w.readyState === 1 && w.send('{"ping":1}'); w.onopen = () => line.start(); w.onmessage = e => typeof e.data === 'string' ? r.beat?.() : line.hear(new Uint8Array(e.data)); w.onerror = () => {}; w.onclose = e => { if (e.code === OVER || e.code === BUSY) (this.rest ??= new Map()).set(p.url, Date.now() + (e.code === BUSY ? 6e4 : Math.min(36e5, untilTomorrow()))); clearTimeout(late); line.stop(); no(bad('That computer is not reachable. It may be off, or sharing is off there.', 502)) }; line.ready.then(() => { clearTimeout(late); ok(r) }, e => no(bad(/not the computer/.test(e.message) ? 'The link was made for another computer, so nothing was opened.' : 'That computer is not reachable. It may be off, or sharing is off there.', 502))) })
  }
  async line(p) { const d = this.lines ??= new Map(), had = d.get(p.id); if (had) { const r = await had.catch(() => null); if (r && !r.line.dead) return r } const n = this.dial(p); d.set(p.id, n); n.then(r => { let last = Date.now(); const ask = r.ask.bind(r); r.ask = (...a) => { last = Date.now(); return ask(...a) }; const t = setInterval(() => { if (r.line.dead) return clearInterval(t); if (!r.open.size && Date.now() - last > 120000) r.line.stop() }, 30000); t.unref() }, () => d.delete(p.id)); return n } // put down again when nothing was asked for two minutes
  async ask(p, method, path, data, type = 'application/json') { const r = await (await this.line(p)).ask(method, path, { authorization: 'Bearer ' + p.key, ...(data !== undefined && { 'content-type': type }) }, data === undefined ? undefined : data instanceof Uint8Array ? data : JSON.stringify(data)); return r }
  async want(p, method, path, data, type) { const r = await this.ask(p, method, path, data, type), j = JSON.parse(words(r.body) || '{}'); if (r.status >= 400) throw bad(j.error || 'That did not work.', r.status); return j }
  async join(link) {
    const { ticket, ...at } = readLink(link), p = { id: id(), ...at }; if (!p.key) { const r = await this.dial(p), a = await r.ask('POST', '/enter', { 'content-type': 'application/json' }, JSON.stringify({ ticket })); r.line.stop(); if (a.status !== 200) throw bad('That link was already used. Ask for a new one.'); p.key = JSON.parse(words(a.body)).key }
    const { me } = await this.want(p, 'GET', '/api/state'); Object.assign(p, { owner: me.owner || me.name || 'Someone', role: me.role, at: Date.now() }); this.list = [p, ...this.list.filter(x => !(x.url === p.url && x.print === p.print))].slice(0, 40); this.save(); return this.open(p.id)
  }
  leave(i) { this.list = this.list.filter(p => p.id !== i); this.save(); this.doors.get(i)?.server.close(); this.doors.delete(i); return {} }
  /** A page of its own for each place, on this computer only and with a key of its own. */
  async open(i) {
    const p = this.list.find(p => p.id === i); if (!p) throw bad('That is no longer in your list.', 404); await this.line(p); let d = this.doors.get(i)
    if (!d) { d = { key: id(24), p, clients: new Set() }; d.server = createServer((q, r) => this.answer(d, q, r).catch(e => { if (!e.status) console.error(e.message); if (!r.headersSent) r.writeHead(e.status || 500, { 'content-type': 'application/json' }); r.end(JSON.stringify({ error: e.status ? e.message : 'The connection was lost. Try again in a moment.' })) })); d.server.on('upgrade', (q, s) => this.live(d, q, s)); d.ready = new Promise((ok, no) => d.server.once('error', no).listen(0, '127.0.0.1', ok)); this.doors.set(i, d) }
    try { await d.ready } catch (e) { if (this.doors.get(i) === d) this.doors.delete(i); throw e }
    d.server.unref(); d.port = d.server.address().port
    return { url: `http://localhost:${d.port}/#${d.key}` }
  }
  mine(d, a) { return timingSafeEqual(sha(a), sha('Bearer ' + d.key)) }
  async answer(d, q, r) {
    const u = new URL(q.url, 'http://x'), path = u.pathname, m = q.method, p = d.p, json = (v, c = 200) => r.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(v)); if (![`localhost:${d.port}`, `127.0.0.1:${d.port}`].includes(q.headers.host)) return r.writeHead(403).end()
    r.setHeader('x-content-type-options', 'nosniff'); r.setHeader('referrer-policy', 'no-referrer'); if (m === 'GET' && this.page(path, r, d.port)) return
    if (m === 'GET' && /^\/shots\/[0-9a-f]{32}\.png$/.test(path)) { const x = await this.ask(p, 'GET', path); if (x.status !== 200) return r.writeHead(404).end(); return r.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, max-age=31536000, immutable' }).end(x.body) }
    if (m === 'GET' && /^\/panel\/[0-9a-f]{32}$/.test(path)) { const x = await this.ask(p, 'GET', path + u.search); return r.writeHead(x.status === 200 ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': sealed }).end(x.body) }
    if (!path.startsWith('/api/')) return r.writeHead(404).end(); if (!this.mine(d, q.headers.authorization)) return json({ error: 'This browser is not signed in.' }, 401); if (q.headers.origin && ![`http://localhost:${d.port}`, `http://127.0.0.1:${d.port}`].includes(q.headers.origin)) return json({ error: 'Not from here.' }, 403)
    const data = m === 'GET' ? undefined : await body(q), act = path.match(/^\/api\/boards\/([0-9a-f]{16})\/(prompt|notes|stop|asks)(?:\/([\w-]+))?$/), type = q.headers['content-type'] || 'application/json'
    if (m === 'GET' && path === '/api/state') { const s = await this.want(p, 'GET', '/api/state'); for (const b of s.boards) this.dress(p, b); delete s.version; s.me = { ...s.me, joined: true, ...((s.me.role === 'ask' || s.me.role === 'bring') && { mine: await this.models().catch(() => ({ models: [] })) }) }; return json(s) }
    if (act && m === 'POST') {
      const [, i, what, sub] = act, run = this.runs.get(p.id + i), b = data.length ? JSON.parse(data) : {}
      if (what === 'asks' && run?.board && this.boards.boards.get(run.board)?.asks.some(a => a.id === sub)) { await this.boards.answer(run.board, sub, b); return json({}) } if (what === 'stop' && run) { run.stopped = true; if (run.board) await this.boards.stop(run.board).catch(() => {}); return json({}) }
      if ((what === 'prompt' || what === 'notes') && b.mine) { await this.work(p, i, b, what === 'notes'); return json({}) }
    }
    const x = await this.ask(p, m, path + u.search, data, type); r.writeHead(x.status, { 'content-type': x.headers['content-type'] || 'application/json', 'cache-control': 'no-store' }).end(x.body)
  }
  /** Questions from your own AI show up on the shared canvas, but only for you. */
  dress(p, b) { const run = this.runs.get(p.id + b.id), own = run?.board && this.boards.boards.get(run.board); if (own?.asks.length) b.asks = own.asks; return b }
  live(d, q, sock) {
    const names = [`localhost:${d.port}`, `127.0.0.1:${d.port}`]; if (q.url !== '/live' || !names.includes(q.headers.host) || !names.some(n => q.headers.origin === 'http://' + n)) return sock.destroy()
    accept(q, sock, (first, c) => {
      if (typeof first?.key !== 'string' || !this.mine(d, 'Bearer ' + first.key)) return false; let r = null, over = false; const wait = []; let beat; c.gone = () => { over = true; clearInterval(beat); d.clients.delete(c); r?.line.stop() }; c.hear = m => r ? r.tell(JSON.stringify(m)) : wait.length < 50 && wait.push(m)
      this.dial(d.p).then(x => { if (over) return x.line.stop(); r = x; beat = setInterval(x.ping, 30000); x.beat = () => c.send({ type: 'hi' }); const hear = m => { if (m.type === 'many') return m.list.forEach(hear); if (m.type === 'board') { d.last = (d.last || new Map()).set(m.board.id, m.board); this.dress(d.p, m.board) } c.send(m) }; x.news = t => hear(JSON.parse(t)); x.gone = () => c.close(); x.tell(JSON.stringify({ key: d.p.key })); for (const m of wait) x.tell(JSON.stringify(m)); d.clients.add(c) }, () => c.close()); return true
    })
  }
  /** The words and files come from someone else's computer, so your AI asks you before it starts any program or opens a website.
   *  One request for your own AI: fetch a fresh copy, work in it, keep the others up to date, send the changes. */
  async work(p, i, { text, mine, think, frame, shot, path, box }, note) {
    if (/^\s*[!/]/.test(text || '')) throw bad('Write it as a normal request.'); const at = p.id + i, list = (await this.models()).models, model = list.find(m => m.id === mine.id && m.providerID === mine.providerID); if (!model) throw bad('Pick one of your models first.')
    if (this.runs.has(at)) throw bad('Your AI is still working here.')
    const run = { p, i, shots: new Map(), at }; this.runs.set(at, run)
    try {
      const got = await this.want(p, 'POST', `/api/boards/${i}/own`, { text, ai: model.name, ...(note && { note: { frame, shot, path, box } }) }); run.turn = got.turn; run.base = `/api/boards/${i}/own/${got.turn}`; const dir = join(this.home, 'joined', p.id, i); await this.fill(dir, got.files, run)
      const known = this.boards.boards.get(p.boards?.[i]), before = sharedHistory(p.owner, got.before)
      if (known && existsSync(dir)) { run.board = known.id; if (known.model?.id !== model.id || known.model?.providerID !== model.providerID || known.think !== think) await this.boards.patch(known.id, { model: { id: model.id, providerID: model.providerID }, ...(think && { think }) }).catch(() => {}); if (known.trust !== 'careful') await this.boards.patch(known.id, { trust: 'careful' }); await this.boards.prompt(known.id, got.say, before) }
      else { const b = await this.boards.create({ text: got.say, model: { id: model.id, providerID: model.providerID }, dir, think, trust: 'careful', hidden: at, extra: before }); run.board = b.id; (p.boards ??= {})[i] = b.id; this.save() }
      if (run.stopped) await this.boards.stop(run.board).catch(() => {}); this.pulse(run)
    } catch (e) { this.runs.delete(at); if (run.turn) await this.want(p, 'POST', run.base + '/done', { failed: 'Their AI could not start.' }).catch(() => {}); throw e }
  }
  /** Their files, written as if a stranger had sent them: no paths that lead out, nothing that steers an AI or runs by itself. */
  async fill(dir, files, run) {
    if (!Array.isArray(files) || files.length > 3000) throw bad('That project could not be copied.'); mkdirSync(dir, { recursive: true, mode: 0o700 }); for (const e of readdirSync(dir)) if (e !== '.git') rmSync(join(dir, e), { recursive: true, force: true, maxRetries: 9, retryDelay: 100 })
    let n = 0; for (const f of files) { if (typeof f?.path !== 'string' || typeof f.data !== 'string' || !travels(f.path)) continue; const d = Buffer.from(f.data, 'base64'); n += d.length; if (n > 3e7) throw bad('That project is too large.'); const to = join(dir, f.path); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, d, { mode: f.run ? 0o755 : 0o644 }) }
    if (!existsSync(join(dir, '.git'))) await startHistory(dir); await git(dir, 'add', '-A'); await git(dir, '-c', 'user.name=Easelbot', '-c', 'user.email=easelbot@localhost', '-c', 'commit.gpgsign=false', 'commit', '-q', '--no-verify', '--allow-empty', '-m', 'As it was'); run.from = (await git(dir, 'rev-parse', 'HEAD')).trim(); run.dir = dir
  }
  /** Something changed in the copy's canvas. */
  heard(m) { const b = m.board || this.boards.boards.get(m.id), run = b?.hidden && this.runs.get(b.hidden); if (!run) return; const d = this.doors.get(run.p.id), sig = JSON.stringify(b.asks); if (m.board && sig !== run.sig) { run.sig = sig; const last = d?.last?.get(run.i); if (last) for (const c of d.clients) c.send({ type: 'board', board: { ...last, asks: b.asks } }) } this.pulse(run) }
  pulse(run) { if (run.busy) { run.more = true; return } clearTimeout(run.t); run.t = setTimeout(() => { run.busy = true; this.tell(run).catch(e => { run.fails = (run.fails || 0) + 1; if (e.status === 409 || e.status === 401 || run.fails > 12) { this.runs.delete(run.at); if (run.board) this.boards.stop(run.board).catch(() => {}) } }).finally(() => { run.busy = false; if (this.runs.has(run.at)) { if (run.more) { run.more = false; this.pulse(run) } else run.t = setTimeout(() => this.pulse(run), 4000) } }) }, 450) }
  async tell(run) {
    const b = this.boards.boards.get(run.board); if (!b) throw bad('gone', 409); const v = this.boards.view(b), t = v.turns.at(-1), over = b.status !== 'working', frames = v.frames.filter(f => f.turn === t.id).map(f => ({ id: f.id, shot: f.shot || f.id, w: f.w, h: f.h, view: f.view })), say = { reply: t.reply, trail: (t.trail || []).slice(-120), stages: t.stages, todo: t.todo, plan: t.plan, files: t.files, sites: t.sites, frames, live: v.live && { ...v.live, draft: undefined } }
    let s = JSON.stringify(say).replaceAll(JSON.stringify(run.dir + sep).slice(1, -1), '').replaceAll(JSON.stringify(run.dir).slice(1, -1), 'the project'); for (const [, x] of s.matchAll(/"([0-9a-f]{32})"/g)) if (!run.shots.has(x)) { const f = join(this.home, 'shots', x + '.png'); if (!existsSync(f)) { run.shots.set(x, ''); continue } run.shots.set(x, (await this.want(run.p, 'POST', run.base + '/shot', readFileSync(f), 'image/png')).shot) }
    s = s.replace(/"([0-9a-f]{32})"/g, (m, x) => `"${run.shots.get(x) ?? ''}"`); const back = await this.want(run.p, 'POST', run.base, Buffer.from(s)); run.fails = 0; if (back.stop && !run.stopped) { run.stopped = true; await this.boards.stop(run.board).catch(() => {}) } if (!over) return
    let patch = ''; if (b.status !== 'failed') { await git(run.dir, 'add', '-A', '-N'); patch = await git(run.dir, 'diff', '--binary', '--no-ext-diff', '--no-textconv', '--no-color', run.from) } this.runs.delete(run.at); clearTimeout(run.t)
    await this.want(run.p, 'POST', run.base + '/done', Buffer.from(JSON.stringify(b.status === 'failed' ? { failed: 'Their AI ran into a problem' + (run.stopped ? '.' : ': ' + String(b.error || '').slice(0, 200)) } : { patch }))).catch(e => { console.error('own AI:', e.message) })
  }
}

export const sharedHistory = (owner, before) => before.length ? `\n\n(Current shared copy. Changes go back to ${owner}. Prior requests for context only:\n${before.map(t => `- ${t.text}`).join('\n')})` : ''
