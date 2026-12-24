// Everything the agent does, as something you can look at: files, commands, searches, and its browser with a live cursor.
import { Mine, apply, caret, diff } from './text.js'
import hljs from '/hl.js'
import { el, icon, rich } from './kit.js'
import { wishes, fileName, gist, listed, neat, siteOf } from './plain.js'
import { boardSize } from './layout.js'
import { chart } from './panels.js'
import { known } from './apps.js'
import { logos } from './logos.js'
const byExt = { js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', html: 'xml', htm: 'xml', svg: 'xml', vue: 'xml', svelte: 'xml', css: 'css', scss: 'scss', less: 'less', json: 'json', md: 'markdown', py: 'python', rb: 'ruby', rs: 'rust', go: 'go', java: 'java', kt: 'kotlin', c: 'c', h: 'c', cpp: 'cpp', cs: 'csharp', php: 'php', sh: 'bash', zsh: 'bash', yml: 'yaml', yaml: 'yaml', toml: 'ini', ini: 'ini', sql: 'sql', swift: 'swift', lua: 'lua' }
export function code(text, path = '', cls = '') {
  const lang = byExt[path.split('.').pop().toLowerCase()], pre = el('pre', { class: 'code ' + cls }), c = el('code')
  if (lang && hljs.getLanguage(lang) && text.length < 120000) c.innerHTML = hljs.highlight(text, { language: lang, ignoreIllegals: true }).value // highlight.js escapes the text itself
  else c.textContent = text
  pre.append(c); return pre
}
export const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }
export const placeOf = u => { try { return hostOf(u) + decodeURIComponent(new URL(u).hash).replace('#', ', ').replaceAll('_', ' ').slice(0, 60) } catch { return hostOf(u) } }
export function inside(c) {
  if (c.kind === 'file') return c.op === 'edit' && c.old ? [code(c.old, c.path, 'gone'), code(c.text || '', c.path, 'added')] : [code(c.text || '', c.path)]
  if (c.kind === 'run') return [el('pre', { class: 'code term' }, el('b', {}, '$ ' + c.command), '\n' + (c.out || ''))]
  return [el('pre', { class: 'code' }, [c.text, c.out].filter(Boolean).join('\n\n') || (c.state === 'busy' ? 'Working on it' : 'Nothing to show'))]
}
export const pic = (shot, cls = '', alt = '') => el('img', { class: cls, src: `/shots/${shot}.png`, alt, draggable: false, loading: 'lazy', decoding: 'async' })
/** A click on the canvas that is not the start of a drag. */
export const press = fn => ({ onpointerdown: e => { if (e.button === 0) e.stopPropagation() }, onclick: fn })
const span = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s}s` : `${s / 60 | 0}m ${s % 60}s` }
const fold = (open, label, fn) => el('button', { class: 'fold', 'aria-expanded': String(open), 'aria-label': label, title: open ? 'Fold away' : 'Open', ...press(fn) }, icon('chev'))

/** What was asked. Folds its whole section. */
export function askNode(r, { toggle, redo }) {
  const t = r.t, n = r.steps.length, bits = [t.by && `Asked by ${t.by.name}`, t.ai && !t.shell && !t.note && `with ${t.ai}`, t.own && ({ run: 'their own AI is on it', wait: 'made by their own AI, not in the project yet', in: 'made by their own AI', no: 'left out of the project', none: 'with their own AI' }[t.own.state]), t.undone && 'Undone', !r.open && r.pics && `${r.pics} ${r.pics === 1 ? 'picture' : 'pictures'}`, !r.open && n && `${n} ${n === 1 ? 'step' : 'steps'}`, !r.open && t.took && span(t.took)].filter(Boolean)
  return el('header', { class: 'turn' + (r.open ? '' : ' shut') + (t.undone ? ' undone' : '') }, fold(r.open, r.open ? 'Fold this section' : 'Open this section', toggle), !r.open && r.cover && pic(r.cover, 'mini'),
    el('button', { class: 'ask-t', title: t.text, ...press(toggle) }, (t.note || t.shell) && icon(t.shell ? 'term' : 'pencil'), el('b', {}, neat(t.text)), bits.length > 0 && el('small', {}, bits.join(', '))), t.undone && !t.gone && el('button', { class: 'btn', ...press(redo) }, 'Bring back'))
}
/** An app's own logo, or its first letter. */
export function logo(a, cls = '') {
  const d = logos[a.logo] || logos[String(a.name).toLowerCase()], n = el('span', { class: 'logo ' + cls + (a.logo === 'huggingface' ? ' dark' : ''), 'aria-hidden': 'true', style: a.tint ? { background: a.tint } : {} }); if (!d) { n.append((/^.$/.test(a.logo || '') ? a.logo : String(a.name).trim().charAt(0)).toUpperCase()); return n }
  const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); v.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); p.setAttribute('fill', 'currentColor'); v.append(p); n.append(v); return n
}
const out = (url, ...kids) => el('a', { href: url, target: '_blank', rel: 'noreferrer noopener', onpointerdown: e => e.stopPropagation() }, ...kids), more = n => n > 0 && el('p', { class: 'none' }, `And ${n} more`)
const draw = {
  table: p => { const num = p.columns.map((_, c) => p.rows.every(r => /^[\s$€£¥]*-?[\d.,]*\s*%?$/.test(r[c] || ''))); return [el('table', {}, el('thead', {}, el('tr', {}, p.columns.map((c, i) => el('th', { class: num[i] ? 'num' : '' }, c)))), el('tbody', {}, p.rows.map((r, n) => el('tr', {}, p.columns.map((_, i) => el('td', { class: num[i] ? 'num' : '', title: r[i] || '' }, i === 0 && p.links?.[n] ? out(p.links[n], r[i] || 'Open') : tag(p.columns[i], r[i])))))))] },
  chart: p => [el('b', { class: 'v-name' }, p.name), ...chart(p)],
  facts: p => [p.title && el('b', { class: 'v-title' }, p.url ? out(p.url, p.title) : p.title), el('dl', {}, p.rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, tag(k, v))]))],
  links: p => p.items.map(l => l.url ? out(l.url, el('b', {}, l.title), el('small', {}, placeOf(l.url)), l.text && el('span', {}, l.text)) : el('div', { class: 'row' }, el('b', {}, l.title), l.text && el('span', {}, l.text))),
  list: p => [el('ul', {}, p.items.map(x => el('li', {}, x)))], doc: p => rich(p.text), none: p => [el('p', { class: 'none' }, p.text)],
}
/** A status reads faster with a color next to it. */
const tag = (k, v = '') => { if (!/^(status|state|stage|priority|health)$/i.test(k) || !v || v.length > 24) return v; const c = /^(done|ok|paid|shipped|active|open|complete|completed|success|succeeded|delivered|live|ready|resolved|healthy|merged|online|yes)$/i.test(v) ? 'good' : /^(late|failed|error|blocked|overdue|cancell?ed|rejected|urgent|high|down|unhealthy|expired|no)$/i.test(v) ? 'bad' : 'mid'; return el('span', { class: 'st-t ' + c }, v) }
/** What it looks for on the web, and the places it found, as pictures you can open. */
function findsNode(c, toggle) {
  const busy = c.state === 'busy', n = c.sites.length, reads = s => ({ read: 'Read', source: 'Used in the answer' })[s.how]
  const tile = s => out(s.url, el('span', { class: 'site-p' + (s.state === 'wait' ? ' wait' : s.state === 'gone' ? ' nopage' : '') }, s.shot ? pic(s.shot) : s.state === 'gone' ? el('em', {}, s.how === 'source' ? 'The answer links here, but this page does not exist' : 'This page does not exist') : el('i', {}, siteOf(s.url).charAt(0).toUpperCase())), el('b', {}, s.title || siteOf(s.url)), el('small', {}, [siteOf(s.url), reads(s)].filter(Boolean).join(', ')))
  return el('article', { class: `appc finds ${c.state}${c.open ? '' : ' shut'}`, style: { width: c.w + 'px' }, 'aria-label': 'Looking on the web' }, el('header', {}, el('span', { class: 'logo web', 'aria-hidden': 'true' }, icon('globe')), el('div', { class: 'tx' }, el('b', {}, busy ? 'Looking on the web' : c.state === 'failed' ? 'The search did not work' : 'Found on the web'), el('small', {}, n ? `${n} ${n === 1 ? 'place' : 'places'}` : busy ? 'Searching' : 'The places are in the answer')), busy && el('span', { class: 'spin' }), fold(c.open, c.open ? 'Fold what it found' : 'Open what it found', toggle)),
    c.open && el('div', { class: 'app-b' }, c.asks.length > 0 && el('div', { class: 'asked' }, c.asks.slice(-6).map(a => el('span', { title: a }, icon('search'), a))), n > 0 ? el('div', { class: 'sites' }, (busy ? c.sites : [...c.sites].sort((a, b) => !!b.shot - !!a.shot || (b.how !== 'found') - (a.how !== 'found'))).slice(0, 12).map(tile)) : busy && el('div', { class: 'ghost' }, el('i'), el('i'), el('i'))))
}
/** One question to a connected app and what came back, drawn instead of told. */
export function appNode(c, { toggle, look, more: see }) {
  if (c.finds) return findsNode(c, toggle)
  const a = known(c.appName) || { name: c.appName }, busy = c.state === 'busy', bad = c.state === 'failed', parts = c.view || []
  const body = c.open && el('div', { class: 'app-b' }, c.ask?.length > 0 && el('div', { class: 'asked' }, c.ask.map(([k, v]) => el('span', {}, el('small', {}, k), v))),
    busy && el('div', { class: 'ghost', 'aria-label': 'Waiting for the answer' }, el('i'), el('i'), el('i')), bad && el('p', { class: 'none bad' }, c.out ? c.out.slice(0, 300) : 'It did not answer.'),
    c.seen?.length > 0 && el('div', { class: 'v-pics n' + Math.min(4, c.seen.length) }, c.seen.map((p, i) => el('button', { title: 'See it bigger', ...press(() => look(i)) }, pic(p.shot, '', p.name || c.act)))),
    parts.map(p => el('section', { class: 'v v-' + p.is }, p.title && !/^(facts|chart)$/.test(p.is) && parts.length > 1 && el('b', { class: 'v-name' }, p.title), ...draw[p.is](p).filter(Boolean), more(p.more))), !busy && !bad && !parts.length && !c.seen?.length && el('p', { class: 'none' }, c.out ? c.out.slice(0, 300) : 'Done. It sent nothing back to show.'))
  const n = el('article', { class: `appc ${c.state}${c.open ? '' : ' shut'}`, style: { width: c.w + 'px' }, 'aria-label': `${c.appName}: ${c.act}` }, el('header', {}, logo(a), el('button', { class: 'tx', title: 'See the details', ...press(see) }, el('b', {}, c.act), el('small', {}, busy ? `Asking ${c.appName}` : bad ? `${c.appName} could not do this` : c.appName)), busy && el('span', { class: 'spin' }), fold(c.open, c.open ? 'Fold this answer' : 'Open this answer', toggle)), body); return n
}
/** The left column: its answer, then what it did. The browser works out the height, so nothing is ever cut off or overlaps. */
export function columnNode(r, b, seen, { open, toggle, step, look }) {
  const t = r.t, kids = [], err = r.last && !r.busy && (b.error || (b.shotError && 'Could not take a picture: ' + b.shotError))
  if (t.gave?.length) kids.push(el('div', { class: 'gave' }, t.gave.map(p => p.shot ? el('button', { title: p.name, ...press(() => look(p)) }, pic(p.shot, '', p.name)) : el('span', { class: 'chipf' }, icon('file'), p.name))))
  if (t.added?.length) kids.push(el('div', { class: 'also' }, t.added.map(a => el('p', {}, el('small', {}, a.by ? `${a.by.name} added` : 'You added'), neat(a.text), a.answer && el('span', { class: 'back' }, neat(a.answer))))))
  if (t.todo?.length > 1 && (r.busy || t.todo.some(x => x.state !== 'done'))) { const done = t.todo.filter(x => x.state === 'done').length; kids.push(el('section', { class: 'todo', 'aria-label': 'Its plan' }, el('header', {}, el('b', {}, 'Its plan'), el('small', {}, `${done} of ${t.todo.length} done`)), el('div', { class: 'meter' }, el('i', { style: { width: done / t.todo.length * 100 + '%' } })), el('ol', {}, t.todo.map(x => el('li', { class: x.state }, el('span', { class: 'tick' }, x.state === 'done' ? icon('check') : ''), x.text))))) }
  if (t.reply || err) {
    const long = !r.talk && (t.reply || '').length > (r.frames.length ? 480 : 900), all = open('reply:' + t.id, !long)
    kids.push(el('div', { class: 'reply' + (all ? '' : ' cut'), onpointerdown: e => e.stopPropagation() }, el('div', { class: 'words-in' }, rich(t.reply || '')), err && el('small', { class: 'warn' }, err), long && el('button', { class: 'more', onclick: () => toggle('reply:' + t.id, all) }, all ? 'Show less' : 'Read all')))
  }
  if (r.steps.length) {
    let here = null; const stageAt = s => t.stages?.findLast(x => x.at <= Math.min(...s.cards.map(c => c.at || Infinity)) + 400)
    const on = open('story:' + t.id, r.busy || b.status === 'failed'), every = open('steps:' + t.id, false), hide = !every && r.steps.length > 9 ? r.steps.length - 7 : 0, now = r.steps.find(s => s.state === 'busy')
    kids.push(el('section', { class: 'story' + (on ? '' : ' shut'), 'aria-label': 'What it did' }, el('button', { class: 'story-h', 'aria-expanded': String(on), ...press(() => toggle('story:' + t.id, on)) }, el('b', {}, 'What it did'), el('small', {}, now && !on ? now.say : `${r.steps.length} ${r.steps.length === 1 ? 'step' : 'steps'}${t.took && !r.busy ? ', ' + span(t.took) : ''}`), icon('chev')),
      on && el('div', { class: 'steps' }, r.steps.length > 9 && el('button', { class: 'more', ...press(() => toggle('steps:' + t.id, every)) }, every ? 'Show fewer' : `Show ${hide} earlier steps`),
        r.steps.slice(hide).flatMap(s => { const had = here; here = stageAt(s); return [here && here !== had && el('h4', { class: 'stage' }, here.text), s] }).filter(Boolean).map(s => { if (s.tagName) return s; const k = t.id + s.id + s.key, fresh = r.busy && !seen.has(k); seen.add(k); return el('button', { class: `did ${s.state}${s.risky ? ' risky' : ''}${fresh ? ' in' : ''}`, title: 'See more', ...press(() => step(s)) }, el('span', { class: 'dot' }, icon(s.icon)), el('span', { class: 'tx' }, el('b', {}, s.say), s.said && el('small', { class: 'aim-t' }, s.said), s.sub && el('small', {}, s.sub), s.got && el('small', { class: 'got' + (s.bad ? ' bad' : '') }, s.got))) }))))
  }
  return el('div', { class: 'col' + (r.talk ? ' talk' : '') }, kids)
}

/** A board of pictures it studied. The same tiles live on when it folds, so they glide between grid and stack. */
export function boardNode(old, d, { toggle, look, together }) {
  const node = old || el('section', { class: 'board' }), size = boardSize(d.pics.length, d.open), tiles = node.tiles ??= new Map(); node.act = { toggle, look, together }
  if (!old) { node.head = el('header'); node.append(node.head) }
  node.classList.toggle('shut', !d.open); node.classList.toggle('busy', !!d.busy); node.setAttribute('aria-label', d.title); node.style.width = size.w + 'px'; node.style.height = size.h + 'px'
  node.head.replaceChildren(el('button', { class: 'board-h', 'aria-expanded': String(d.open), title: d.open ? 'Fold into a stack' : 'Spread them out', ...press(() => node.act.toggle()) }, el('span', { class: 'tx' }, el('b', {}, d.title), el('small', {}, d.busy ? d.mulling ? 'Thinking about what it saw' : `Looking at ${d.pics.length > 1 ? 'them' : 'it'} right now` : d.sub)), icon('chev')), ...(d.open && d.together && d.pics.length > 1 ? [el('button', { class: 'btn slim', ...press(() => node.act.together()) }, 'Side by side')] : []))
  let late = 0
  d.pics.forEach((p, i) => {
    let t = tiles.get(p.shot); const a = size.at(i)
    if (!t) { t = el('button', { class: 'tile-p deal', style: { animationDelay: Math.min(late++, 14) * 55 + 'ms' }, ...press(() => node.classList.contains('shut') ? node.act.toggle() : node.act.look(i)) }, el('span', { class: 'ph' }, pic(p.shot, '', p.note || p.name || 'A picture it looked at')), el('span', { class: 'nm' }, icon('eye'), p.name || '')); t.addEventListener('animationend', () => { t.classList.remove('deal'); t.style.animationDelay = '' }, { once: true }); tiles.set(p.shot, t); node.append(t) }
    t.title = (p.close ? 'It looked at this one up close. ' : '') + (p.note || p.name || ''); t.classList.toggle('close', !!p.close); t.tabIndex = a.show && d.open ? 0 : -1
    Object.assign(t.style, { translate: `${a.x}px ${a.y}px`, width: a.w + 'px', height: a.h + 28 + 'px', rotate: a.r + 'deg', opacity: a.show ? 1 : 0, zIndex: 20 - Math.min(i, 19) })
  })
  for (const [k, t] of tiles) if (!d.pics.some(p => p.shot === k)) { t.remove(); tiles.delete(k) }
  return node
}

const cells = (t, sep) => { const out = [[]]; let v = '', q = false; for (let i = 0; i < t.length && out.length < 14; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { v += c; i++ } else q = false } else v += c } else if (c === '"') q = true; else if (c === sep) { out.at(-1).push(v); v = '' } else if (c === '\n') { out.at(-1).push(v.replace(/\r$/, '')); v = ''; out.push([]) } else v += c } out.at(-1).push(v); return out.filter(r => r.some(x => x.trim())) }
const sheet = (t, sep) => { const [head = [], ...rows] = cells(t, sep); return el('table', {}, el('thead', {}, el('tr', {}, head.slice(0, 6).map(x => el('th', {}, x)))), el('tbody', {}, rows.slice(0, 12).map(r => el('tr', {}, head.slice(0, 6).map((_, i) => el('td', {}, r[i] ?? '')))))) }
/** A document, with its wrapped lines joined and its code kept as code. */
const doc = t => el('div', { class: 'doc' }, t.split(/^```.*$/m).flatMap((x, i) => i % 2 ? el('pre', { class: 'code' }, x.replace(/^\n|\n$/g, '')) : rich(x.replace(/([^\n])\n(?!\s*(?:[-*#>|]|\d+[.)]|\n|$))/g, '$1 '))))
/** A spreadsheet with its pages. Picking a page only changes what you see. */
function book(f) {
  const box = el('div', { class: 'book' }), draw = n => { const s = f.sheets[n], cols = Math.max(1, ...s.rows.map(r => r.length)); box.replaceChildren(...[f.sheets.length > 1 && el('div', { class: 'book-t', role: 'tablist' }, f.sheets.map((x, i) => el('button', { role: 'tab', type: 'button', 'aria-selected': String(i === n), ...press(e => { e.stopPropagation(); draw(i) }) }, x.name))), el('table', {}, el('tbody', {}, s.rows.map(r => { const lone = r.filter(Boolean).length === 1 && r[0]; return el('tr', { class: lone ? 'lone' : '' }, lone ? el('td', { colSpan: cols }, r[0].trim()) : Array.from({ length: cols }, (_, i) => el('td', { class: /^-?[$€£¥]?-?[\d,.]+%?$/.test(r[i] || '') ? 'num' : '' }, r[i] || ''))) }))), s.more > 0 && el('p', { class: 'none' }, `And ${s.more} more rows`)].filter(Boolean)) }; draw(0); return box
}
/** What it is writing this very second, before the file is even saved. */
export function draftNode(d) {
  return [el('b', {}, `Writing ${fileName(d.path)}`), el('small', {}, [`${d.lines} ${d.lines === 1 ? 'line' : 'lines'} so far`, d.parts?.length && `now ${listed(d.parts.slice(-3), 3)}`].filter(Boolean).join(', ')), code(d.text, d.path, 'live-c')]
}
/** While it thinks: the things you asked for, lit up as it gets to them, and the colours it is choosing. */
export function ideasNode(m, ask) {
  const own = m?.parts || wishes(ask).map(text => ({ text, n: 0 })), parts = own.length > 1 ? own : (m?.topics || []).map(text => ({ text, n: 1 }))
  return [parts.length > 0 && el('ul', { class: 'wish' }, parts.map(p => el('li', { class: m?.on === p.text ? 'on' : p.n ? 'did-t' : '' }, (p.text.charAt(0).toUpperCase() + p.text.slice(1)).replace(/\b([23])d\b/i, '$1D')))), m?.colors?.length > 1 && el('div', { class: 'swatch', 'aria-label': 'Colours it is choosing' }, m.colors.map(c => el('i', { style: { background: c }, title: c })))].filter(Boolean)
}
/** Its thinking as one plain sentence. Code is left out, and the last good sentence stays until there is a new one. */
export const musing = l => { const g = gist(l.thought); if (g) l.g = g; return l.g || (l.thought?.length > 60 ? l.steps?.some(s => s.card) ? 'Working out the next step.' : 'Working out the details before it writes anything.' : l.steps?.some(s => s.card) ? 'Deciding what to do next.' : 'Reading what you asked for.') }
/** A file as what it is: a document reads like one, a table looks like one. */
export function show(f, path) {
  if (f.image) return el('img', { src: f.image, alt: path, draggable: false }); if (f.sheets?.length) return book(f)
  if (f.program) return el('div', { class: 'calm' }, icon('play'), el('p', {}, `The finished program, ${f.size > 1e6 ? (f.size / 1e6).toFixed(1) + ' MB' : Math.ceil(f.size / 1e3) + ' KB'}. Press Run it to open it.`)); if (f.binary) return el('div', { class: 'calm' }, icon('file'), el('p', {}, 'This kind of file opens in its own app. It is in the project folder.'))
  if (/\.(csv|tsv)$/i.test(path)) return sheet(f.text, /tsv$/i.test(path) ? '\t' : ','); if (/\.(md|markdown|txt)$/i.test(path)) return doc(f.text); return code(f.text, path)
}
/** Shows where the newest part went, so you can watch a file grow piece by piece. */
function point(body, f, m) {
  const pre = body.querySelector('pre.code'), late = Date.now() - m.at < 8000; if (!pre || !f.text) return; if (m.first) { if (late) pre.classList.add('types'); return }
  const want = String(m.fresh || '').replace(/\n?…$/, ''), at = want.trim().length > 3 ? f.text.indexOf(want) : -1; if (at < 0) return
  const from = f.text.slice(0, at).split('\n').length - 1, n = want.replace(/\n$/, '').split('\n').length, band = el('i', { class: 'fresh', style: { top: `calc(10px + ${from * 1.5}em)`, height: n * 1.5 + 'em' } }); pre.append(band); body.scrollTop = Math.max(0, band.offsetTop - 34)
}
/** Something it made that is not a web page. */
export function madeNode(m, { load, open, run }) {
  if (m.checks) { const { good, bad, list } = m.checks, some = list.slice(0, list.length > 7 ? 6 : 7); return el('article', { class: 'made checks' + (m.now ? ' busy' : '') }, el('header', {}, icon('check'), el('b', {}, m.name)), el('button', { class: 'made-o', 'aria-label': 'Open what it checked', title: 'Open', ...press(open) }, el('div', { class: 'made-b' }, el('p', { class: 'tally' + (bad ? ' bad' : '') }, bad ? `${bad} of ${good + bad} did not pass` : good === 1 ? 'It passed' : `All ${good} passed`), el('ul', {}, some.map(x => el('li', { class: x.ok ? '' : 'bad' }, icon(x.ok ? 'check' : 'x'), el('span', {}, x.name)))), list.length > some.length && el('small', {}, `and ${list.length - some.length} more`)))) }
  const wide = m.screen && Math.max(20, ...m.screen.map(r => r.reduce((n, x) => n + x[0].length, 0))), body = el('div', { class: 'made-b' }, m.screen ? el('pre', { class: 'code term scr', style: { fontSize: Math.min(15, 392 / (wide * .605), 248 / (m.screen.length * 1.25)) + 'px' } }, m.screen.flatMap(r => [...r.map(([x, s]) => { const e = el('span', {}, x); if (s) e.style.cssText = s; return e }), '\n'])) : m.print !== undefined ? el('pre', { class: 'code term' }, m.print) : ''), kind = m.path && fileName(m.path), n = el('article', { class: 'made' + (m.now ? ' busy' : '') + (m.lone ? ' lone' : '') }, el('header', {}, icon(m.icon), el('b', { title: kind || m.name }, m.name), m.now && el('small', {}, 'Being written'), run && el('button', { class: 'btn main slim', ...press(run) }, icon('play'), m.game ? 'Play it' : 'Run it')), el(/\.xls[xm]$/i.test(m.path || '') ? 'div' : 'button', { class: 'made-o', ...(/\.xls[xm]$/i.test(m.path || '') ? { onpointerdown: e => { if (e.target.closest('[role=tab]')) e.stopPropagation() }, ondblclick: open } : { 'aria-label': `Open ${m.name}`, title: 'Open', ...press(open) }) }, body))
  if (m.path) load(m.path).then(f => { body.replaceChildren(show(f, m.path)); if (f.program && !run && m.start) n.querySelector('header').append(el('button', { class: 'btn main slim', ...press(m.start) }, icon('play'), m.game ? 'Play it' : 'Run it')); point(body, f, m) }, () => body.replaceChildren(el('div', { class: 'calm' }, el('p', {}, 'This file is not there any more.')))); return n
}
/** The person's own sticky note or picture. */
const face = p => el('span', { class: 'face', style: { background: p?.color || '#6b7075' } }, (p?.name || '?').charAt(0).toUpperCase())
/** @names stand out. Text from people is only ever put in as text. */
const named = t => t.split(/(@[\p{L}\p{N}_-]+)/u).map(x => x.startsWith('@') ? el('b', { class: 'at' }, x) : x)
const when = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : new Date(t).toLocaleDateString() }
/** A comment and its answers, pinned to a spot. It is for people; the AI only gets it when someone asks. */
export function talkNode(it, { say, settle, drop, use }) {
  const list = el('div', { class: 'talk-l' }), box = el('textarea', { rows: 1, placeholder: 'Reply', 'aria-label': 'Reply', onpointerdown: e => e.stopPropagation(), oninput: () => { box.style.height = 'auto'; box.style.height = box.scrollHeight + 'px' }, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); const t = box.value.trim(); if (t) { box.value = ''; say(t) } } } })
  const ok = el('button', { class: 'ic', ...press(() => settle(!n.it.done)) }, icon('check')), n = el('article', { class: 'item talk-c' }, el('header', {}, ok, el('span', { class: 'grow' }), el('button', { class: 'btn slim ask-ai', ...press(() => use(n.it.talk.map(m => m.text).join('\n'))) }, 'Ask the AI'), el('button', { class: 'ic drop', title: 'Remove', 'aria-label': 'Remove', ...press(drop) }, icon('trash'))), list, box); n.dataset.item = it.id
  n.sync = x => { n.it = x; n.classList.toggle('done', !!x.done); ok.title = x.done ? 'Open again' : 'Mark as done'; ok.setAttribute('aria-label', ok.title); const s = JSON.stringify([x.talk, x.done]); if (s === n.sig) return; n.sig = s; list.replaceChildren(...(x.done ? x.talk.slice(0, 1) : x.talk).map(m => el('div', { class: 'say' }, face(m.by), el('div', {}, el('small', {}, el('b', {}, m.by?.name || 'Someone'), ' ', when(m.at)), el('p', {}, named(m.text))))), x.done ? el('small', { class: 'by' }, `Done, ${x.done.name}`) : '') }
  n.sync(it); return n
}
export function itemNode(it, { typing, drop, use }) {
  const bar = el('div', { class: 'item-bar' }, el('button', { class: 'btn slim', ...press(() => use(it.shot ? null : n.querySelector('textarea').value)) }, it.shot ? 'Use in message' : 'Ask for this'), el('button', { class: 'ic', 'aria-label': 'Remove', title: 'Remove', ...press(drop) }, icon('trash')))
  const n = el('article', { class: 'item' + (it.shot ? ' photo' : ' sticky') }); n.dataset.item = it.id; if (it.shot) { n.append(pic(it.shot, '', it.name), bar); return n }
  const t = el('textarea', { value: it.text, placeholder: 'Write a note', 'aria-label': 'Sticky note', rows: 3, onpointerdown: e => e.stopPropagation(), oninput: () => { fit(); mine.type(t.value) } }), fit = () => { t.style.height = 'auto'; t.style.height = Math.max(84, t.scrollHeight) + 'px' }, who = el('span', { class: 'pen', hidden: true })
  let mine, timer; const start = (text, ver) => { mine = new Mine(text, ver, (ver, op) => { if (!typing(it.id, ver, op)) { mine.out = false; clearTimeout(timer); timer = setTimeout(() => mine.push(), 1200) } }, (text, op) => { const a = caret(t.selectionStart, op), b = caret(t.selectionEnd, op), on = document.activeElement === t; t.value = text; if (on) t.setSelectionRange(a, b); fit() }) }; start(it.text, it.ver || 0)
  /** News from the others. When something was missed, start again from the shared text and put what I typed since on top. */
  n.hear = m => {
    if (m.reset) { const typed = diff(mine.base, t.value); start(m.reset.text, m.reset.ver); if (typed && typed.at + typed.del <= m.reset.text.length) t.value = apply(m.reset.text, typed); else t.value = m.reset.text; fit(); return mine.type(t.value) }
    if (!mine.hear(m.ver, m.op, m.mine)) return typing(it.id, -1, null); if (!m.mine) { who.hidden = false; who.textContent = m.by.name; who.style.background = m.by.color; clearTimeout(n.pen); n.pen = setTimeout(() => { who.hidden = true }, 2500) }
  }
  n.sync = x => { if ((x.ver || 0) > mine.ver && !mine.out && t.value === mine.base) { start(x.text, x.ver); t.value = x.text } }
  n.fit = fit; n.append(el('div', { class: 'grip' }), who, t, bar); return n
}

/** The live browser window. One element that lives as long as the canvas is open, so the video never restarts. */
export function makeBrowser() {
  const cv = el('canvas', { width: 1280, height: 800 }), g = cv.getContext('2d'), addr = el('span', {}, 'New page'), cur = el('div', { class: 'cursor' }), box = el('div', { class: 'aim' })
  cur.innerHTML = '<svg viewBox="0 0 28 32" width="28" height="32" aria-hidden="true"><path d="M3 2v22l6-5.500 4 9.500 4.500-2-4-9.200 8.500-.6Z" fill="#fff" stroke="#17181a" stroke-width="2" stroke-linejoin="round"/></svg><i>OpenCode</i>'
  const node = el('section', { class: 'browser', 'aria-label': 'The agent’s browser, live' }, el('header', {}, icon('globe'), addr, el('small', {}, 'Live')), el('div', { class: 'screen' }, cv, box, cur)); let n = 0, shown = false, aim
  const put = (x, y) => { cur.style.left = x / 12.8 + '%'; cur.style.top = y / 8 + '%' }; put(640, 400)
  const draw = async data => { const mine = ++n, raw = atob(data), a = Uint8Array.from(raw, c => c.charCodeAt(0)), b = await createImageBitmap(new Blob([a], { type: 'image/jpeg' })).catch(() => null); if (b && mine >= n - 2) { const k = Math.min(1280 / b.width, 800 / b.height), w = b.width * k > 1200 ? 1280 : b.width * k; g.clearRect(0, 0, 1280, 800); node.classList.toggle('slim', w < 1280); g.drawImage(b, (1280 - w) / 2, 0, w, 800); shown = true } b?.close() }
  const goto = (u, loading) => { addr.textContent = String(u || 'New page').replace(/^https?:\/\/(www\.)?/, '').replace(/^(localhost|127\.0\.0\.1)(:\d+)?\/?/, 'Your app  /').replace(/ {2}\/$/, '').slice(0, 90); node.classList.toggle('loading', !!loading) }
  return { node, name: who => { const i = cur.querySelector('i'); if (i.textContent !== who) i.textContent = who }, get shown() { return shown }, reset() { g.clearRect(0, 0, 1280, 800); shown = false; goto('') },
    on(e) {
      if (e.type === 'cast') draw(e.data); else if (e.type === 'where') goto(e.url, e.loading); else if (e.type === 'now') { draw(e.cast); goto(e.url); put(e.x, e.y) }
      else if (e.type === 'cursor') { put(e.x, e.y); cur.dataset.do = e.do
        if (e.box) { Object.assign(box.style, { left: e.box.x / 12.8 + '%', top: e.box.y / 8 + '%', width: e.box.width / 12.8 + '%', height: e.box.height / 8 + '%' }); box.classList.add('on'); clearTimeout(aim); aim = setTimeout(() => box.classList.remove('on'), 1500) }
        if (e.do === 'click') { const r = el('div', { class: 'ripple', style: { left: cur.style.left, top: cur.style.top } }); node.querySelector('.screen').append(r); setTimeout(() => r.remove(), 700) } }
    } }
}
