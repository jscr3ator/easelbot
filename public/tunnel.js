// A sealed line between a person and someone's Easelbot. Whatever carries it (the relay, a home network) sees only scrambled bytes.
// The link holds the fingerprint of the host's key, so nobody in between can pretend to be that computer. Every visit gets fresh keys.
const sub = globalThis.crypto.subtle, te = new TextEncoder(), td = new TextDecoder(), curve = { name: 'ECDH', namedCurve: 'P-256' }
const join = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of l) { o.set(x, at); at += x.length } return o }
export const b64 = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const sha = async b => new Uint8Array(await sub.digest('SHA-256', b)), raw = async k => new Uint8Array(await sub.exportKey('raw', k)), take = b => sub.importKey('raw', b, curve, false, []), dh = async (mine, theirs) => new Uint8Array(await sub.deriveBits({ name: 'ECDH', public: theirs }, mine, 256))
const fresh = () => sub.generateKey(curve, false, ['deriveBits'])
/** The lasting key of one computer, to keep in a private file. */
export async function makeIdentity() { const k = await sub.generateKey(curve, true, ['deriveBits']); return sub.exportKey('jwk', k.privateKey) }
export async function identity(jwk) { const { d, key_ops, ext, ...open } = jwk, pub = await raw(await sub.importKey('jwk', open, curve, true, [])); return { key: await sub.importKey('jwk', jwk, curve, false, ['deriveBits']), pub, print: b64(await sha(pub)) } }
async function keys(secret, salt) { const base = await sub.importKey('raw', secret, 'HKDF', false, ['deriveBits']), bits = new Uint8Array(await sub.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: await sha(salt), info: te.encode('loupe line v1') }, base, 512)), aes = b => sub.importKey('raw', b, 'AES-GCM', false, ['encrypt', 'decrypt']); return [await aes(bits.slice(0, 32)), await aes(bits.slice(32))] }
const nonce = n => { const b = new Uint8Array(12); new DataView(b.buffer).setBigUint64(4, BigInt(n)); return b }

/** Pieces: kind, number of the question, and whether it is the last one. */
export const ASK = 1, ASK_BODY = 2, SAY = 3, SAY_BODY = 4, NEWS = 5, TELL = 6, CLOSE = 7, READY = 8
const PIECE = 48000
/** One end of the line. `out(bytes)` carries bytes away, `on(kind, id, last, bytes)` gets what the other end said. Anything odd ends it. */
class Line {
  constructor(out, on, end) { Object.assign(this, { out, on, end, sent: 0, got: 0, up: Promise.resolve(), down: Promise.resolve(), dead: false, first: true }) }
  stop(why) { if (this.dead) return; this.dead = true; this.end?.(why) }
  say(kind, id, data, last = true) {
    const b = typeof data === 'string' ? te.encode(data) : data || new Uint8Array(0); let at = 0; do { const end = at + PIECE >= b.length, h = new Uint8Array(6); h[0] = kind; h[1] = end && last ? 1 : 0; new DataView(h.buffer).setUint32(2, id); const p = join(h, b.subarray(at, at + PIECE)); at += PIECE
      this.up = this.up.then(async () => { if (this.dead) return; const n = this.sent++, x = new Uint8Array(await sub.encrypt({ name: 'AES-GCM', iv: nonce(n) }, this.a, p)); if (!this.dead) this.out(x) }).catch(e => this.stop(e.message)) } while (at < b.length); return this.up
  }
  /** Bytes from the other side, in the order they came. */
  hear(b) { this.down = this.down.then(() => this.dead ? null : this.b ? this.open(b) : this.greet(b)).catch(() => this.stop('The line was not safe, so it was closed.')) }
  async open(b) { if (b.length < 22) throw new Error('short'); const p = new Uint8Array(await sub.decrypt({ name: 'AES-GCM', iv: nonce(this.got++) }, this.b, b)); await this.on(p[0], new DataView(p.buffer).getUint32(2), p[1] === 1, p.subarray(6)) }
}
/** The side that opens a link. Call `start()` once the carrier is open; `ready` resolves when the other end has proven who it is. */
export class Caller extends Line {
  constructor(print, out, on, end) { super(out, on, end); this.print = print; this.ready = new Promise((ok, no) => { this.ok = ok; this.no = no }); this.ready.catch(() => {}) }
  async start() { this.mine = await fresh(); this.hi = await raw(this.mine.publicKey); this.out(this.hi) }
  async greet(b) {
    if (b.length !== 130) throw new Error('hello'); const s = b.slice(0, 65), e = b.slice(65); if (b64(await sha(s)) !== this.print) { this.no(new Error('This is not the computer the link was made for.')); throw new Error('wrong host') }
    const [k1, k2] = await keys(join(await dh(this.mine.privateKey, await take(s)), await dh(this.mine.privateKey, await take(e))), join(this.hi, s, e)); const on = this.on; this.on = (kind, ...x) => { if (kind !== READY) throw new Error('order'); this.on = on; this.ok() }; this.a = k1; this.b = k2
  }
  stop(why) { this.no(new Error(why || 'The line was closed.')); super.stop(why) }
}
/** The side the link belongs to. */
export class Host extends Line {
  constructor(me, out, on, end) { super(out, on, end); this.me = me }
  async greet(b) { if (b.length !== 65) throw new Error('hello'); const v = await take(b), e = await fresh(), ep = await raw(e.publicKey), [k1, k2] = await keys(join(await dh(this.me.key, v), await dh(e.privateKey, v)), join(b, this.me.pub, ep)); this.out(join(this.me.pub, ep)); this.b = k1; this.a = k2; this.say(READY, 0, '') }
}
/** Questions and answers over a caller's line, shaped like fetch, plus one live connection. */
export class Remote {
  constructor(line) { this.line = line; this.n = 0; this.open = new Map(); this.news = null; this.last = Date.now(); line.on = (...a) => this.hear(...a); const end = line.end; line.end = why => { clearInterval(this.look); this.look = null; for (const x of this.open.values()) x.no(new Error('The connection was lost.')); this.open.clear(); this.gone?.(); end?.(why) } }
  hear(kind, id, last, b) {
    this.last = Date.now(); this.asked = 0
    if (kind === NEWS) { (this.part ??= []).push(b.slice()); if (!last) return; const t = td.decode(join(...this.part)); this.part = null; return void this.news?.(t) } if (kind === CLOSE) return void this.gone?.()
    const x = this.open.get(id); if (!x) return; if (kind === SAY) { x.head = JSON.parse(td.decode(b)); return } if (kind !== SAY_BODY) return; x.parts.push(b.slice()); if (last) { this.open.delete(id); x.ok({ status: x.head?.status || 500, headers: x.head?.headers || {}, body: join(...x.parts) }) }
  }
  /** Questions take turns: a wall of pictures is fetched a few at a time, and pictures wait for everything else. */
  async ask(method, path, headers, body) {
    const l = this.turns ??= { now: 0, first: [], later: [] }, slow = path.startsWith('/shots/'); if (l.now >= (slow ? 10 : 40)) await new Promise(ok => (slow ? l.later : l.first).push(ok)); else l.now++
    try { return await this.put(method, path, headers, body) } finally { const next = l.first.shift() || (l.now <= 10 && l.later.shift()); next ? next() : l.now-- }
  }
  async put(method, path, headers = {}, body) { await this.line.ready; if (this.line.dead) throw new Error('The connection was lost.'); const id = ++this.n; return new Promise((ok, no) => { if (!this.open.size) this.last = Date.now(); this.open.set(id, { ok, no, parts: [] }); if (!this.look) { this.look = setInterval(() => this.awake(), 4000); this.look.unref?.() } this.line.say(ASK, id, JSON.stringify({ method, path, headers }), false); this.line.say(ASK_BODY, id, body) }) }
  /** The relay keeps a line open while the other computer sleeps. So when an answer takes long, that computer is asked for a sign of life, and without one the line is closed. Work that really takes long is left alone. */
  awake() {
    if (!this.open.size) { clearInterval(this.look); this.look = null; return } const now = Date.now(); if (now - this.last < 10000) return
    if (!this.asked) { this.asked = now; this.put('GET', '/api/awake').catch(() => {}) } else if (now - this.asked > 12000) this.line.stop('The other computer does not answer.')
  }
  tell(text) { this.line.say(TELL, 0, text) }
}
export const text = b => td.decode(b)
