// What was made, as the real thing: a page you can use, a program you can type into, an extension or app you can open.
// Pictures of it are one click away, and they are what everyone sees who is not at this computer.
import { sheetOf, turnsOf } from '../now.js'
import { el, icon } from '../kit.js'
import { livePage, liveWindow } from '../live.js'
import { mainOf } from '../layout.js'
import { madeFiles } from '../plain.js'

/** What kind of thing this project is, from what is in it: { kind: 'web' | 'run' | 'ext' | 'app' | 'none', file, last }. */
export function productOf(b) {
  const turns = turnsOf(b), ids = new Set(turns.map(t => t.id)), files = turns.flatMap(t => t.files || []), last = (b.frames || []).findLast(f => f.kind !== 'page' && (!f.turn || ids.has(f.turn) || !(b.turns || []).some(t => t.id === f.turn)))
  if (last?.ext !== undefined) return { kind: 'ext', last }
  const file = mainOf(madeFiles(files, !!last && !last.win)) || null
  if (last?.win || b.app) return { kind: 'app', file, last }
  if (last || files.some(f => /(^|\/)[^/]+\.html?$/i.test(f) && !/(^|\/)(node_modules|\.)/.test(f))) return { kind: 'web', file, last }
  return file ? { kind: 'run', file } : { kind: 'none' }
}
const plays = b => /\b(game|play|adventure|quiz|puzzle)\b/i.test(b.title + ' ' + (b.turns?.[0]?.text || ''))

export default { id: 'result', name: 'Result', hint: 'The real thing, ready to use', icon: 'eye', scope: 'one', open(root, x) {
  let pics = [], at = -1, stay = false, side = 'live', sig = '', made = null, off = null, state = '', shown = '', wide = '', closed = false, tries = 0
  const stage = el('div', { class: 'rs-v' }), bar = el('div', { class: 'rs-b' }), none = el('p', { class: 'vw-none' }), sheet = el('pre', { class: 'sheet' })
  const img = el('img', { alt: 'Result', onerror: () => { page.hidden = true; none.hidden = false; none.textContent = 'Picture unavailable' } })
  const page = el('button', { type: 'button', class: 'rs-p', title: 'Look closer', onclick: () => x.see(pics, at, x.b.title) }, img)
  const arrow = (name, by) => el('button', { class: 'ic', 'aria-label': name, title: name, onclick: () => step(by) }, icon(by < 0 ? 'left' : 'right'))
  const prev = arrow('Older', -1), next = arrow('Newer', 1), say = el('span', { class: 'rs-s', 'aria-live': 'polite' }), flip = el('span', { class: 'rs-n' }, prev, say, next)
  root.append(el('div', { class: 'rs' }, stage, page, sheet, none, bar))
  const btn = (name, ic, fn, more) => el('button', { type: 'button', class: 'btn slim', onclick: fn, ...more }, ic && icon(ic), name)
  let served = '' // a program that turns out to be a website's own server is shown as that website
  const what = () => { const p = productOf(x.b); return p.kind === 'run' && served === x.b.id + p.file ? { ...p, kind: 'web' } : p }, can = () => !!x.live && what().kind !== 'none', live = () => can() && side === 'live'

  /* ---------- the real thing ---------- */
  /** Ends whatever runs in here. */
  function stop() { tries++; const m = made; made = null; off?.(); off = null; m?.stop?.(); stage.replaceChildren(); state = '' }
  /** A calm first screen: the newest picture behind one button. */
  function offer({ title, text, button, ic = 'play', fn, more }) {
    const f = what().last, shot = f && (f.shot || f.id); stage.replaceChildren(el('div', { class: 'rs-o' + (shot ? ' has' : '') }, shot && el('img', { src: `/shots/${encodeURIComponent(shot)}.png`, alt: '', onerror: e => e.target.remove() }), el('div', { class: 'rs-c' }, title && el('b', {}, title), text && el('p', {}, text), el('div', { class: 'rs-a' }, button && el('button', { type: 'button', class: 'btn main', onclick: fn }, icon(ic), button), more)))); state = 'offer'; tools()
  }
  const fail = (e, again) => offer({ title: 'It did not start', text: String(e?.message || e || '').slice(0, 240), button: 'Try again', ic: 'redo', fn: again, more: btn('Ask the agent to fix it', '', () => x.tell(`It does not start. This is what it says: ${String(e?.message || e || '').slice(0, 600)}`)) })
  const version = () => { const f = what().last; return f ? f.shot || f.id : JSON.stringify(turnsOf(x.b).map(t => t.took || 0)) }
  async function openPage(how = {}) {
    const mine = ++tries, b = x.b, seen = version(); if (!how.peek) offer({ title: 'Starting it…' }); state = 'wait'
    let r; try { r = await x.live.open(b, how) } catch (e) { if (mine === tries && !closed) fail(e, () => openPage({ again: true })); return } if (mine !== tries || closed) return
    if (r.ext) return offerExt(); if (r.none) return offer({ title: b.status === 'working' ? 'Not ready to use yet' : 'There is no page to open' })
    if (r.needs) return offer({ title: 'Ready to use', text: 'It runs with a small server of its own, on this computer.', button: 'Start it', fn: () => openPage() })
    if (!r.here) return offer({ title: new URL(r.url).host, text: 'This one lives on the internet, so it opens in a tab of its own.', button: 'Open it', ic: 'globe', fn: () => window.open(r.url, '_blank', 'noopener') })
    const frame = livePage(r.url, `${b.title}, ready to use`); stage.replaceChildren(el('div', { class: 'rs-w' }, frame)); made = { kind: 'web', url: r.url, frame, seen }; state = 'on'; tools()
  }
  const offerExt = () => offer({ title: what().last?.name || 'Your extension', text: 'It runs in a browser of its own, away from yours.', button: 'Use it', fn: () => openExt() })
  async function openExt(again) {
    const mine = ++tries, b = x.b, last = what().last; offer({ title: 'Starting it…' }); state = 'wait'; try { await x.live.open(b, { again }) } catch (e) { if (mine === tries && !closed) fail(e, () => openExt(true)); return } if (mine !== tries || closed) return
    const room = stage.getBoundingClientRect(), w = liveWindow({ width: Math.floor(Math.min(room.width, room.height * 1.6)), poster: last && (last.shot || last.id), send: m => x.live.hands({ board: b.id, ...m }) }); off?.(); off = x.live.casts(w.see); stage.replaceChildren(w.node); made = { kind: 'ext', seen: version() }; state = 'on'; tools()
  }
  function run() {
    const { file, kind } = what(), b = x.b; stop(); const p = x.live.program(b, file, null, e => { if (made?.p !== p) return; if (e.lost) return refresh(true); state = 'over'; made.bad = !!(e.fail || e.end); tools() })
    made = { kind, p, file, seen: version(), stop: () => p.stop() }; state = 'on'; p.node.classList.add('rs-t'); const f = what().last
    stage.replaceChildren(kind === 'app' ? el('div', { class: 'rs-d' }, f && el('img', { src: `/shots/${encodeURIComponent(f.shot || f.id)}.png`, alt: 'How it looks' }), el('p', {}, icon('desktop'), 'Its window opens on your screen. What it says shows up here.'), p.node) : p.node); tools(); requestAnimationFrame(() => { if (made?.p === p) p.start() })
  }
  /** What can be done with it, in one short row under it. */
  function tools() {
    const p = what(), on = live(), fresh = made && made.seen !== version() && !['wait', 'offer'].includes(state), again = () => made?.kind === 'web' ? (made.seen = version(), made.frame.src = made.url, tools()) : made?.kind === 'ext' ? openExt(true) : run(), many = pics.length > 0
    const both = can() && many && el('span', { class: 'rs-g', role: 'group', 'aria-label': 'What to show' }, [['live', p.kind === 'run' || p.kind === 'app' ? 'Run it' : 'Use it'], ['pics', 'Pictures']].map(([id, name]) => el('button', { type: 'button', 'aria-pressed': String(side === id), onclick: () => { if (side === id) return; side = id; refresh(true) } }, name)))
    const l = [both, ...(!on ? [pics.length > 1 && flip] : state === 'on' || state === 'over' ? [
      made?.kind === 'web' && el('span', { class: 'rs-g', role: 'group', 'aria-label': 'Screen' }, [['', 'desktop', 'As on a computer'], ['phone', 'phone', 'As on a phone']].map(([id, ic, name]) => el('button', { type: 'button', class: 'pic-b', title: name, 'aria-label': name, 'aria-pressed': String(wide === id), onclick: () => { wide = id; size(); tools() } }, icon(ic)))),
      btn(fresh ? 'Show the newest version' : 'Start again', 'redo', again, fresh ? { class: 'btn slim main' } : {}), made?.kind === 'web' && btn('Open in a tab', 'globe', () => window.open(made.url, '_blank', 'noopener')),
      made?.p && btn('Tell the agent about this', 'talk', () => x.live.tell(made.file?.split('/').pop() || 'it', made.p.text(40)), made.bad ? { class: 'btn slim main' } : {})] : [])].filter(Boolean)
    const s = JSON.stringify([side, state, p.kind, many, pics.length > 1, fresh, wide, made?.bad, on]); if (s === shown) return; shown = s; bar.hidden = !l.length; bar.replaceChildren(...l)
  }
  const size = () => { stage.classList.toggle('phone', wide === 'phone' && what().kind === 'web') }

  /* ---------- pictures of it ---------- */
  function show() {
    const p = pics[at], b = x.b
    if (!p) {
      page.hidden = true; img.removeAttribute('src'); const paper = sheetOf(b); sheet.hidden = !paper; if (paper && sheet.textContent !== paper.text) sheet.textContent = paper.text; none.hidden = !!paper
      const files = turnsOf(b).some(t => t.files?.length), message = b.asks?.length ? 'Waiting for your answer' : b.status === 'working' ? 'Waiting for something to show' : b.status === 'stopped' ? 'Stopped before anything was ready' : b.status === 'failed' ? 'Could not finish' : files ? 'The files are on the canvas' : 'No result yet'
      if (none.textContent !== message) none.textContent = message; return
    }
    sheet.hidden = true; const src = '/shots/' + encodeURIComponent(p.shot) + '.png'
    if (img.getAttribute('src') !== src) { none.hidden = true; page.hidden = false; img.src = src; page.scrollTop = 0 } else if (none.hidden) page.hidden = false
    page.classList.toggle('phone', p.w < 700); const active = document.activeElement; prev.disabled = at === 0; next.disabled = at === pics.length - 1
    if (active === prev && prev.disabled) next.focus(); if (active === next && next.disabled) prev.focus(); const caption = (at + 1) + ' of ' + pics.length; if (say.textContent !== caption) say.textContent = caption
  }
  function step(n) { if (!pics[at + n]) return; at += n; stay = at < pics.length - 1; show() }

  /** Shows the right thing for what this project is by now. What runs is left alone, so nothing you typed is lost. */
  function refresh(force) {
    const p = what(), on = live(), s = JSON.stringify([x.b.id, on, p.kind, p.kind === 'web' ? '' : p.file]); stage.hidden = !on; if (on) page.hidden = sheet.hidden = none.hidden = true; else show()
    if (s !== sig || force) {
      sig = s; stop(); shown = ''; size(); if (!on) return tools()
      if (p.kind === 'web') openPage({ peek: true })
      else if (p.kind === 'ext') offerExt()
      else if (p.kind === 'app' && !p.file) offer({ title: 'This is how it looks', text: 'Ask the agent how to open it on your computer.' })
      else { if (p.kind === 'run') { const mine = tries, id = x.b.id + p.file; x.live.open(x.b, { peek: true }).then(r => { if (closed || mine !== tries || made || r.none) return; if (r.ext) return offerExt(); served = id; refresh(true) }, () => {}) }
        offer({ title: p.file.split('/').pop(), text: sheetOf(x.b)?.ran && !p.last ? '' : p.kind === 'app' ? 'It opens in a window of its own.' : 'It runs on this computer, and you can type into it.', button: p.kind === 'app' ? 'Open it' : plays(x.b) ? 'Play it' : 'Run it', fn: run }) }
      return
    }
    if (on && state === 'offer' && p.kind === 'web' && made === null && version() !== refresh.seen) { refresh.seen = version(); return void openPage({ peek: true }) } refresh.seen = version()
    // a page nobody is using right now simply shows the newest version; one you are in keeps still and offers it
    if (made?.kind === 'web' && made.seen !== version() && document.activeElement !== made.frame) { made.seen = version(); made.frame.src = made.url } tools()
  }
  function update(y) {
    x = y; const was = pics[at]?.shot
    pics = (x.b.frames || []).flatMap(f => [...(f.past || []), f]).filter(p => p.shot || p.id).map(p => ({ shot: p.shot || p.id, w: p.w, at: p.at, name: 'How it looked' })).sort((a, b) => a.at - b.at)
    const same = pics.findIndex(p => p.shot === was); stay = stay && same >= 0; at = stay ? same : pics.length - 1; refresh()
  }
  function key(e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !pics.length || live()) return
    if (!root.contains(e.target) && e.target !== root.parentNode && e.target !== document.body) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowLeft' ? -1 : 1) }
  }
  update(x); document.addEventListener('keydown', key)
  return { update, close() { closed = true; stop(); document.removeEventListener('keydown', key) } }
} }
