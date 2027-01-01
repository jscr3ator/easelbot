// Panels the agent puts on the canvas: text, checklists, tables, charts and small tools.
import { el, icon, rich } from './kit.js'
import { addonCard } from './addons.js'
const S = (tag, a = {}, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); n.append(...kids); return n }
export const kinds = { text: ['note', 'Text'], checklist: ['check', 'Checklist'], table: ['table', 'Table'], chart: ['chart', 'Chart'], tool: ['bolt', 'Small tool'], addon: ['puzzle', 'Add-on'] }
const show = v => Math.abs(v) >= 1e4 ? new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(v) : new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(v)
/** Round numbers for the scale, always including zero. */
export function scale(values, n = 4) {
  let lo = Math.min(0, ...values), hi = Math.max(0, ...values); if (lo === hi) hi = 1; const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(m => m * p >= raw * .999) * p
  lo = Math.floor(lo / step + 1e-9) * step; hi = Math.ceil(hi / step - 1e-9) * step; return { lo, hi, ticks: Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => +(lo + i * step).toPrecision(12)) }
}
/** A few things with real names: bars that lie down, so every name and number can be read. */
function lying(p) {
  const W = 428, R = 46, top = Math.max(...p.values, 0) || 1, g = S('svg', { viewBox: `0 0 ${W} ${p.values.length * R - 6}`, role: 'img', 'aria-label': p.labels.map((l, i) => `${l}: ${show(p.values[i])}${p.unit ? ' ' + p.unit : ''}`).join(', ') })
  p.values.forEach((v, i) => { const y = i * R, bar = S('rect', { class: 'bar grow', x: 0, y: y + 21, width: Math.max(3, W * v / top), height: 14, rx: 5 }); bar.style.animationDelay = i * 90 + 'ms'; const l = p.labels[i]
    g.append(S('text', { x: 0, y: y + 13, class: 'name' }, l.length > 44 ? l.slice(0, 43) + '…' : l), S('text', { x: W, y: y + 13, 'text-anchor': 'end', class: 'num' }, show(v) + (p.unit ? ' ' + p.unit : '')), S('rect', { class: 'rail', x: 0, y: y + 21, width: W, height: 14, rx: 5 }), bar) }); return [g]
}
export function chart(p) {
  if (p.style !== 'line' && p.values.length < 9 && p.values.every(v => v >= 0) && p.labels.some(l => l.length > 9)) return lying(p)
  const W = 428, H = 220, L = 44, B = 26, T = 12, n = p.values.length, { lo, hi, ticks } = scale(p.values), y = v => T + (H - T - B) * (hi - v) / (hi - lo), slot = (W - L - 6) / n, x = i => L + slot * (i + .5), every = Math.ceil(n / 7), g = S('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': p.labels.map((l, i) => `${l}: ${show(p.values[i])}`).join(', ') })
  for (const t of ticks) { g.append(S('line', { x1: L, x2: W, y1: y(t), y2: y(t), class: t === 0 ? 'zero' : 'grid' }), S('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, show(t))) }
  p.labels.forEach((l, i) => { if (i % every === 0) g.append(S('text', { x: x(i), y: H - 6, 'text-anchor': 'middle' }, l.length > 9 && n > 4 ? l.slice(0, 8) + '…' : l.slice(0, 16))) })
  const say = el('p', { class: 'p-say' }, p.unit || ''), tell = i => say.replaceChildren(el('b', {}, show(p.values[i])), ` ${p.unit ? p.unit + ', ' : ''}${p.labels[i]}`), hush = () => say.replaceChildren(p.unit || '')
  if (p.style === 'line') { g.append(S('path', { class: 'trend', d: p.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('') })); p.values.forEach((v, i) => g.append(S('circle', { class: 'pt', cx: x(i), cy: y(v), r: n > 24 ? 0 : 3.5 }))) }
  else p.values.forEach((v, i) => { const w = Math.min(44, slot * .66), a = y(Math.max(v, 0)), h = Math.max(1, Math.abs(y(v) - y(0))); g.append(S('rect', { class: 'bar', x: x(i) - w / 2, y: a, width: w, height: h, rx: Math.min(4, w / 3, h / 2) })) })
  p.values.forEach((_, i) => { const r = S('rect', { x: L + slot * i, y: T, width: slot, height: H - T, fill: 'transparent' }); r.addEventListener('pointerenter', () => tell(i)); g.append(r) }); g.addEventListener('pointerleave', hush); return [say, g]
}
/** One panel. `tick(i, done)` saves a tick; `drop` removes it. */
export function panelNode(it, { tick, drop, board }) {
  const p = it.panel, body = p.kind === 'addon' ? addonCard(p, board) : el('div', { class: 'p-in ' + p.kind }), left = () => p.items.filter(x => !x.done).length, count = el('small', {}, p.kind === 'checklist' ? `${left()} left` : '')
  if (p.kind === 'text') { body.classList.add('words-in'); body.append(...rich(p.text)) }
  else if (p.kind === 'checklist') body.append(...p.items.map((x, i) => { const c = el('input', { type: 'checkbox', checked: x.done, onchange: () => { x.done = c.checked; count.textContent = `${left()} left`; tick(i, c.checked) } }); return el('label', {}, c, el('span', {}, x.text)) }))
  else if (p.kind === 'table') { const num = p.columns.map((_, c) => p.rows.every(r => /^[\s$€£]*-?[\d.,]+\s*%?$/.test(r[c] || ''))); body.append(el('table', {}, el('thead', {}, el('tr', {}, p.columns.map((c, i) => el('th', { class: num[i] ? 'num' : '' }, c)))), el('tbody', {}, p.rows.map(r => el('tr', {}, p.columns.map((_, i) => el('td', { class: num[i] ? 'num' : '' }, r[i] ?? ''))))))) }
  else if (p.kind === 'chart') body.append(...chart(p))
  else if (p.kind === 'tool') { // it only takes the mouse after a click, so the canvas can still be moved past it
    const dark = getComputedStyle(document.documentElement).colorScheme === 'dark' || (getComputedStyle(document.documentElement).colorScheme !== 'light' && matchMedia('(prefers-color-scheme:dark)').matches), at = `/panel/${p.key}${dark ? '?dark' : ''}`, f = el('iframe', { src: window.sealedPanel ? '/box.html' : at, title: p.title, sandbox: 'allow-scripts', referrerPolicy: 'no-referrer', style: { height: p.height + 'px' } }), sealedBy = window.sealedPanel && (f.dataset.path = at, window.sealedPanel(f)), lid = el('button', { type: 'button', class: 'lid', 'aria-label': `Use ${p.title}` }, el('span', {}, 'Click to use'))
    lid.onclick = () => { body.classList.add('live'); f.focus(); const off = e => { if (body.contains(e.target)) return; body.classList.remove('live'); removeEventListener('pointerdown', off, true) }; addEventListener('pointerdown', off, true) }; body.append(f, lid)
  }
  const n = el('article', { class: 'item panel', style: { width: (it.w || 340) + 'px' } }, el('header', {}, icon(kinds[p.kind][0]), el('b', {}, p.title), count, el('button', { type: 'button', class: 'ic', 'aria-label': `Remove ${p.title}`, title: 'Remove', onclick: drop }, icon('trash'))), body); n.dataset.item = it.id; return n
}
