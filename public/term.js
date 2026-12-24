// A small terminal: enough of one for games, prompts, coloured output and full-screen programs.
import { el } from './kit.js'
const base = ['#3b4045', '#ff7a6b', '#7fd18b', '#e8c268', '#7fb2ff', '#d79bf0', '#6fd3d3', '#d5d9db', '#7c8388', '#ff9d91', '#a4e6ae', '#ffdc8c', '#a9ccff', '#e8bffa', '#9aeaea', '#ffffff']
const colour = n => n < 16 ? base[n] : n > 231 ? `rgb(${Array(3).fill(8 + (n - 232) * 10)})` : `rgb(${[(n - 16) / 36 | 0, ((n - 16) / 6 | 0) % 6, (n - 16) % 6].map(v => v && 55 + v * 40)})`
const wide = /^[\p{Emoji_Presentation}\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/u, joins = /^[\p{M}\u200d\ufe0f]/u
const csi = /\x1b\[([<=>?]?)([\d;:]*)[ -/]*([@-~])/y, other = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[PX^_][^\x1b]*\x1b\\|\x1b[()*+][\s\S]|\x1b([ -OQ-WYZ`-~\\])/y
export class Screen {
  constructor(cols, rows, reply = () => {}) { this.reply = reply; this.old = []; this.gone = 0; this.cols = cols; this.rows = rows; this.lines = Array.from({ length: rows }, () => this.blank()); this.cx = this.cy = this.top = 0; this.bot = rows - 1; this.pen = {}; this.style = ''; this.tail = ''; this.cursor = true }
  blank() { return Array.from({ length: this.cols }, () => [' ', '']) }
  resize(cols, rows) {
    if (cols === this.cols && rows === this.rows) return; this.cols = cols; for (const l of this.lines) { while (l.length < cols) l.push([' ', '']); l.length = cols }
    while (this.lines.length > rows) { if (this.cy < this.lines.length - 1) this.lines.pop(); else { this.old.push(this.lines.shift()); this.cy-- } } while (this.lines.length < rows) this.lines.push(this.blank())
    this.rows = rows; this.top = 0; this.bot = rows - 1; this.cx = Math.min(this.cx, cols - 1)
  }
  up(n = 1) { while (n-- > 0) { const [l] = this.lines.splice(this.top, 1); if (!this.top && !this.alt) { this.old.push(l); if (this.old.length > 3000) { this.old.shift(); this.gone++ } } this.lines.splice(this.bot, 0, this.blank()) } }
  down(n = 1) { while (n-- > 0) { this.lines.splice(this.bot, 1); this.lines.splice(this.top, 0, this.blank()) } }
  nl() { if (this.cy === this.bot) this.up(); else if (this.cy < this.rows - 1) this.cy++ }
  go(x, y) { this.cx = Math.max(0, Math.min(this.cols - 1, x)); this.cy = Math.max(0, Math.min(this.rows - 1, y)); this.wrap = false }
  put(ch) {
    if (joins.test(ch)) { const c = this.lines[this.cy][Math.max(0, this.cx - 1)]; if (c[0].length < 16) c[0] += ch; return } const w = wide.test(ch) ? 2 : 1
    if (this.wrap || this.cx + w > this.cols) this.turn(ch); if (this.skip) { this.skip = false; if (ch === ' ') return } const l = this.lines[this.cy]; l[this.cx] = [ch, this.style]; if (w === 2 && this.cx + 1 < this.cols) l[this.cx + 1] = ['', this.style]; this.cx += w; if (this.cx >= this.cols) { this.cx = this.cols - 1; this.wrap = true }
  }
  /** The end of a line. A story keeps its words whole; a real terminal cuts exactly at the edge. */
  turn(ch) {
    const l = this.lines[this.cy], at = this.soft && !this.alt && ch !== ' ' ? l.findLastIndex(c => c[0] === ' ') : -1, word = at > this.cols / 2 ? l.splice(at + 1) : []; while (l.length < this.cols) l.push([' ', '']); this.nl(); this.cx = 0; this.wrap = false
    if (word.length) { this.lines[this.cy].splice(0, word.length, ...word); this.cx = word.length } else if (this.soft && ch === ' ') this.skip = true
  }
  sgr(p) {
    const s = this.pen; for (let i = 0; i < p.length; i++) { const n = p[i]
      if (!n) this.pen = {}; else if (n === 1) s.b = 1; else if (n === 2) s.d = 1; else if (n === 3) s.i = 1; else if (n === 4) s.u = 1; else if (n === 7) s.v = 1; else if (n === 22) s.b = s.d = 0; else if (n === 23) s.i = 0; else if (n === 24) s.u = 0; else if (n === 27) s.v = 0
      else if (n === 38 || n === 48) { const k = n === 38 ? 'f' : 'g'; if (p[i + 1] === 5) { s[k] = colour(Math.min(255, p[i + 2] || 0)); i += 2 } else if (p[i + 1] === 2) { s[k] = `rgb(${[2, 3, 4].map(j => Math.min(255, p[i + j] || 0))})`; i += 4 } }
      else if (n === 39) s.f = ''; else if (n === 49) s.g = ''; else if (n >= 30 && n < 38) s.f = colour(n - 30); else if (n >= 40 && n < 48) s.g = colour(n - 40); else if (n >= 90 && n < 98) s.f = colour(n - 82); else if (n >= 100 && n < 108) s.g = colour(n - 92)
      if (!n) return this.sgr(p.slice(i + 1)) }
    const { f, g, v, b, d, i, u } = this.pen, a = v ? g || '#141516' : f, z = v ? f || '#e8eaeb' : g; this.style = [a && `color:${a}`, z && `background:${z}`, b && 'font-weight:700', d && 'opacity:.65', i && 'font-style:italic', u && 'text-decoration:underline'].filter(Boolean).join(';')
  }
  act(priv, p, f) {
    const n = (i = 0, d = 1) => p[i] || d, l = this.lines[this.cy], wipe = (a, b, row = l) => { for (let i = a; i < b; i++) row[i] = [' ', ''] }
    if (priv === '?' && (f === 'h' || f === 'l')) { const on = f === 'h'; for (const m of p) if (m === 25) this.cursor = on; else if (m === 1) this.app = on; else if (m === 2004) this.quote = on; else if (m === 1049 || m === 47 || m === 1047) { if (on && !this.alt) { this.alt = [this.lines, this.cx, this.cy]; this.lines = Array.from({ length: this.rows }, () => this.blank()) } else if (!on && this.alt) { const [k, x, y] = this.alt; this.alt = null; this.lines = k; const c = this.cols, r = this.rows; this.rows = k.length; this.cols = k[0].length; this.resize(c, r); this.go(x, y) } } return }
    if (f === 'c') return this.reply(priv === '>' ? '\x1b[>0;0;0c' : '\x1b[?1;2c'); if (priv) return
    switch (f) {
      case 'A': return this.go(this.cx, this.cy - n()); case 'B': return this.go(this.cx, this.cy + n()); case 'C': return this.go(this.cx + n(), this.cy); case 'D': return this.go(this.cx - n(), this.cy); case 'E': return this.go(0, this.cy + n()); case 'F': return this.go(0, this.cy - n()); case 'G': case '`': return this.go(n() - 1, this.cy); case 'd': return this.go(this.cx, n() - 1); case 'H': case 'f': return this.go(n(1) - 1, n() - 1)
      case 'J': { const k = p[0] || 0; if (k === 0) { wipe(this.cx, this.cols); for (const r of this.lines.slice(this.cy + 1)) wipe(0, this.cols, r) } else if (k === 1) { wipe(0, this.cx + 1); for (const r of this.lines.slice(0, this.cy)) wipe(0, this.cols, r) } else if (k === 2) for (const r of this.lines) wipe(0, this.cols, r); else { this.gone += this.old.length; this.old = [] } return }
      case 'K': return p[0] === 1 ? wipe(0, this.cx + 1) : wipe(p[0] === 2 ? 0 : this.cx, this.cols); case 'X': return wipe(this.cx, Math.min(this.cols, this.cx + n()))
      case 'P': l.splice(this.cx, Math.min(n(), this.cols)); while (l.length < this.cols) l.push([' ', '']); return; case '@': l.splice(this.cx, 0, ...Array.from({ length: Math.min(n(), this.cols) }, () => [' ', ''])); l.length = this.cols; return
      case 'L': case 'M': { if (this.cy < this.top || this.cy > this.bot) return; const t = this.top, k = Math.min(n(), this.rows); this.top = this.cy; f === 'L' ? this.down(k) : (this.top || !this.alt) ? this.cut(k) : this.up(k); this.top = t; return }
      case 'S': return this.up(Math.min(n(), this.rows)); case 'T': return this.down(Math.min(n(), this.rows)); case 'r': this.top = Math.min(n() - 1, this.rows - 1); this.bot = Math.max(this.top, Math.min(n(1, this.rows), this.rows) - 1); return this.go(0, 0)
      case 'm': return this.sgr(p.length ? p : [0]); case 's': this.kept = [this.cx, this.cy]; return; case 'u': return this.kept && this.go(...this.kept); case 'n': return this.reply(p[0] === 6 ? `\x1b[${this.cy + 1};${this.cx + 1}R` : '\x1b[0n')
    }
  }
  cut(k) { while (k-- > 0) { this.lines.splice(this.top, 1); this.lines.splice(this.bot, 0, this.blank()) } }
  write(t) {
    const s = this.tail + t; this.tail = ''
    for (let i = 0; i < s.length;) {
      const c = s[i]; if (c === '\x1b') {
        csi.lastIndex = other.lastIndex = i; let m = csi.exec(s); if (m) { this.act(m[1], m[2] ? m[2].split(/[;:]/).map(Number) : [], m[3]); i = csi.lastIndex; continue }
        m = other.exec(s); if (m) { if (m[1] === '7') this.kept = [this.cx, this.cy]; else if (m[1] === '8') this.kept && this.go(...this.kept); else if (m[1] === 'M') this.cy === this.top ? this.down() : this.go(this.cx, this.cy - 1); else if (m[1] === 'D') this.nl(); else if (m[1] === 'E') { this.cx = 0; this.nl() } else if (m[1] === 'c') { this.pen = {}; this.style = ''; this.act('', [2], 'J'); this.go(0, 0) } i = other.lastIndex; continue }
        if (s.length - i < 4000) { this.tail = s.slice(i); return } i++; continue
      }
      if (c === '\n' || c === '\v' || c === '\f') { this.nl(); this.wrap = false } else if (c === '\r') { this.cx = 0; this.wrap = false } else if (c === '\b') { this.cx = Math.max(0, this.cx - 1); this.wrap = false } else if (c === '\t') this.go((this.cx / 8 | 0) * 8 + 8, this.cy); else if (c >= ' ' && c !== '\x7f') { const ch = String.fromCodePoint(s.codePointAt(i)); this.put(ch); i += ch.length; continue } i++
    }
  }
  /** Everything on it as plain text, the newest part last. */
  text(n = 60) { return [...this.old, ...this.lines].map(l => l.map(c => c[0]).join('').trimEnd()).join('\n').trimEnd().split('\n').slice(-n).join('\n') }
}
const keys = { Enter: '\r', Backspace: '\x7f', Tab: '\t', Escape: '\x1b', Delete: '\x1b[3~', Insert: '\x1b[2~', PageUp: '\x1b[5~', PageDown: '\x1b[6~' }, moves = { ArrowUp: 'A', ArrowDown: 'B', ArrowRight: 'C', ArrowLeft: 'D', Home: 'H', End: 'F' }
/** `send` gets { key } and { size }. `shell` also takes the Tab key, which a game does not need. */
export function makeTerm({ send, shell }) {
  const past = el('div'), now = el('div'), inp = el('textarea', { 'aria-label': 'Type here', autocapitalize: 'off', autocomplete: 'off', spellcheck: false, rows: 1 }), node = el('div', { class: 'tty' + (shell ? ' shell' : ''), onpointerup: () => { if (!String(getSelection())) inp.focus({ preventScroll: true }) } }, past, now, inp)
  const key = t => { for (let i = 0; i < t.length; i += 2000) send({ key: t.slice(i, i + 2000) }) }; let s = new Screen(80, 24, key), frame = 0, drawn = 0, gone = 0, done = false
  const line = (l, cx) => { const out = el('div'); let end = l.length; while (end && l[end - 1][0] === ' ' && !l[end - 1][1] && end - 1 !== cx) end--; for (let i = 0; i < end;) { let j = i + 1, t = l[i][0]; if (i !== cx) while (j < end && j !== cx && l[j][1] === l[i][1]) t += l[j++][0]; const n = l[i][1] || i === cx ? el('span', { class: i === cx ? 'cur' : '' }, t || ' ') : document.createTextNode(t); if (l[i][1]) n.style.cssText = l[i][1]; out.append(n); i = j } if (!end) out.append('\u200b'); return out }
  const draw = () => {
    frame = 0; const low = node.scrollHeight - node.scrollTop - node.clientHeight < 40; for (; gone < s.gone; gone++) { if (drawn) { past.firstChild?.remove(); drawn-- } } past.append(...s.old.slice(drawn).map(l => line(l, -1))); drawn = s.old.length
    let last = s.lines.length; if (!s.alt) while (last > s.cy + 1 && s.lines[last - 1].every(c => c[0] === ' ' && !c[1])) last--; now.replaceChildren(...s.lines.slice(0, last).map((l, i) => line(l, !done && s.cursor && i === s.cy ? s.cx : -1))); if (low) node.scrollTop = 1e7
  }, soon = () => { frame ||= requestAnimationFrame(draw) }
  const fit = () => { if (!node.isConnected || !node.clientWidth) return; const p = el('span', { style: { position: 'absolute', visibility: 'hidden' } }, 'M'.repeat(40)); node.append(p); const r = p.getBoundingClientRect(); p.remove(); const cols = Math.max(20, Math.floor((node.clientWidth - 32) / (r.width / 40))), rows = Math.max(5, Math.floor((node.clientHeight - 28) / 21)); if (cols === s.cols && rows === s.rows) return; s.resize(cols, rows); send({ size: [cols, rows] }); soon() }
  inp.addEventListener('keydown', e => {
    if (e.isComposing || done || (e.key === 'Tab' && !shell) || e.key === 'F6') return; e.stopPropagation(); const ctrl = e.ctrlKey && !e.altKey && !e.metaKey, copy = ctrl && e.key.toLowerCase() === 'c' && String(getSelection()); if (copy || (ctrl && e.key.toLowerCase() === 'v') || e.metaKey) return
    const t = moves[e.key] ? (s.app ? '\x1bO' : '\x1b[') + moves[e.key] : keys[e.key] || (ctrl && /^[a-z@[\\\]^_]$/i.test(e.key) ? String.fromCharCode(e.key.toUpperCase().charCodeAt(0) & 31) : e.altKey && e.key.length === 1 && !e.ctrlKey ? '\x1b' + e.key : ''); if (t) { e.preventDefault(); node.scrollTop = 1e7; key(t) }
  })
  inp.addEventListener('input', e => { if (e.isComposing) return; const t = inp.value.replace(/\n/g, '\r'); inp.value = ''; if (!done) key(t) }); inp.addEventListener('compositionend', () => { const t = inp.value; inp.value = ''; if (!done) key(t) })
  inp.addEventListener('paste', e => { e.preventDefault(); e.stopPropagation(); const t = (e.clipboardData?.getData('text') || '').replace(/\r?\n/g, '\r'); if (!done) key(s.quote ? `\x1b[200~${t.replaceAll('\x1b', '')}\x1b[201~` : t) })
  const ro = new ResizeObserver(fit); ro.observe(node)
  return { node, fit, get size() { return [s.cols, s.rows] }, focus: () => inp.focus({ preventScroll: true }), out(t) { s.write(t); soon() }, end() { done = true; node.classList.add('done'); soon() }, reset() { done = false; node.classList.remove('done'); s = new Screen(s.cols, s.rows, key); s.soft = !shell; drawn = gone = 0; past.replaceChildren(); soon() }, text: n => s.text(n), stop() { ro.disconnect(); cancelAnimationFrame(frame) } }
}
