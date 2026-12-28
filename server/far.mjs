// Reaching this Easelbot from anywhere. It calls out to a relay, never opens a port, and everything it sends is sealed for the person at the other end.
import { createServer, request } from 'node:http'
import { randomBytes } from 'node:crypto'
import { saved } from './saved.mjs'
import { renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ASK, ASK_BODY, CLOSE, Host, NEWS, SAY, SAY_BODY, TELL, identity, makeIdentity, text } from '../public/tunnel.js'
import { BUSY, OVER, roomOf, untilTomorrow } from '../relay/room.mjs'
import { makeTickets } from './tickets.mjs'
const keep = ['authorization', 'content-type'], back = ['content-type', 'x-left-out']
export const relayAt = u => { let x; try { x = new URL(u) } catch { throw Object.assign(new Error('That is not a web address.'), { status: 400 }) } if (x.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(x.hostname)) throw Object.assign(new Error('A relay needs a safe address that starts with https.'), { status: 400 }); return x.origin }
/** A name longer than about 100 bytes is cut off by the system, and then two Easelbots could meet at the same one. */
export const socketIn = dir => { const name = `easelbot-${randomBytes(8).toString('hex')}.sock`, at = join(dir, name); return Buffer.byteLength(at) < 100 ? at : join('/tmp', name) }
export class Far {
  /** `handle(net)` answers requests and `live(net)` takes live connections, exactly as on the home network. */
  constructor({ home, site = '', handle, live, changed = () => {} }) {
    this.file = join(home, 'far.json'); this.net = { far: true, host: 'far', names: ['far'], key: randomBytes(24).toString('hex'), tickets: makeTickets(30 * 60000) }; Object.assign(this, { site, live: live(this.net), changed, state: 'off', lines: new Map() })
    this.d = saved(this.file, {}); this.socket = process.platform === 'win32' ? `\\\\.\\pipe\\easelbot-${randomBytes(8).toString('hex')}` : socketIn(process.env.XDG_RUNTIME_DIR || tmpdir()); this.server = createServer(handle(this.net))
  }
  save() { writeFileSync(this.file + '.tmp', JSON.stringify(this.d), { mode: 0o600 }); renameSync(this.file + '.tmp', this.file) }
  async me() { if (!this.d.key) { this.d.key = await makeIdentity(); this.d.secret = randomBytes(32).toString('hex'); this.save() } return this.who ??= await identity(this.d.key) }
  async ready() { await this.me(); this.up ??= new Promise((ok, no) => this.server.once('error', no).listen(this.socket, ok)); await this.up }
  get about() { return { url: this.d.url || (process.env.EASELBOT_RELAY ?? this.site) || '', on: !!this.d.on, state: this.state, first: this.d.on === undefined && !!(this.d.url || (process.env.EASELBOT_RELAY ?? this.site)) } }
  async set({ url, on }) { if (url !== undefined) { this.d.url = url ? relayAt(url) : ''; this.d.room = null } if (on !== undefined) this.d.on = !!on; if (this.d.on && !this.about.url) throw Object.assign(new Error('This needs an Easelbot website. The guide shows how to put yours online.'), { status: 400 }); this.save(); this.stop(); if (this.d.on) await this.start(); return this.about }
  /** Keeps one line to the relay open, and tries again when it breaks. */
  async start() {
    await this.ready(); clearTimeout(this.again); if (!this.d.on || (this.ws && this.state === 'on')) return; if (this.ws) this.stop(); const ws = this.ws = new WebSocket(this.about.url.replace(/^http/, 'ws') + '/host/' + roomOf(this.d.secret)); ws.binaryType = 'arraybuffer'; this.state = 'connecting'
    return new Promise(done => {
      const late = setTimeout(done, 6000); late.unref?.(); ws.onopen = () => ws.send(JSON.stringify({ secret: this.d.secret }))
      let heard = Date.now(); const beat = setInterval(() => { if (ws !== this.ws) return clearInterval(beat); if (Date.now() - heard > 130000) { ws.close(); return ws.onclose() } if (ws.readyState === 1) ws.send('{"ping":1}') }, 45000); beat.unref(); this.clearBeat = () => { clearInterval(beat); clearTimeout(late); this.clearBeat = null; done() }
      ws.onmessage = e => { if (ws !== this.ws) return; heard = Date.now(); if (typeof e.data === 'string') { let m; try { m = JSON.parse(e.data) || {} } catch { return } if (m.room) { this.room = m.room; this.state = 'on'; this.wait = 0; this.changed(); clearTimeout(late); done() } if (m.open) this.guest(m.open); if (m.gone) this.lines.get(m.gone)?.stop(); return } const b = new Uint8Array(e.data); if (b.length > 4) this.lines.get(new DataView(b.buffer).getUint32(0))?.hear(b.subarray(4)) }
      ws.onclose = ws.onerror = e => { if (ws !== this.ws) return; this.ws = null; this.clearBeat(); for (const l of [...this.lines.values()]) l.stop(); const full = e?.code === OVER, busy = e?.code === BUSY; this.state = !this.d.on ? 'off' : full ? 'full' : busy ? 'busy' : 'lost'; this.changed(); if (this.d.on) { this.wait = Math.min(120000, (this.wait || 700) * 2); this.again = setTimeout(() => this.start().catch(() => {}), full ? Math.min(36e5, untilTomorrow()) + Math.random() * 6e5 : busy ? 18e4 + Math.random() * 18e4 : this.wait * (.8 + Math.random() * .4)); this.again.unref() } }
    })
  }
  stop() { clearTimeout(this.again); const w = this.ws; this.ws = null; this.clearBeat?.(); w?.close(); for (const l of [...this.lines.values()]) l.stop(); this.state = 'off' }
  guest(id) {
    if (this.lines.size >= 60) return; const ws = this.ws, send = b => { if (ws.readyState !== 1) return; const x = new Uint8Array(b.length + 4); new DataView(x.buffer).setUint32(0, id); x.set(b, 4); ws.send(x) }
    const line = this.serve(send, () => { this.lines.delete(id); if (ws.readyState === 1) ws.send(JSON.stringify({ close: id })) }, () => ws.bufferedAmount); this.lines.set(id, line)
  }
  /** One person's line, whatever carries it. */
  serve(send, end, behind = () => 0) {
    const asked = new Map(); let client = null, ok = false, known = false
    const line = new Host(this.who, send, (kind, id, last, b) => {
      if (kind === ASK) { if (asked.size > 60) throw new Error('too many'); const { method, path, headers } = JSON.parse(text(b)); if (!/^(GET|POST|PATCH|PUT|DELETE)$/.test(method) || !/^\/(api\/|shots\/|panel\/|enter$)/.test(path)) throw new Error('odd question')
        const h = { host: 'far' }; for (const k of keep) if (typeof headers?.[k] === 'string') h[k] = headers[k]; const q = request({ socketPath: this.socket, method, path, headers: h }, r => { const out = {}; for (const k of back) if (r.headers[k]) out[k] = r.headers[k]; if (r.statusCode < 400 && /^\/(api\/|enter$)/.test(path)) known = true; line.say(SAY, id, JSON.stringify({ status: r.statusCode, headers: out }), false); r.on('data', d => line.say(SAY_BODY, id, d, false)); r.on('end', () => { asked.delete(id); line.say(SAY_BODY, id, null) }) }); q.on('error', () => { if (asked.delete(id)) { line.say(SAY, id, '{"status":502}', false); line.say(SAY_BODY, id, '{"error":"The connection was lost."}') } }); asked.set(id, q); return }
      if (kind === ASK_BODY) { const q = asked.get(id); if (!q) return; if (b.length) q.write(b.slice()); if (last) q.end(); return }
      if (kind === TELL) { let m; try { m = JSON.parse(text(b)) } catch { throw new Error('odd') } if (ok) return client.hear(m); client = { hear() {}, gone() {}, get behind() { return behind() }, raw: x => line.say(NEWS, 0, x.text), send: x => line.say(NEWS, 0, JSON.stringify(x)), close: () => { line.say(CLOSE, 0, ''); line.up.then(() => { client?.gone(); client = null; ok = false }) } }; ok = this.live(m, client); if (ok) known = true; else client.close(); return }
      throw new Error('odd piece')
    }, () => { for (const q of asked.values()) q.destroy(); asked.clear(); client?.gone(); client = null; ok = false; end() })
    setTimeout(() => { if (!line.b) line.stop() }, 10000).unref(); setTimeout(() => { if (!known) line.stop() }, 45000).unref(); return line // nobody keeps a place without a key
  }
  close() { this.stop(); this.server.close(); if (process.platform !== 'win32') try { unlinkSync(this.socket) } catch {} }
  async link(ticket) { const me = await this.me(); return `${this.about.url}/r/${this.room}#${me.print}.${ticket}` }
}
