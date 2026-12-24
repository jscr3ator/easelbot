// One small live connection per tab. Browsers allow only six ordinary ones per site, so with those a few open tabs would block every picture.
import { createHash } from 'node:crypto'
const frame = (s, op = 1) => { const d = Buffer.from(s), n = d.length, h = n < 126 ? Buffer.from([128 | op, n]) : n < 65536 ? Buffer.from([128 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10); if (n >= 65536) { h[0] = 128 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2) } return Buffer.concat([h, d]) }
export const pack = m => { const text = JSON.stringify(m), b = frame(text); b.text = text; return b }
/** Takes over an upgrade request. `ready(first, client)` decides if it may stay; after that `client.hear` gets each message. */
/** With `bytes`, it carries raw bytes of up to that size instead of small notes. */
export function accept(q, sock, ready, { bytes = 0 } = {}) {
  const key = q.headers['sec-websocket-key']; if (!key || q.headers['sec-websocket-version'] !== '13') return sock.destroy()
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`)
  sock.setNoDelay(true); let buf = Buffer.alloc(0), open = false, parts = null, size = 0; const late = setTimeout(() => sock.destroy(), 5000)
  const me = { hear() {}, gone() {}, raw: b => { if (!sock.destroyed) sock.write(b) }, send: m => me.raw(pack(m)), bytes: b => me.raw(frame(b, 2)), get behind() { return sock.writableLength }, close(code = 1000) { me.raw(frame(Buffer.from([code >> 8, code & 255]), 8)); sock.end() } }
  sock.on('error', () => {}); sock.on('close', () => { clearTimeout(late); me.gone() })
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]); if (!bytes && buf.length > 9000) return sock.destroy() // only tiny messages ever come this way
    while (buf.length >= 6) {
      const op = buf[0] & 15, last = !!(buf[0] & 128), n0 = buf[1] & 127, at = n0 === 126 ? 4 : n0 === 127 ? 10 : 2; if (!(buf[1] & 128) || (!bytes && (!last || n0 === 127))) return sock.destroy(); if (buf.length < at + 4) return
      const n = n0 === 126 ? buf.readUInt16BE(2) : n0 === 127 ? Number(buf.readBigUInt64BE(2)) : n0; if (bytes && n + size > bytes) return sock.destroy(); if (buf.length < at + 4 + n) return
      const mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) body[i] ^= mask[i & 3]; buf = buf.subarray(at + 4 + n)
      if (op === 8) return sock.end(); if (op === 9) { me.raw(frame(body, 10)); continue } if (op === 10) continue
      let all = body, kind = op; if (bytes) { if (op) parts = { op, l: [] }; if (!parts) return sock.destroy(); parts.l.push(body); size += n; if (!last) continue; all = Buffer.concat(parts.l); kind = parts.op; parts = null; size = 0 }
      let m = all; if (kind === 1) try { m = JSON.parse(all.toString()) } catch { return sock.destroy() } else if (!bytes || kind !== 2) continue
      try { if (open) me.hear(m); else if (ready(m, me)) { open = true; clearTimeout(late) } else return me.close() } catch (e) { console.error('live:', e.message); return sock.destroy() } // one odd message ends that line, never Easelbot
    }
  })
}
