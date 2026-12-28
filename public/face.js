// The faces of the agents: a flat shape, one colour and two eyes. The same number always gives the same face.
export const tones = ['#ff5a3c', '#ffb52e', '#2fa36b', '#3d7dff', '#b48cff', '#ff8fb1', '#1fa7a8', '#c9a27a', '#8a9096']
export const shapes = [
  'M20 2C32 2 38 8 38 20S32 38 20 38 2 32 2 20 8 2 20 2Z',
  'M20 2a18 18 0 1 0 0 36 18 18 0 0 0 0-36Z',
  'M20 2.500c3.600 0 4.700 3.200 7.600 4.400s6-.4 8.100 2.100-.1 5.200.8 8.200 3.500 4.700 2.500 7.900-4 3-6 5.300-1.600 5.500-4.700 6.700-4.900-1.200-8.300-1.200-5.200 2.300-8.300 1.200-2.700-4.300-4.700-6.700-5-2.100-6-5.300 1.600-4.900 2.500-7.900-1.300-5.800.8-8.200S9.500 8.100 12.400 6.900 16.400 2.500 20 2.500Z',
  'M20 2C31 2 37 9 37 19v14a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V19C3 9 9 2 20 2Z',
  'M17 3.700a6 6 0 0 1 6 0l11 6.400a6 6 0 0 1 3 5.200v9.400a6 6 0 0 1-3 5.200l-11 6.400a6 6 0 0 1-6 0L6 29.900a6 6 0 0 1-3-5.200v-9.400a6 6 0 0 1 3-5.200Z',
  'M9 3h22a6 6 0 0 1 6 6v13a16 16 0 0 1-16 16H9a6 6 0 0 1-6-6V9a6 6 0 0 1 6-6Z',
]
const eyes = [[14, 26, 2.3, 3.2], [13.5, 26.5, 3, 3], [15.500, 24.5, 2, 4], [13, 27, 3.4, 2.1]]
export const most = tones.length * shapes.length * eyes.length
const seed = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h }
/** Which face an agent has: the one that was picked for it, or one that follows from its name. */
export const lookOf = a => Number.isInteger(a?.look) ? a.look % most : ({ designer: 0, builder: 3 * 6 + 3 + 54, researcher: 1 * 6 + 1 + 108, checker: 2 * 6 + 4 })[a?.id] ?? seed(a?.id || a?.name) % most
export const parts = n => ({ shape: n % 6, tone: Math.floor(n / 6) % tones.length, eyes: Math.floor(n / 54) % eyes.length }), number = p => p.shape + p.tone * 6 + p.eyes * 54
const NS = 'http://www.w3.org/2000/svg', s = (t, a, ...k) => { const e = document.createElementNS(NS, t); for (const [n, v] of Object.entries(a)) e.setAttribute(n, v); e.append(...k); return e }
/** `state` is '', 'busy' (looks around), 'ask' or 'done'. `tone` is another colour than its own, for when two would look the same. */
export function face(a, size = 28, state = '', tone) {
  const p = parts(lookOf(a)), [x1, x2, w, h] = eyes[p.eyes], eye = x => s('ellipse', { cx: x, cy: 19, rx: w, ry: h, fill: '#17181a' })
  return s('svg', { class: 'af ' + state, viewBox: '0 0 40 40', width: size, height: size, 'aria-hidden': 'true' }, s('path', { d: shapes[p.shape], fill: tone || tones[p.tone] }), s('g', { class: 'eyes' }, eye(x1), eye(x2)))
}
/** Nobody in particular yet: Easelbot picks. Three small faces that share one place. */
export function many(list, size = 28) { const g = document.createElement('span'); g.className = 'faces'; g.style.setProperty('--s', size + 'px'); g.setAttribute('aria-hidden', 'true'); g.append(...list.slice(0, 3).map(a => face(a, Math.round(size * .68)))); return g }
