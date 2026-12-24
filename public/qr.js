// A QR code of a link, drawn here so the link is never given to anyone else to draw.
const PER = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24], BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10] // how much is there twice, for sizes 1 to 15
const room = v => { let n = (16 * v + 128) * v + 64; if (v > 1) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v > 6) n -= 36 } return n >> 3 }
const times = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) z = (z << 1) ^ ((z >>> 7) * 0x11d) ^ (((b >>> i) & 1) * a); return z }
const spare = (data, n) => { const d = new Array(n).fill(0); d[n - 1] = 1; let root = 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { d[j] = times(d[j], root); if (j + 1 < n) d[j] ^= d[j + 1] } root = times(root, 2) } const r = new Array(n).fill(0); for (const b of data) { const f = b ^ r.shift(); r.push(0); d.forEach((x, i) => { r[i] ^= times(x, f) }) } return r }
const masks = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2]
/** The squares, row by row. True is dark. */
export function squares(text) {
  const bytes = new TextEncoder().encode(text); let v = 1; const holds = v => room(v) - PER[v - 1] * BLOCKS[v - 1], long = v => v > 9 ? 16 : 8
  while (v <= PER.length && 4 + long(v) + bytes.length * 8 > holds(v) * 8) v++; if (v > PER.length) throw new Error('That is too long for a code.')
  const bits = [], put = (n, l) => { for (let i = l - 1; i >= 0; i--) bits.push((n >>> i) & 1) }, full = holds(v) * 8; put(4, 4); put(bytes.length, long(v)); for (const b of bytes) put(b, 8); put(0, Math.min(4, full - bits.length)); while (bits.length % 8) bits.push(0); for (let p = 0xec; bits.length < full; p ^= 0xec ^ 0x11) put(p, 8)
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2))
  const all = room(v), nb = BLOCKS[v - 1], ne = PER[v - 1], short = nb - all % nb, size = Math.floor(all / nb) - ne, parts = []; for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k += size + (i < short ? 0 : 1)); parts.push([d, spare(d, ne)]) }
  const out = []; for (let i = 0; i <= size; i++) for (const [d] of parts) if (i < d.length) out.push(d[i]); for (let i = 0; i < ne; i++) for (const [, e] of parts) out.push(e[i])
  const w = v * 4 + 17, m = Array.from({ length: w }, () => new Array(w).fill(false)), fixed = m.map(r => r.slice()), set = (x, y, on) => { if (x >= 0 && y >= 0 && x < w && y < w) { m[y][x] = !!on; fixed[y][x] = true } }
  for (let i = 0; i < w; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
  for (const [cx, cy] of [[3, 3], [w - 4, 3], [3, w - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4) }
  if (v > 1) { const n = Math.floor(v / 7) + 2, step = Math.ceil((w - 13) / (n * 2 - 2)) * 2, at = [6]; for (let p = w - 7; at.length < n; p -= step) at.splice(1, 0, p); at.forEach((cx, i) => at.forEach((cy, j) => { if ((!i && !j) || (!i && j === n - 1) || (i === n - 1 && !j)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1) })) }
  if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = v << 12 | r; for (let i = 0; i < 18; i++) { const a = w - 11 + i % 3, c = Math.floor(i / 3); set(a, c, b >>> i & 1); set(c, a, b >>> i & 1) } }
  const mark = k => { let r = k; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = (k << 10 | r) ^ 0x5412, on = i => b >>> i & 1; for (let i = 0; i < 6; i++) set(8, i, on(i)); set(8, 7, on(6)); set(8, 8, on(7)); set(7, 8, on(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, on(i)); for (let i = 0; i < 8; i++) set(w - 1 - i, 8, on(i)); for (let i = 8; i < 15; i++) set(8, w - 15 + i, on(i)); set(8, w - 8, 1) }
  mark(0); let i = 0; for (let right = w - 1; right > 0; right -= 2) { if (right === 6) right = 5; for (let k = 0; k < w; k++) for (let j = 0; j < 2; j++) { const x = right - j, y = (right + 1) & 2 ? k : w - 1 - k; if (!fixed[y][x] && i < out.length * 8) { m[y][x] = !!(out[i >> 3] >>> (7 - i % 8) & 1); i++ } } }
  let best, least = Infinity; for (let k = 0; k < 8; k++) { mark(k); const t = m.map((r, y) => r.map((c, x) => fixed[y][x] ? c : c !== (masks[k](x, y) === 0))), s = ugly(t); if (s < least) { least = s; best = t } } return best
}
/** How hard a pattern is to read: long runs, blocks, look-alikes of the corners, too dark or too light. */
function ugly(t) {
  const w = t.length; let s = 0, dark = 0; for (const rows of [t, t[0].map((_, x) => t.map(r => r[x]))]) for (const r of rows) { const l = r.map(c => c ? 1 : 0).join(''); for (const run of l.match(/0{5,}|1{5,}/g) || []) s += run.length - 2; for (let i = 0; i + 11 <= w; i++) { const p = l.slice(i, i + 11); if (p === '10111010000' || p === '00001011101') s += 40 } }
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { if (t[y][x]) dark++; if (x && y && t[y][x] === t[y - 1][x] && t[y][x] === t[y][x - 1] && t[y][x] === t[y - 1][x - 1]) s += 3 } return s + Math.floor(Math.abs(dark * 20 - w * w * 10) / (w * w)) * 10
}
/** Always dark on white with room around it, also at night: that is what cameras look for. */
export function qr(text, label = 'QR code') {
  const t = squares(text), w = t.length + 8, ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path'); s.setAttribute('viewBox', `0 0 ${w} ${w}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); s.setAttribute('shape-rendering', 'crispEdges')
  p.setAttribute('d', t.flatMap((r, y) => r.map((c, x) => c ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')); p.setAttribute('fill', '#17181a'); s.append(p); return s
}
