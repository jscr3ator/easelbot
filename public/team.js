// The agents that work at the same time, as one row of live pictures at the top of the canvas.
import { el, icon } from './kit.js'
import { names, waitsFor } from './now.js'
import { face, lookOf, parts, tones } from './face.js'
export const isBusy = h => ['start', 'run', 'join', 'mix'].includes(h.state); const busy = isBusy
const words = h => ({ start: 'Getting ready', join: 'Putting its part in the project', mix: 'Being combined with the rest', in: 'In your project', out: 'Taken out', same: 'Changed no files', clash: 'Changed the same place as another agent', failed: h.why || 'Ran into a problem', stopped: 'Stopped halfway', left: 'Left out' })[h.state]
/** What a helper does this second, and the AI it runs on, which is always shown. `c` is its own canvas. */
export const lineOf = (h, c) => h.state === 'run' ? c?.asks?.length ? 'Has a question for you' : waitsFor(h) || c?.live?.line || 'Working' : words(h)
export const aiOf = (h, c) => h.ai || names.of(h.model || c?.model) || ''
/** The parts that matter now: whatever is going on or waits for you, and what came in since your last request. */
const now = b => { const since = b.turns.findLast(t => t.by?.id !== 'easelbot' && !t.shell)?.at || 0; return (b.team || []).filter(h => busy(h) || ['clash', 'failed', 'stopped'].includes(h.state) || (h.state !== 'left' && (h.at >= since || (h.when || 0) >= since))) }
/** One colour for each helper that matters now: its own, or the next free one. Its face, its tile and its cursor all wear it. */
export function colorsOf(b) {
  const who = b.turns.at(-1)?.who, tone = w => tones[parts(lookOf(w)).tone], used = new Set([who ? tone(who) : tones[0]])
  return new Map(now(b).map(h => { const own = tone(h.who || { name: h.name }), c = !used.has(own) ? own : tones.find(t => !used.has(t)) || own; used.add(c); return [h.id, c] }))
}
export function team({ boards, cur, me, act, select, cover, wayOf, moved, toast, onCanvas = () => false }) {
  const box = document.querySelector('#team'); let sig = '', wide = false; const kept = new Map()
  const go = (b, h, what, done) => async e => { e.stopPropagation(); e.currentTarget.disabled = true; try { await act('POST', `/boards/${b.id}/team/${h.id}`, { what }); if (done) toast(done) } catch { sig = ''; draw() } }
  const small = (name, fn, main) => el('button', { type: 'button', class: 'btn slim' + (main ? ' main' : ''), onclick: fn }, name)
  const ai = h => aiOf(h, boards.get(h.board)), together = l => { const all = [...new Set(l.map(ai).filter(Boolean))]; return !all.length ? '' : all.length < 3 ? ` with ${all.join(' and ')}` : ` with ${all.length} different AIs` }
  function tile(b, h) {
    const c = boards.get(h.board), f = c && cover(c), own = me().role === 'own', t = c?.turns.at(-1), way = h.state === 'run' && t && wayOf(t), asks = h.state === 'run' && c?.asks.length, line = lineOf(h, c), color = colorsOf(b).get(h.id), look = c && own ? () => select(c.id) : null
    const acts = !own ? [] : h.state === 'run' ? [asks ? small('Answer', look, true) : small('Stop', go(b, h, 'stop'))] : h.state === 'clash' ? [small('Combine', go(b, h, 'in'), true), small('Leave out', go(b, h, 'out'))] : h.state === 'failed' || h.state === 'stopped' ? [c && small('Put in anyway', go(b, h, 'in')), small('Leave out', go(b, h, 'out'))] : h.state === 'in' ? [small('Take out', go(b, h, 'out', `“${h.name}” is out of the project.`))] : h.state === 'out' && !h.with ? [small('Put back', go(b, h, 'in', `“${h.name}” is back in the project.`))] : []
    const calm = !asks && ['run', 'in', 'out'].includes(h.state) // nothing to decide, so its button waits until you point at it
    return el('li', { class: `crew is-${asks ? 'ask' : h.state}${calm ? ' quiet' : ''}`, style: { '--agent': color } }, el('button', { type: 'button', class: 'crew-o', disabled: !look, title: look ? `See what “${h.name}” is doing` : '', onclick: look }, el('span', { class: 'crew-p' + (f ? ' has' : '') }, f && el('img', { src: `/shots/${f.shot || f.id}.png`, alt: '' }), face(h.who || { name: h.name }, f ? 24 : 38, busy(h) ? 'busy' : '', color)), el('span', { class: 'tx' }, el('b', { title: h.who ? `${h.name}, by ${h.who.name}` : h.name }, h.name), el('small', { title: line }, line), ai(h) && el('small', { class: 'crew-ai', title: `Runs on ${ai(h)}` }, icon('model'), ai(h)))),
      way && el('div', { class: 'way-b', 'aria-hidden': 'true' }, way.map(x => el('i', { class: x.state === 'done' ? 'done' : x.state === 'now' ? 'now' : '' }))), el('div', { class: 'crew-a' }, acts.filter(Boolean)))
  }
  /** Changes a tile where it stands, so a click never misses because something was redrawn. */
  function same(b, h) {
    const n = tile(b, h), was = kept.get(h.id); if (!was) { kept.set(h.id, n); return n } const s = n.outerHTML; if (was.was === s) return was; was.was = s; was.className = n.className
    const [o, q] = [was.firstChild, n.firstChild]; o.disabled = q.disabled; o.title = q.title; o.onclick = q.onclick; const a = o.querySelector('img'), c = q.querySelector('img'); if (a && c) { if (a.getAttribute('src') !== c.getAttribute('src')) a.src = c.src } else if (!!a !== !!c) o.querySelector('.crew-p').replaceWith(q.querySelector('.crew-p')); const [e, w] = [o, q].map(x => x.querySelector('.af')); if (w && e.className.baseVal !== w.className.baseVal) e.setAttribute('class', w.className.baseVal); o.querySelector('.tx').replaceWith(q.querySelector('.tx'))
    const acts = was.querySelector('.crew-a'), next = n.querySelector('.crew-a'), way = was.querySelector('.way-b'), fresh = n.querySelector('.way-b'); way?.remove(); if (fresh) acts.before(fresh); if (acts.textContent !== next.textContent) acts.replaceWith(next); return was
  }
  function draw() {
    const b = cur(), main = b?.helps && boards.get(b.helps), l = b && !b.helps ? now(b) : [], on = !!main || l.length > 0
    if (box.hidden === on) { box.hidden = !on; sig = ''; wide = false; requestAnimationFrame(moved) } if (!on) return
    const s = JSON.stringify(main ? [b.id, main.title, main.team?.find(h => h.board === b.id)?.state, names.of(b.model)] : [b.id, wide, onCanvas(), me().role, l.map(h => { const c = boards.get(h.board), t = c?.turns.at(-1); return [h.id, ai(h), h.state, h.why, h.with, waitsFor(h), c?.live?.line, c?.asks.length, c && cover(c)?.shot, t?.plan] })]); if (s === sig) return; sig = s
    if (main) { const h = main.team?.find(h => h.board === b.id); return box.replaceChildren(el('div', { class: 'crew-m' }, el('button', { type: 'button', class: 'btn slim', onclick: () => select(main.id) }, icon('back'), 'All agents'), el('span', {}, 'One part of ', el('b', {}, main.title), h && ai(h) ? `, made with ${ai(h)}` : '', h && h.state !== 'run' ? `. ${words(h)}.` : ''))) }
    const going = l.filter(busy).length, wait = l.filter(h => ['clash', 'failed', 'stopped'].includes(h.state)).length, asks = l.some(h => h.state === 'run' && boards.get(h.board)?.asks.length), must = wait || asks || (going && !onCanvas()), open = must || wide, /* its tile on the canvas says the same, so the row stays small unless something waits for you */ n = l.length, ids = new Set(l.map(h => h.id)); for (const i of kept.keys()) if (!ids.has(i)) kept.delete(i)
    const head = el('div', { class: 'crew-h' }, !open && el('span', { class: 'crew-f' }, l.slice(0, 4).map(h => face(h.who || { name: h.name }, 24, '', colorsOf(b).get(h.id)))), el('b', {}, going ? `${going} ${going === 1 ? 'more agent works' : 'agents work'} on this` : wait ? `${wait} ${wait === 1 ? 'part needs' : 'parts need'} you` : `Made by ${n} ${n === 1 ? 'more agent' : 'agents'}`), !open && together(l) && el('span', { class: 'crew-w', title: [...new Set(l.map(ai))].join(', ') }, together(l)), el('span', { class: 'grow' }), going > 1 && me().role === 'own' && small('Stop all', async () => { await Promise.allSettled(l.filter(busy).map(h => act('POST', `/boards/${b.id}/team/${h.id}`, { what: 'stop' }))) }), !must && small(wide ? 'Hide' : 'Show', () => { wide = !wide; draw(); moved() })), ul = box.querySelector('ul'), first = box.querySelector('.crew-h'); if (!open) box.replaceChildren(head); else if (!ul) box.replaceChildren(head, el('ul', {}, l.map(h => same(b, h)))); else { if (first.textContent !== head.textContent) first.replaceWith(head); l.forEach((h, i) => { const t = same(b, h); if (ul.children[i] !== t) ul.insertBefore(t, ul.children[i] || null) }); while (ul.children.length > l.length) ul.lastChild.remove() } if (!!ul !== !!open) requestAnimationFrame(moved)
  }
  return { draw, busy: b => (b.team || []).some(busy) }
}
