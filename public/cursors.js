// Every agent that works on this canvas: a live tile for each helper, and a cursor with its name for each of them.
import { el, icon } from './kit.js'
import { lookOf, parts, tones } from './face.js'
import { HEAD } from './layout.js'
import { logo } from './logos.js'
import { known } from './apps.js'
const ns = 'http://www.w3.org/2000/svg', clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const toneOf = who => tones[parts(lookOf(who)).tone]
const DROP = 'M1 1C12 1.500 25 6 25 15.500A9.700 9.700 0 0 1 15.500 25C6 25 1.500 12 1 1Z', SHINE = 'M4.500 4.300C12 5.500 21.500 8.500 21.800 14.500C17 9.500 10 8 4.500 4.300Z', calm = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)') || { matches: false }
/** One agent's pointer: a drop of its own paint with its name beside it. People keep an arrow, so you always see who is who.
 *  Sideways and up-and-down ease differently, so it swings over in a curve like a hand does. `unit` is px on the canvas and % in a browser window. */
export function pointer(unit = 'px') {
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 27 27'); svg.setAttribute('width', '27'); svg.setAttribute('height', '27'); for (const [d, c] of [[DROP, 'drop'], [SHINE, 'shine']]) { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); p.setAttribute('class', c); svg.append(p) }
  const name = el('b'), tip = el('div', { class: 'ptr-t' }, svg, el('span', { class: 'ptr-n' }, name, el('i'), el('i'), el('i'))), up = el('div', { class: 'ptr-y' }, tip), node = el('div', { class: 'ptr', 'aria-hidden': 'true' }, up); let x, y, still
  return {
    node, get at() { return [x, y] },
    name(t) { if (name.textContent !== t) name.textContent = t },
    to(a, b) {
      if (a === x && b === y) return; const dx = x === undefined ? 0 : a - x; x = a; y = b; node.style.transform = `translateX(${x}${unit})`; up.style.transform = `translateY(${y}${unit})`
      if (dx && !calm.matches) svg.animate([{ rotate: '0deg' }, { rotate: clamp(dx / (unit === '%' ? 3 : 24), -16, 16) + 'deg', offset: .3 }, { rotate: '0deg' }], { duration: 520, easing: 'ease-out' })
    },
    /** move, click, type or scroll, as it really happens. */
    act(what) { clearTimeout(still); node.classList.toggle('typing', what === 'type'); if (what === 'type') still = setTimeout(() => node.classList.remove('typing'), 6000); if (what === 'click' && !calm.matches) svg.animate([{ scale: 1 }, { scale: .74, offset: .35 }, { scale: 1 }], { duration: 300, easing: 'ease-out' }) },
  }
}
/** Where a spot in an agent's browser is on the picture of it. A phone stands in the middle of a 1280 by 800 window. */
export const onPic = (x, y, phone) => phone ? [clamp((x - 455) / 370, 0, 1), clamp(y / 800, 0, 1)] : [clamp(x / 1280, 0, 1), clamp(y / 800, 0, 1)]

/** One helper's tile: its name, what it does this second and its newest picture. It changes where it stands, so nothing flickers. */
export function partNode(old, p, open) {
  const n = old || el('button', { type: 'button', class: 'part' }, el('span', { class: 'part-c' }, el('b'), el('small', { class: 'crew-ai' }, icon('model'), el('span')), el('small', { class: 'part-l' })), el('span', { class: 'part-p' }))
  if (!old) n.addEventListener('pointerdown', e => { if (e.button === 0 && !n.disabled) e.stopPropagation() })
  const [b, ai, line] = n.firstChild.children, pic = n.lastChild, src = p.shot && `/shots/${p.shot}.png`, img = pic.querySelector('img')
  n.style.setProperty('--agent', p.color); n.style.width = p.w + 'px'; n.style.height = p.h + 'px'
  n.dataset.flow = p.id; pic.dataset.flowPic = ''; b.textContent = p.name; line.textContent = p.line; line.title = p.line; ai.hidden = !p.ai; ai.title = p.ai ? `Runs on ${p.ai}` : ''; ai.lastChild.textContent = p.ai || ''
  if (n.old !== undefined && n.old !== p.shot) n.old = undefined // it made something newer than the page it had open
  if (!src) { if (!img || !p.web) { n.want = n.old = undefined; stepsNode(n, pic, p.steps) } } else if (n.old === undefined) paint(n, src)
  n.disabled = !open; n.onclick = open; n.title = open ? `See what “${p.name}” is doing` : ''; return n
}

/** Before there is a picture: the tool it uses this second, what it asked and what came back, with everything it used so far underneath. */
function stepsNode(n, box, steps) {
  const s = JSON.stringify(steps); if (n.did === s) return; n.did = s
  if (!steps.length) return box.replaceChildren(el('span', { class: 'part-b' }, el('i'), el('i'), el('i')))
  const x = steps.at(-1), used = new Map(), face = x => x.app ? logo(known(x.app) || { name: x.app }) : el('span', { class: 'logo web', 'aria-hidden': 'true' }, icon(x.icon)), fresh = n.hot !== x.id; n.hot = x.id
  for (const y of steps) { const k = y.app || y.sort, u = used.get(k); u ? u.n++ : used.set(k, { y, k, n: 1 }) }
  box.replaceChildren(el('span', { class: 'part-s' },
    el('span', { class: `hot ${x.state}${fresh ? ' new' : ''}` }, el('span', { class: 'hot-h' }, face(x), el('span', { class: 'tx' }, el('b', {}, x.app || x.sort), el('small', {}, x.title)), x.state === 'busy' ? el('span', { class: 'spin' }) : x.state === 'ok' && icon('check')),
      x.ask && el('span', { class: 'hot-q' + (x.code ? ' mono' : '') }, x.ask), x.got.length ? el('span', { class: 'hot-a' + (x.code ? ' mono' : '') }, x.got.slice(0, 4).map(l => el('span', {}, l))) : x.state === 'busy' && el('span', { class: 'hot-w' }, el('i'), el('i'))),
    el('span', { class: 'was' }, steps.slice(0, -1).filter(y => y.ask).slice(-3).reverse().map(y => el('span', {}, face(y), el('span', { class: y.code ? 'mono' : '' }, y.ask), y.state === 'ok' && icon('check')))),
    el('span', { class: 'used' }, [...used.values()].slice(-4).map(u => el('span', {}, face(u.y), u.k, u.n > 1 && el('small', {}, u.n))))))
}

/** Puts a picture in a tile once it is ready, so there is never an empty moment. */
function paint(n, src) {
  if (n.want === src) return; n.want = src; n.did = undefined; const img = new Image(), box = n.lastChild; img.alt = ''; img.draggable = false; img.src = src
  img.decode().then(() => { if (n.want !== src) return; box.classList.toggle('whole', img.naturalHeight > img.naturalWidth); // a phone page in a wide tile is shown whole, as it stands in the browser
    const old = [...box.children].find(x => !x.classList.contains('ripple')); old ? old.replaceWith(img) : box.prepend(img) }, () => {})
}
/** The page a helper has open right now, a picture or two a second. It stays until the helper made something newer. */
const see = (n, shot, data) => { n.old = shot; paint(n, 'data:image/jpeg;base64,' + data) }

/** The cursors. They only ever go where an agent really is: on the spot it points at in its browser, else at the corner of what it works on. */
export function makeCursors(world) {
  const all = new Map(), spots = new Map(), pages = new Map() // where each helper's browser pointed last, and what was on it
  const go = c => { const s = c.web && spots.get(c.from), [u, v] = s ? onPic(...s, c.phone) : []; c.ptr.to(...s ? [c.pic.x + u * c.pic.w, c.pic.y + v * c.pic.h] : c.rest) }
  return {
    /** list: { key, name, part, color, rest: [x, y] } and for a helper also { from, web, phone, pic: { x, y, w, h }, tile } */
    show(list) {
      const names = list.map(c => c.name), keep = new Set(list.map(c => c.key))
      for (const c of list) {
        let o = all.get(c.key); if (!o) { all.set(c.key, o = { ptr: pointer() }); o.node = o.ptr.node; o.node.classList.add('agent-cur') }
        if (c.web && !o.web && pages.has(c.from)) see(c.tile, c.shot, pages.get(c.from)); if (o.web && !c.web) { spots.delete(c.from); pages.delete(c.from); o.ptr.act('') } // it closed the page, so an old spot means nothing any more
        Object.assign(o, c); o.node.style.setProperty('--agent', c.color); o.ptr.name(c.part && names.filter(n => n === c.name).length > 1 ? `${c.name} · ${c.part}` : c.name); go(o); if (!o.node.parentNode) world.append(o.node)
      }
      for (const [k, o] of all) if (!keep.has(k)) { o.node.remove(); all.delete(k) }
    },
    /** A helper moved, clicked or opened another page in its own browser. */
    peer(e) {
      if (e.do === 'see') { pages.set(e.from, e.data); for (const c of all.values()) if (c.from === e.from && c.web) see(c.tile, c.shot, e.data); return } if (e.do === 'open') spots.delete(e.from); else if (Number.isFinite(e.x) && Number.isFinite(e.y)) spots.set(e.from, [e.x, e.y]); else return
      for (const c of all.values()) if (c.from === e.from) {
        go(c); if (!c.web) continue; c.ptr.act(e.do); if (e.do !== 'click') continue
        const [u, v] = onPic(e.x, e.y, c.phone), r = el('span', { class: 'ripple', style: { left: u * 100 + '%', top: v * 100 + '%' } }); c.tile.lastChild.append(r); setTimeout(() => r.remove(), 700)
      }
    },
    clear() { for (const o of all.values()) o.node.remove(); all.clear(); spots.clear(); pages.clear() },
  }
}

/** Who waits for whom: a line from the agent that is stuck to the one that owns the decision, and the question itself, which leads there.
 *  The line leaves from the side that faces the other one. Two in the same column are joined by a bow on the left, where nothing else is. */
export function route(a, b) {
  const mid = s => s.y + s.h / 2, over = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0
  if (over) { const x = Math.min(a.x, b.x), y1 = mid(a), y2 = mid(b), out = x - 26 - Math.min(40, Math.abs(y2 - y1) / 12); return { d: `M${a.x} ${y1}C${out} ${y1} ${out} ${y2} ${b.x} ${y2}`, end: [b.x, y2] } }
  const right = b.x > a.x, x1 = right ? a.x + a.w : a.x, x2 = right ? b.x : b.x + b.w, y1 = mid(a), y2 = mid(b), bend = Math.max(30, Math.abs(x2 - x1) / 2) * (right ? 1 : -1); return { d: `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`, end: [x2, y2] }
}
export function makeWaits(world) {
  const all = new Map(), svgEl = (n, a) => { const e = document.createElementNS(ns, n); for (const k in a) e.setAttribute(k, a[k]); return e }
  const svg = svgEl('svg', { class: 'stuck-lines', 'aria-hidden': 'true', width: 1, height: 1 }); let sig = ''
  return {
    /** list: { key, from, to, a, b, color, name, text, open }: `a` and `b` are where the two windows stand, `color` is that of the one who owns the answer. */
    show(list) {
      const s = JSON.stringify(list.map(({ open, ...l }) => [l, !!open])); if (s === sig && (!list.length || svg.parentNode)) return; sig = s
      if (list.length && !svg.parentNode) world.append(svg); if (!list.length) svg.remove(); const keep = new Set(list.map(l => l.key)), nth = new Map()
      for (const l of list) {
        let o = all.get(l.key); if (!o) {
          const g = svgEl('g'), paths = ['halo', 'line'].map(c => svgEl('path', { class: c, pathLength: 1 })), flow = svgEl('path', { class: 'flow' }), dot = svgEl('circle', { r: 7 }); g.append(...paths, flow, dot); svg.append(g)
          const says = el('b'), asks = el('span'), node = el('button', { type: 'button', class: 'stuck-on' }, el('i'), says, asks); node.addEventListener('pointerdown', e => e.stopPropagation()); all.set(l.key, o = { g, paths: [...paths, flow], dot, node, says, asks })
        }
        const r = route(l.a, l.b), up = nth.get(l.from) || 0; nth.set(l.from, up + 1); o.g.style.setProperty('--agent', l.color); o.node.style.setProperty('--agent', l.color); for (const p of o.paths) p.setAttribute('d', r.d); o.dot.setAttribute('cx', r.end[0]); o.dot.setAttribute('cy', r.end[1])
        o.says.textContent = 'Asked ' + l.name; o.asks.textContent = l.text; o.node.title = `${l.text}\nShow ${l.name}`; o.node.setAttribute('aria-label', `Waiting for ${l.name}: ${l.text}. Show ${l.name}`); o.node.disabled = !l.open; o.node.onclick = l.open || null
        Object.assign(o.node.style, { width: l.a.w - 24 + 'px', transform: `translate(${l.a.x + 12}px,${l.a.y + l.a.h - 12 - 70 - up * 78}px)` }); if (!o.node.parentNode) world.append(o.node)
      }
      for (const [k, o] of all) if (!keep.has(k)) { o.g.remove(); o.node.remove(); all.delete(k) }
    },
    clear() { sig = ''; for (const o of all.values()) { o.g.remove(); o.node.remove() } all.clear(); svg.remove() },
  }
}
