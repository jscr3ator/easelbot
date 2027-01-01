// A page as a short list of the things on it, so one can be found by what it says, what it is, its colour or where it stands. Wrappers and doubles are left out: what stays is what a person would point at.
import { wanted } from '../public/say.js'
const group = /^(header|nav|main|section|article|footer|aside|form|ul|ol|table|figure|dialog|fieldset)$/, solid = /^(a|button|input|textarea|select|label|li|p|h[1-6]|summary|td|th)$/, mark = /^(img|svg|video|canvas|input|textarea|select|hr|progress|iframe|button)$/
const flat = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), small = new Set('the a an and or of to in on at for it is this that make change with my me i you be as so but not no one thing part bit please can like just more less bigger smaller remove add put move turn'.split(' '))
export const inside = (a, b, m = 2) => a.x >= b.x - m && a.y >= b.y - m && a.x + a.w <= b.x + b.w + m && a.y + a.h <= b.y + b.h + m
/** What its own code calls it, when that is a word. */
export const hint = e => { const n = String(e.sel || '').split(' > ').at(-1).match(/[#.]([A-Za-z][\w-]*)/)?.[1] || ''; return /\d{2}|__|^(css|sc|jsx|astro|svelte)-/.test(n) || n.length > 24 ? '' : flat(n.replace(/([a-z])([A-Z])/g, '$1 $2')).replace(/\bbrand\b/, 'logo') }
/** A plain name for a colour. */
export function tone(c) {
  const m = String(c || '').match(/[\d.]+/g); if (!m || (m.length > 3 && +m[3] < .3)) return ''; const [r, g, b] = m.slice(0, 3).map(v => v / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2
  if (l < .12) return 'black'; if (l > .93) return 'white'; if (d < .09) return 'grey'; let h = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60
  return h < 16 || h >= 345 ? 'red' : h < 42 ? l < .35 ? 'brown' : 'orange' : h < 68 ? 'yellow' : h < 165 ? 'green' : h < 195 ? 'teal' : h < 255 ? 'blue' : h < 290 ? 'purple' : 'pink'
}
/** The things on a page, in reading order, without wrappers that only repeat what is in them. */
export function things(all) {
  const drop = new Set(), holds = new Set(), t = all.map(e => flat(e.text)), rank = e => solid.test(e.tag) ? 2 : group.test(e.tag) ? 0 : 1
  for (let i = 0; i < all.length; i++) { if (!t[i]) continue; for (let j = i + 1; j < all.length && !drop.has(i); j++) { if (!t[j] || !inside(all[j], all[i])) continue; if (t[i] === t[j]) { if (rank(all[i]) >= rank(all[j]) && rank(all[i]) === 2) drop.add(j); else drop.add(i) } else if (t[i].includes(t[j].slice(0, 40)) || t[i].length > 70) holds.add(i) } }
  return all.flatMap((e, i) => { if (drop.has(i)) return []; const is = hint(e), many = holds.has(i); if (!t[i] && !mark.test(e.tag) && !(is && e.w <= 400 && e.h <= 400)) return []; if (many && !group.test(e.tag) && !solid.test(e.tag) && !is) return []; return [{ ...e, is, many }] })
}
const where = (e, v) => { const x = e.x + e.w / 2, y = e.y + e.h / 2; if (y < v.y) return 'above the view'; if (y > v.y + v.h) return 'below the view'; const a = (y - v.y) / v.h, b = (x - v.x) / v.w; return `${a < .3 ? 'top' : a > .7 ? 'bottom' : 'middle'} ${b < .36 ? 'left' : b > .64 ? 'right' : 'center'}` }
/** The few that matter for these words, each on one short line. What is on the screen and what the words sound like comes first. */
export function outline(all, { words = '', view, most = 50, keep } = {}) {
  const list = things(all), said = flat(words).split(' ').filter(w => w.length > 1 && !small.has(w)), wants = wanted(words), v = view || { x: 0, y: 0, w: Math.max(1, ...all.map(e => e.x + e.w)), h: Math.max(1, ...all.map(e => e.y + e.h)) }
  const score = e => { if (keep && e.x === keep.x && e.y === keep.y && e.w === keep.w && e.h === keep.h) return 99; const l = ' ' + flat(e.text) + ' ' + e.is + ' '; return (e.y + e.h > v.y && e.y < v.y + v.h ? 3 : 0) + said.filter(w => l.includes(w.length > 4 ? w.slice(0, -1) : ' ' + w + ' ')).length * 4 + (wants.includes(e.tag) ? 3 : 0) + (/^(h[1-3]|button|input)$/.test(e.tag) ? 1 : 0) - (!e.text && !e.is ? 1 : 0) }
  const picked = new Set(list.map((e, i) => [score(e), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, most).map(([, i]) => i)), parts = list.filter((e, i) => picked.has(i))
  return { parts, lines: parts.map((e, i) => { const text = String(e.text || '').replace(/\s+/g, ' ').replace(/["<>]/g, "'").slice(0, e.many ? 26 : 44), c = tone(e.bg) || tone(e.fg); return `${i + 1} ${/^(img|svg|canvas|video)$/.test(e.tag) ? e.w * e.h > 12000 ? 'large picture' : 'icon' : e.tag}${e.is && !flat(e.text).includes(e.is) ? `(${e.is})` : ''}${text ? ` "${text}${e.many ? '…' : ''}"` : ''}${c ? ' ' + c : ''}, ${where(e, v)}` }) }
}
/** The thing under a point: what they named if one of those is there, otherwise the smallest one. Empty places give a small area around the point. */
export function under(all, p, words = '') {
  const wants = wanted(words), at = things(all).filter(e => p.x >= e.x - 3 && p.x <= e.x + e.w + 3 && p.y >= e.y - 3 && p.y <= e.y + e.h + 3).sort((a, b) => a.w * a.h - b.w * b.h), big = Math.max(1, ...all.map(e => e.w)) * 800
  const tiny = /\b(?:dot|icon|line|star|arrow|mark|bullet|gap|space|speck|shape|border|circle)\b/i.exec(words)?.[0].toLowerCase(); if (tiny && at[0] && !flat(at[0].text).includes(tiny) && !(at[0].w < 80 && at[0].h < 80)) return { tag: 'spot', text: tiny, x: Math.round(Math.max(0, p.x - 24)), y: Math.round(Math.max(0, p.y - 20)), w: 48, h: 40 } // a small thing without a name of its own: exactly where the mouse is
  const e = at.find(e => wants.includes(e.tag)) || at.find(e => e.w * e.h < big * .35); if (e) return e; const w = Math.min(160, p.w || 160), h = 100
  return { tag: 'spot', text: '', x: Math.round(Math.max(0, p.x - w / 2)), y: Math.round(Math.max(0, p.y - h / 2)), w, h }
}
