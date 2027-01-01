// How a Notebot page is written down, for the app and the page alike. A page is a title, lines, and links to other pages.
export const LINK = /\[\[([^\[\]\n|]{1,120})(?:\|[^\[\]\n]*)?\]\]/g
export const slugOf = t => String(t).normalize('NFKD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'page'
export const titleOf = text => text.match(/^\s*#\s+(.+)/)?.[1].trim() || ''
let n = 0; export const uid = () => 'b' + ++n
export const PICTURE = /^\s*!\[([^\]\n]*)\]\((pictures\/[A-Za-z0-9][\w.-]{0,99})\)\s*$/
/** One line as a block: a heading, a point, a to-do, a quote, a picture or plain words. */
export function lineOf(x) {
  const pic = x.match(PICTURE); if (pic) return { id: uid(), k: 'img', x: pic[1], src: pic[2] }
  const m = x.match(/^\s*(#{1,6} |(?:[-*+•]|\d+[.)]) \[[ xX]?\] |\[[ xX]?\] |[-*+•] |\d{1,3}[.)] |> ?)/); if (!m) return { id: uid(), k: 'p', x: x.trimEnd() }
  const s = m[1]; return { id: uid(), k: s[0] === '#' ? 'h' : s[0] === '>' ? 'q' : s.includes('[') ? 'do' : /\d/.test(s) ? 'ol' : 'li', ...(/^\d+[.)] $/.test(s) && { n: parseInt(s) }), d: /x/i.test(s) || undefined, x: x.slice(m[0].length).trimEnd() }
}
export function parse(text) {
  const lines = text.split('\n'), i = lines.findIndex(l => l.trim()), first = lines[i] || '', titled = /^\s*#\s+/.test(first), rest = titled ? lines.slice(i + 1) : lines, links = []; let t = titled ? titleOf(first) : ''
  const b = rest.filter(l => { if (!l.trim() || /^(```.*|-{3,}|\*{3,})$/.test(l.trim())) return false; if (!l.startsWith('Linked: [[')) return true; for (const m of l.matchAll(LINK)) links.push(m[1]); return false }).map(lineOf)
  return { t, b, links }
}
export const mark = b => ({ h: '## ', li: '- ', ol: `${b.n || 1}. `, do: b.d ? '- [x] ' : '- [ ] ', q: '> ', p: '', img: '' })[b.k]
/** A block as the line it is in the file. */
export const raw = b => b.k === 'img' ? `![${b.x.replace(/[\[\]\n]/g, ' ').trim()}](${b.src})` : mark(b) + b.x.replace(/\n/g, ' ')
/** Numbered lines count up by themselves. */
export const numbered = b => { let n = 0; for (const x of b) x.k === 'ol' ? x.n = ++n : n = 0; return b }
/** Words without the signs for bold, slanted, struck and code. */
export const unstyled = x => x.replace(/(\*\*|~~|`)(\S(?:.*?\S)?)\1/g, '$2').replace(/(^|[^*\w])\*([^\s*](?:[^*]*[^\s*])?)\*(?![*\w])/g, '$1$2')
/** Lines with the empty lines between them that a page has. */
export const spaced = lines => { let was = ''; return lines.flatMap(l => { const b = lineOf(l), k = /^# /.test(l) ? 't' : b.k, gap = was && !(k === was && !['p', 'h', 'img'].includes(k)); was = k; return gap ? ['', l] : [l] }).join('\n') + '\n' }
export function write({ t, b, links }) {
  const out = ['# ' + (t.replace(/\s+/g, ' ').trim() || 'Untitled')]; let was = 'title'
  for (const x of numbered(b)) { if (!x.x.trim() && x.k !== 'do' && x.k !== 'img') continue; if (!(x.k === was && x.k !== 'p' && x.k !== 'img')) out.push(''); out.push(raw(x)); was = x.k }
  if (links.length) out.push('', 'Linked: ' + links.map(l => `[[${l}]]`).join(', ')); return out.join('\n') + '\n'
}
