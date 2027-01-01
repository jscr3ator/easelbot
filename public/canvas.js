// The canvas: camera, pictures laid out in time, and the red pencil.
import { livePage, liveWindow } from './live.js'
import { lookOf, parts, tones } from './face.js'
import { el, rich } from './kit.js'
import { appNode, askNode, boardNode, columnNode, hostOf, ideasNode, itemNode, talkNode, madeNode, makeBrowser, press, draftNode, musing } from './cards.js'
import { fileName, madeFiles, story } from './plain.js'
import { panelNode } from './panels.js'
import { HEAD, SIDE, place, plan, runs, isTest, mainOf } from './layout.js'
import { makeCursors, makeWaits, partNode, toneOf } from './cursors.js'
const ns = 'http://www.w3.org/2000/svg', calm = matchMedia('(prefers-reduced-motion:reduce)')
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const label = { queued: 'Waiting for the next step', seen: 'Working on it', done: 'Changed', answered: 'Answered, no visible change', stopped: 'Stopped before finishing', failed: 'Did not finish' }

export function makeCanvas({ stage, world, onOpen, onNote, onMove, onDev, onZoom, onLook, onUndo, onItem, onPlace, onFile, onRun, onFollow = () => {}, onFix, onUse, onHand = () => {}, onPoint, onView, onInk = () => {}, onFree = () => {}, onTalk, typing, clear = () => ({ top: 104, bottom: 250, side: 64 }), load, helpers = () => [], onPart = () => {}, canPart = () => false }) {
  const web = makeBrowser(), cursors = makeCursors(world), waits = makeWaits(world); let aimAt = ''
  let folds = {}, mode = 'draw', cam = { x: 0, y: 0, k: 1 }, board = null, lay = null, follow = true, known = new Set(), anim, draft = null, sig = '', led = false, inks = new Map()
  /** A spot said in a way that also fits a canvas folded differently: which thing it is on, and where on it. */
  const spotOf = (x, y) => { const out = [x, y]; if (lay) for (const [k, s] of lay.spots) if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return [...out, k, x - s.x, y - s.y]; return out }, spotTo = ([x, y, k, dx, dy]) => { const s = k && lay?.spots.get(k); return s ? [s.x + dx, s.y + dy] : [x, y] }
  const apply = () => {
    world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.k})`; world.style.setProperty('--z', 1 / cam.k)
    const g = 24 * cam.k * (cam.k < .35 ? 4 : cam.k < .7 ? 2 : 1); stage.style.backgroundSize = `${g}px ${g}px`; stage.style.backgroundPosition = `${cam.x}px ${cam.y}px`; onZoom(cam.k); if (onView && board && !led) onView(); led = false
  }
  // The camera eases like something with weight: a new target bends its path, it never jumps or starts over.
  let speed = [0, 0, 0], last = 0; const room = () => { const c = clear(), h = Math.max(120, stage.clientHeight - c.top - c.bottom); return { w: Math.max(160, stage.clientWidth - 2 * c.side), h, x: stage.clientWidth / 2, y: c.top + h / 2 } }
  const still = () => { cancelAnimationFrame(anim); anim = 0; speed = [0, 0, 0] }
  const fly = to => {
    if (calm.matches || document.hidden) { still(); cam = to; return apply() }
    const c = room(), end = [(c.x - to.x) / to.k, (c.y - to.y) / to.k, Math.log(to.k)]; cancelAnimationFrame(anim); if (!anim) last = 0
    const go = t => {
      const dt = Math.min(.05, last ? (t - last) / 1000 : .016), w = 2 / .3; last = t; const at = [(c.x - cam.x) / cam.k, (c.y - cam.y) / cam.k, Math.log(cam.k)], q = w * dt, e = 1 / (1 + q + .48 * q * q + .235 * q ** 3)
      const now = at.map((v, i) => { const d = v - end[i], m = (speed[i] + w * d) * dt; speed[i] = (speed[i] - w * m) * e; return end[i] + (d + m) * e }), k = Math.exp(now[2])
      if (Math.hypot(now[0] - end[0], now[1] - end[1]) * k < .4 && Math.abs(now[2] - end[2]) < .001) { still(); cam = to; return apply() }
      cam = { k, x: c.x - now[0] * k, y: c.y - now[1] * k }; apply(); anim = requestAnimationFrame(go)
    }; anim = requestAnimationFrame(go)
  }
  /** Fits a rectangle in the free space, with its middle exactly above the middle of the message box. */
  const show = (r, max = 1.1) => { const c = room(), k = clamp(Math.min(c.w / r.w, c.h / r.h), .08, max); return { k, x: c.x - (r.x + r.w / 2) * k, y: c.y - (r.y + r.h / 2) * k } }
  /** Keeps the newest thing in the middle, whatever just grew, opened or moved. */
  const aim = jump => { if (!lay || !follow || draft) return; const to = show(latest() || bounds()), key = [to.x, to.y, to.k].map(v => v.toFixed(2)).join(); if (key === aimAt && !jump) return; aimAt = key; if (jump) { still(); cam = to; apply() } else fly(to) }
  let stood = null // the website Talk has open, left of everything else
  const bounds = () => {
    let a = 1 / 0, b = 1 / 0, c = -1 / 0, d = -1 / 0; const all = [...lay.spots.values(), ...(stood?.node.isConnected ? [stood] : [])]; if (!all.length) return { x: 0, y: 0, w: 960, h: 640 }; for (const s of all) { a = Math.min(a, s.x); b = Math.min(b, s.y); c = Math.max(c, s.x + s.w); d = Math.max(d, s.y + s.h) }
    return { x: a, y: b, w: c - a, h: d - b }
  }
  const around = l => { l = l.filter(Boolean); if (!l.length) return null; const x = Math.min(...l.map(s => s.x)), y = Math.min(...l.map(s => s.y)); return { x, y, w: Math.max(...l.map(s => s.x + s.w)) - x, h: Math.max(...l.map(s => s.y + s.h)) - y } }
  /** The things it is busy with this second. */
  const hot = r => {
    if (!r?.busy) return []; if (r.web) return ['now']; const apps = r.apps.filter(c => c.state === 'busy' || (board.live?.at === 'card' && (c.id === board.live.card || c.cards?.includes(board.live.card)))); if (apps.length && !r.carried) return apps.map(c => c.key)
    const d = r.boards.findLast(d => d.busy) || (board.live?.at === 'card' && r.boards.findLast(d => d.cards.includes(board.live.card))); if (d) return [d.key]
    if (r.slot) return ['slot']; const f = r.frames.at(-1), m = r.made.findLast(m => m.now) || r.made.at(-1); if (f) return [f.id]; if (m) return [m.key]; if (r.panels.length) return ['item:' + r.panels.at(-1).id]; if (r.apps.length) return [r.apps.at(-1).key]; if (r.parts.length) return r.parts.map(p => p.key); return ['col:' + r.t.id]
  }
  /** What deserves the middle of the screen right now. */
  const latest = () => {
    const r = lay.rows.findLast(r => !r.t.undone) || lay.rows.at(-1); if (!r) return null; const at = k => lay.spots.get(k), pad = (s, h = s.h) => ({ x: s.x - 16, y: s.y - 44, w: s.w + 32, h: h + 64 }), wide = (a, b) => room().w / (b.x + b.w - a.x + 32) > .56
    if (!r.open) return pad(at('head:' + r.t.id)); const f = at(r.frames.at(-1)?.id), look = f && { ...f, h: Math.min(f.h, f.w * (f.w < 300 ? 2.75 : .8)) }, col = at('col:' + r.t.id), head = at('head:' + r.t.id), lead = col || head, side = { ...lead, w: Math.min(lead.w, r.talk ? 640 : SIDE), h: Math.min(col?.h || 60, 640) }
    const both = (a, b) => ({ x: a.x - 16, y: Math.min(a.y, b.y) - 100, w: b.x + b.w - a.x + 32, h: Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y) + 130 })
    const crew = around(r.parts.map(p => at(p.key))) // everyone who works on this, as long as it stays big enough to see
    if (crew) { const keys = r.busy ? hot(r).filter(k => !/^(part|col):/.test(k)) : [], mine = r.busy ? (keys.length === 1 && r.frames.some(f => f.id === keys[0]) ? look : around(keys.map(at))) : look, whole = pad(around([mine, crew])); whole.w += 104; whole.h += 24; /* room for the name beside the last cursor */ if (!mine || show(whole).k >= .4) return whole }
    if (r.busy) {
      const keys = hot(r), main = around(keys.map(at)), view = look && !r.frames.some(f => keys.includes(f.id)) && look; if (!main || keys[0].startsWith('col:')) return both(side, side)
      // Exactly the thing itself in the middle, never a pair that pushes it to one side.
      return pad(keys.length === 1 && r.frames.some(f => f.id === keys[0]) ? look : main)
    }
    const cards = [...r.made.map(m => at(m.key)), ...r.apps.map(c => at(c.key)), ...r.panels.map(x => at('item:' + x.id))].filter(Boolean), made = cards.length && cards.reduce((a, s) => ({ x: Math.min(a.x, s.x), y: Math.min(a.y, s.y), r: Math.max(a.r, s.x + s.w), b: Math.max(a.b, s.y + s.h) }), { x: 1 / 0, y: 1 / 0, r: 0, b: 0 }), all4 = made && { x: made.x, y: made.y, w: made.r - made.x, h: made.b - made.y }
    const every = look && r.apps.length && !r.carried && around([look, all4]), thing = (every && show(pad(every)).k > .5 ? every : look) || all4 || at('slot') || at(r.boards.at(-1)?.key) || at(r.pages[0]?.id); if (!thing) return both(side, side)
    const all = r.boards.filter(d => d.open).map(d => at(d.key)), far = all.length && look && all.reduce((a, s) => ({ x: a.x, y: Math.min(a.y, s.y), w: Math.max(a.w, s.x + s.w - a.x), h: 0 }), { ...all[0] })
    if (far && col && room().w / (far.x + far.w - side.x) > .5) return { x: side.x - 16, y: head.y - 10, w: far.x + far.w - side.x + 32, h: Math.max(look.y + look.h, ...all.map(s => s.y + s.h)) - head.y + 30 } // the answer, the result and what it studied, all in one view
    // First choice: the answer and everything it found or made in one view. Then the results alone. Never half of a picture.
    const studied = around([at('sites:' + r.t.id), ...r.pages.map(c => at(c.id)), ...r.boards.map(d => at(d.key))]), whole = around([look, all4, studied]); if (studied || (r.apps.length && !r.carried)) for (const v of [col && both(side, whole), col && (look || all4) && both(side, look || all4), pad(whole), pad(look || all4 || studied)].filter(Boolean)) if (show(v).k >= .5) return v
    if (thing === every && !wide(side, every) && wide(side, look)) return both(side, look)
    return wide(side, thing) ? both(side, thing) : col && stage.clientWidth < 760 && !look ? both(side, side) : pad(thing)
  }
  const zoomAt = (k, px, py) => { still(); k = clamp(k, .08, 3); cam = { k, x: px - (px - cam.x) * k / cam.k, y: py - (py - cam.y) * k / cam.k }; apply() }
  const point = (e, pic, s, f) => { const r = pic.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1) * f.w, clamp((e.clientY - r.top) / r.height, 0, 1) * f.h] }
  const smooth = p => p.length < 3 ? `M${p[0]}L${p.at(-1)}` : `M${p[0]}` + p.slice(1, -1).map((q, i) => `Q${q} ${(q[0] + p[i + 2][0]) / 2},${(q[1] + p[i + 2][1]) / 2}`).join('') + `L${p.at(-1)}`
  const boxOf = p => { const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } }
  const ink = (path, cls) => { const e = document.createElementNS(ns, 'path'); e.setAttribute('d', smooth(path)); e.setAttribute('vector-effect', 'non-scaling-stroke'); e.setAttribute('class', cls); return e }

  let stroke = null // the line someone is drawing this second
  function clearDraft() { draft?.remove(); draft = null; stroke = null }
  function drawOn(e, pic, svg, s, f, node) {
    still(); clearDraft(); const pts = [point(e, pic, s, f)], line = ink([pts[0], pts[0]], ''); svg.append(line); draft = line; stroke = { frame: f.id, shot: node.dataset.shot || f.shot || f.id, pts }
    const move = m => { if (m.pointerId !== e.pointerId) return; const q = point(m, pic, s, f), l = pts.at(-1); if (Math.hypot(q[0] - l[0], q[1] - l[1]) > f.w / 200) { pts.push(q); line.setAttribute('d', smooth(pts)); onInk({ f: f.id, p: pts.filter((_, i) => i % Math.ceil(pts.length / 150) === 0) }) } }
    const end = m => {
      if (m.pointerId !== e.pointerId) return; removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); setTimeout(() => onInk(null), 1500); stroke = null; if (draft !== line) return // it was used while the pencil was still down
      if (m.type === 'pointercancel' || touches.size > 1) return clearDraft()
      let path = pts, box = boxOf(pts)
      if (Math.max(box.w, box.h) < f.w / 90) { // a tap: draw a small ring around the point
        const [cx, cy] = pts[0], r = f.w / 40; path = Array.from({ length: 19 }, (_, i) => [cx + r * Math.cos(i / 2.9 - 1), cy + r * Math.sin(i / 2.900 - 1)]); line.setAttribute('d', smooth(path)); box = { x: cx - 3, y: cy - 3, w: 6, h: 6 }
      }
      const step = Math.ceil(path.length / 300), thin = path.filter((_, i) => i % step === 0 || i === path.length - 1).map(q => q.map(v => Math.round(v * 10) / 10))
      const ring = boxOf(path), r = pic.getBoundingClientRect(), z = r.width / f.w
      onNote({ frame: f.id, shot: node.dataset.shot || f.shot || f.id, path: thin, box }, { x: r.left + ring.x * z, y: r.top + (ring.y + ring.h) * z + 10, top: r.top + ring.y * z }, clearDraft)
    }
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end)
  }
  const move2 = (n, s) => { const to = `${s.x}px ${s.y}px`; if (n.style.translate) { n.style.translate = to; return } n.style.transition = 'none'; n.style.translate = to; n.offsetWidth; n.style.transition = '' } // something new appears in its place, it never slides in over other things
  function dragFrame(e, node, s, f, done) {
    e.stopPropagation(); s = lay.spots.get(s.key); const top = lay.rows.find(r => r.frames.includes(f) || r.items.includes(f) || r.frames.some(x => x.id === f.id) || r.items.some(x => x.id === f.id))?.top || 0, x0 = e.clientX, y0 = e.clientY, ox = s.x, oy = s.y; let moved = false
    const move = m => { if (!moved && Math.hypot(m.clientX - x0, m.clientY - y0) < 4) return; if (!moved) node.classList.add('held'); moved = true; s.x = ox + (m.clientX - x0) / cam.k; s.y = oy + (m.clientY - y0) / cam.k; move2(node, s) }
    const end = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); node.classList.remove('held'); if (moved) { done({ x: Math.round(s.x), y: Math.round(s.y - top) }) } }
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end)
  }

  // Using a page right on the canvas: the newest picture is swapped for the real thing.
  let using = null; const current = () => board?.frames.findLast(f => !board.turns.find(t => t.id === f.turn)?.undone), usable = f => !!onUse && f.kind !== 'page' && !f.win && !board.app && f === current(), used = f => using?.board === board.id && usable(f)
  const redo = () => { sig = ''; render(board) }, screenH = f => f.view === 'phone' ? 844 : 800
  async function use(on = true) {
    const f = current(), id = board?.id; if (!f) return; if (!on) { using = null; return redo() }
    const url = await onUse(); if (!url || board?.id !== id) return; using = { board: id, url: url.ext ? null : url, n: Date.now() }; follow = false; redo(); const s = lay.spots.get(current()?.id); if (s) fly(show({ x: s.x - 14, y: s.y - 44, w: s.w + 28, h: screenH(f) * s.w / f.w + 60 }, 1.6))
  }
  /** A small tool on the canvas: go there and wake it up. */
  function useTool(iid) { focus('item:' + iid); const s = lay.spots.get('item:' + iid); if (s) fly(show({ x: s.x - 14, y: s.y - 14, w: s.w + 28, h: s.h + 28 })); world.querySelector(`[data-item="${iid}"] .lid`)?.click() }
  /** An extension runs in its own browser; here you see it live, and your clicks and keys go there. */
  function useLive(f, s) {
    const w = liveWindow({ width: s.w, poster: f.shot || f.id, send: m => onHand({ board: board.id, ...m }) }); using.see = w.see; return w.node
  }
  function usePage(f, s) {
    if (f.ext) return useLive(f, s)
    const k = s.w / f.w, h = screenH(f), page = livePage(using.url), lid = el('button', { type: 'button', class: 'lid', 'aria-label': 'Go on using it' }, el('span', {}, 'Click to use'))
    Object.assign(page.style, { width: f.w + 'px', height: h + 'px', scale: String(k) }); const box = el('div', { class: 'pic use on', style: { height: h * k + 'px' } }, page, lid), wake = () => { box.classList.add('on'); page.focus(); addEventListener('pointerdown', rest, true) }, rest = e => { if (box.isConnected && box.contains(e.target)) return; box.classList.remove('on'); removeEventListener('pointerdown', rest, true) }
    lid.addEventListener('pointerdown', e => e.stopPropagation()); lid.onclick = wake; addEventListener('pointerdown', rest, true); return box // a click next to it gives the mouse back to the canvas, and what you typed stays
  }
  function frameNode(f, i, fresh, s) {
    const ref = f.kind === 'page', cur = f.shot || f.id, own = f.past?.at(-1), old = ref ? null : own || board.frames.slice(0, i).findLast(p => p.view === f.view && p.w === f.w), prev = old && { id: old.shot || old.id, h: old.h }
    const notes = board.notes.filter(n => n.frame === f.id), from = ref ? null : board.notes.find(n => n.after === f.id) || board.notes.findLast(n => n.status === 'seen')
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'ink'); svg.setAttribute('viewBox', `0 0 ${f.w} ${f.h}`); svg.setAttribute('preserveAspectRatio', 'none')
    const img = el('img', { src: `/shots/${cur}.png`, alt: ref ? f.title : `The app after step ${i + 1}`, draggable: false }), was = prev && el('img', { class: 'was', src: `/shots/${prev.id}.png`, alt: '', draggable: false })
    if (was && prev.h !== f.h) was.style.height = `${prev.h / f.h * 100}%`
    const pic = el('div', { class: 'pic', style: { height: (s.full || s.h) + 'px' } }, img, was), node = el('article', { class: 'frame' + (ref ? ' ref' : f === board.frames.at(-1) ? ' new' : '') + (f.win ? ' win' : ''), style: { width: s.w + 'px' } })
    node.dataset.id = f.id; const live = used(f); if (live) node.classList.add('using')
    const hold = v => () => node.classList.toggle('cmp', v), names = [...new Set((f.files || []).filter(x => x !== 'addon.json').map(x => fileName(x).replace(/^the /, '')))].map((x, i) => i ? x : x[0].toUpperCase() + x.slice(1))
    const cap = el('div', { class: 'cap' }, el('span', { title: ref ? f.url : f.files.join('\n') }, ref ? f.note || f.title : f.name ? f.name : names.length && names.length < 3 ? names.join(', ') : 'How it looks now'),
      f.errors?.length ? el('button', { class: 'warn fix', title: 'This page has a problem:\n' + f.errors.join('\n'), ...press(e => { e.currentTarget.disabled = true; onFix?.(f) }) }, 'Fix page error') : null,
      live ? [el('button', { class: 'use-it', ...press(async () => { if (f.ext) await onUse(true); if (!using) return; using.n = Date.now(); redo() }) }, 'Start again'), el('button', { class: 'use-it', ...press(() => use(false)) }, 'Done')] : usable(f) && el('button', { class: 'use-it', title: 'Click, type and scroll in it, right here', ...press(() => use()) }, 'Use it here'),
      !live && prev && el('button', { onpointerdown: e => { e.stopPropagation(); hold(true)(); addEventListener('pointerup', hold(false), { once: true }); addEventListener('pointercancel', hold(false), { once: true }) }, onkeydown: e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true)() } }, onkeyup: hold(false), onblur: hold(false) }, 'Hold for before'))
    if (ref) cap.append(el('a', { href: /^https?:/.test(f.url) ? f.url : '#', target: '_blank', rel: 'noreferrer noopener', onpointerdown: e => e.stopPropagation() }, hostOf(f.url)))
    else cap.addEventListener('pointerdown', e => { if (e.button === 0 && mode !== 'hand' && !document.body.classList.contains('guest')) dragFrame(e, node, { key: f.id }, f, at => { Object.assign(f, at); onMove(f) }) })
    pic.addEventListener('pointerdown', e => { if (e.button !== 0 || space || mode !== 'draw' || (e.pointerType === 'touch' && touches.size > 0)) return; if (e.pointerType !== 'touch') e.stopPropagation(); drawOn(e, pic, svg, s, f, node) })
    if (live) { node.append(cap, usePage(f, s)); return node }
    const since = performance.now() - (shown.get(cur) ?? performance.now())
    if (prev && !calm.matches && (fresh || since < 1100) && shown.has(cur)) {
      img.style.animationDelay = `-${Math.round(since)}ms`
      const c = from ? [(from.box.x + from.box.w / 2) / f.w * 100, (from.box.y + from.box.h / 2) / f.h * 100] : [50, 0]
      pic.style.setProperty('--ox', c[0] + '%'); pic.style.setProperty('--oy', c[1] + '%'); node.classList.add('cmp'); img.classList.add('reveal')
      img.addEventListener('animationend', () => { img.classList.remove('reveal'); node.classList.remove('cmp') }, { once: true })
    }
    if (s.long) { svg.style.height = s.full + 'px'; /* as tall as the picture, also while only its first part shows, so the pencil stays under the cursor */ const w = el('div', { class: 'win' + (s.shut ? ' shut' : ''), style: { height: s.h + 'px' } }, pic, svg); node.append(cap, w, el('button', { class: 'btn slim longer', ...press(() => toggle('long:' + f.id, !s.shut)) }, s.shut ? 'Show the whole page' : 'Show less')) } else node.append(cap, pic, svg);
    if (f.past?.length > 1 && !notes.length) { // drag through how it was built
      const all = [...f.past, { shot: cur, h: f.h }], r = el('input', { type: 'range', class: 'scrub', min: 0, max: all.length - 1, value: all.length - 1, 'aria-label': 'Watch how this was built', title: 'Drag to see how it was built' })
      r.addEventListener('pointerdown', e => e.stopPropagation()); r.addEventListener('input', () => { const p = all[r.value]; img.classList.remove('reveal'); node.classList.remove('cmp'); img.src = `/shots/${p.shot}.png`; node.dataset.shot = p.shot; img.style.height = `${p.h / f.h * 100}%` }); node.append(r)
      r.addEventListener('pointerenter', () => all.forEach(p => { new Image().src = `/shots/${p.shot}.png` }), { once: true })
    }
    for (const n of notes) {
      const past = !['queued', 'seen'].includes(n.status), b = boxOf(n.path); svg.append(ink(n.path, past ? 'past' : n.status))
      node.append(el('button', { class: 'tag' + (past ? ' past' : ''), style: { left: clamp(b.x / f.w * 100, 0, 72) + '%', top: (b.y + b.h) * s.w / f.w + 9 + 'px' }, title: n.after ? 'Go to the result' : '', onpointerdown: e => e.stopPropagation(), onclick: () => n.after && focus(n.after) }, el('p', {}, n.text), el('small', {}, label[n.status])))
    }
    return node
  }
  /** Opens whatever is folded around it, then goes there. */
  function focus(fid) {
    if (!lay) return
    const has = r => r.frames.some(f => f.id === fid) || r.pages.some(c => c.id === fid) || r.boards.some(d => d.key === fid) || r.made.some(m => m.key === fid) || r.apps.some(c => c.key === fid) || r.items.some(x => 'item:' + x.id === fid) || 'head:' + r.t.id === fid || 'col:' + r.t.id === fid
    if (!lay.rows.some(has) && !lay.rows.past && lay.rows.all.some(has)) { folds.past = true; saveFolds(); follow = false; render(board) }
    const r = lay.rows.find(has); if (!r) return
    const d = r.boards.find(d => d.key === fid); if (!r.open || (d && !d.open)) { folds['turn:' + r.t.id] = true; if (d) folds[fid] = true; saveFolds(); follow = false; render(board) }
    const s = lay.spots.get(fid); if (!s) return; follow = false; fly(show({ x: s.x - 14, y: s.y - 40, w: s.w + 28, h: Math.min(s.h, s.w * .8) + 60 }))
    const n = world.querySelector(`[data-id="${fid}"]`); if (n?.querySelector('.was')) { setTimeout(() => n.classList.add('cmp'), 500); setTimeout(() => n.classList.remove('cmp'), 1400) }
  }

  const foldKey = () => 'fold:' + board.id, saveFolds = () => { try { localStorage[foldKey()] = JSON.stringify(folds) } catch {} }, open = (k, normal) => k in folds ? folds[k] : normal
  const toggle = (k, now) => { folds[k] = !now; if (k.startsWith('long:')) folds['long:*'] = !now; /* the next pictures are shown the same way */ pin = k.startsWith('board:') ? k : k.startsWith('turn:') ? 'head:' + k.slice(5) : k.startsWith('long:') ? k.slice(5) : 'col:' + k.split(':')[1]; saveFolds(); follow = false; render(board) }
  const put = (key, k, make) => { const old = nodes.get(key); if (old && old.k === k) return old.n; const n = make(old?.n); if (old && old.n !== n) old.n.remove(); if (!old) { n.classList.add('arrive'); n.addEventListener('animationend', e => e.target === n && n.classList.remove('arrive')) } nodes.set(key, { k, n }); if (old?.n !== n) { if (old) grew.unobserve(old.n); grew.observe(n) } if (n.parentNode !== world) world.append(n); n.classList.remove('leave'); return n }
  const looks = d => ({ toggle: () => toggle(d.key, d.open), look: i => onLook(d.pics, i, d.title), together: () => onLook([{ shot: d.together, name: 'All of them side by side' }, ...d.pics], 0, d.title) })

  function render(b) {
    const swap = b?.id !== board?.id; board = b
    if (!b) { nodes.clear(); world.replaceChildren(); lay = null; sig = ''; cursors.clear(); waits.clear(); return }
    if (swap) { using = null; web.reset(); aimAt = ''; nodes.clear(); world.replaceChildren(); cursors.clear(); waits.clear(); shown.clear(); told.clear(); known = new Set(b.frames.flatMap(f => [f.id, f.shot || f.id])); follow = true; still(); clearDraft(); try { folds = JSON.parse(localStorage[foldKey()] || '{}') } catch { folds = {} } }
    const hs = helpers(b) || [], s = JSON.stringify([b.id, b.live?.at, b.live?.card, b.turns, b.frames, b.notes, b.items, b.status, b.needsDev, b.shotError, b.error, folds, hs]); if (s === sig) return
    // Hold redraws while the pencil is down, so the mark is never wiped mid-stroke.
    if (draft && !swap) { queued = true; return }
    const was = !swap && !follow && lay?.spots, rows = plan(b, open, hs), use = new Map(), redrawn = b.frames.filter(f => !known.has(f.shot || f.id)); sig = s; world.classList.toggle('still', swap)
    const add = (key, k, make) => use.set(key, put(key, JSON.stringify(k), make))
    for (const r of rows) {
      const id = r.t.id; add('head:' + id, [r.open, r.t.text, r.t.undone, r.t.gone, r.pics, r.steps.length, r.t.took, r.open || r.cover], () => askNode(r, { toggle: () => toggle('turn:' + id, r.open), redo: () => onUndo(false) })); if (!r.open) continue
      if (r.col) add('col:' + id, [r.t.reply, r.t.gave, r.t.took, r.busy, r.last, r.talk, r.last && [b.error, b.shotError], r.steps.map(x => [x.key, x.say, x.sub, x.state]), ['story:', 'steps:', 'reply:'].map(x => folds[x + id])], () => columnNode(r, b, told, { open, toggle, step: onOpen, look: p => onLook([p], 0) }))
      if (r.slot === 'dev') add('slot', 'dev', () => el('div', { class: 'slot' }, 'This project needs its dev server running before it can be pictured.', el('button', { class: 'btn main', onpointerdown: e => e.stopPropagation(), onclick: e => { e.target.disabled = true; e.target.textContent = 'Starting…'; onDev(e.target) } }, 'Start it')))
      else if (r.slot) add('slot', [id], () => el('div', { class: 'slot busy' }, el('div', { id: 'ideas' }, ideasNode(b.live?.mull, r.t.text)), el('p', { class: 'soon' }, b.mode === 'plan' ? 'Its plan shows up here.' : 'What it makes shows up here as soon as there is something to see.'), el('div', { id: 'draft' }, b.live?.draft ? draftNode(b.live.draft) : '')))
      for (const f of r.frames) { const i = b.frames.indexOf(f), isNew = redrawn.includes(f), z = r.sizes.get(f.id); if (isNew) shown.set(f.shot || f.id, performance.now()); add(f.id, [{ ...f, x: 0, y: 0 }, i === b.frames.length - 1, b.notes.filter(n => n.frame === f.id), z.shut, usable(f), used(f) && using.n], () => frameNode(f, i, isNew, z)) }
      for (const c of r.apps) add(c.key, [c.state, c.open, c.w, c.view, c.seen, c.took, c.out, c.sites, c.asks], () => appNode(c, { toggle: () => toggle(c.key, c.open), look: i => onLook(c.seen, i, c.appName), more: () => onOpen(story([board.turns.flatMap(t => t.trail || []).find(x => x.id === c.id) || c], b.dir)[0]) }))
      if (r.web) { if (web.node.parentNode !== world) world.append(web.node); use.set('now', web.node) }
      for (const p of r.parts || []) { const may = canPart(p); add(p.key, [p, may], old => partNode(old, p, may ? e => onPart(p.board, e.currentTarget) : null)) }
      for (const m of r.made) { const prog = m.print !== undefined && mainOf(b.turns.filter(t => !t.undone).flatMap(t => madeFiles(t.files, true))), start = !m.checks && (m.path ? runs(m.path) && !isTest(m.path) && m.path : prog); add(m.key, [m.at, m.name, m.print, m.now, r.lone, start], () => madeNode({ ...m, lone: r.lone, start: () => onRun(m.path), game: /\b(game|play|adventure|quiz|puzzle)\b/i.test(b.title + ' ' + b.turns[0]?.text) }, { load, run: !r.busy && start && (() => onRun(start)), open: () => m.path ? onFile(m.path) : onOpen(story([m.card], b.dir)[0]) })) }
      for (const d of r.boards) add(d.key, d, old => boardNode(old, d, looks(d)))
      if (r.pages.length) add('sites:' + id, r.pages.length > 1, () => el('div', { class: 'glabel' }, r.pages.length === 1 ? 'The website it looked at' : 'Websites it looked at'))
      for (const c of r.pages) { const w = Math.min(400, Math.max(120, 250 * c.w / c.h)); add(c.id, [c, b.notes.filter(n => n.frame === c.id)], () => frameNode(c, 0, false, { w, h: w * c.h / c.w })) }
      for (const it of [...r.items, ...(r.kept || [])]) {
        const key = 'item:' + it.id, n = put(key, it.panel ? JSON.stringify([it.panel.kind === 'checklist' ? { ...it.panel, items: it.panel.items.map(x => x.text) } : it.panel, it.at]) : it.shot || (it.talk ? 'talk' : 'note'), () => { const n = it.talk ? talkNode(it, { say: text => onItem(it.id, { say: text }), settle: done => onItem(it.id, { done }), drop: () => onItem(it.id, null), use: text => onItem(it.id, { use: true, text }) }) : it.panel ? panelNode(it, { board: b.id, drop: () => onItem(it.id, null), tick: (i, done) => onItem(it.id, { tick: i, done }) }) : itemNode(it, { typing, save: text => { n.saved = text; onItem(it.id, { text }) }, drop: () => onItem(it.id, null), use: text => onItem(it.id, { use: true, text, shot: it.shot, name: it.name }) }); n.addEventListener('pointerdown', e => { if (e.button === 0 && mode !== 'hand' && !document.body.matches('.watching,.commenting') && !e.target.closest('textarea,button,input,label,a,.lid')) dragFrame(e, n, { key }, it, at => onItem(it.id, at)) }); n.querySelector('img')?.addEventListener('load', () => relay(), { once: true }); return n })
        if (it.panel?.kind === 'checklist') {
          const left = it.panel.items.filter(x => !x.done).length
          n.querySelector('header small').textContent = left + ' left'
          n.querySelectorAll('input').forEach((c, i) => { c.checked = it.panel.items[i].done })
        }
        if (it.talk) n.sync(it); else { const t = n.querySelector('textarea'); if (t) { n.sync(it); n.fit() } } use.set(key, n)
      }
    }
    // What folded away fades out; everything that stays keeps its own element, so nothing flickers.
    const keep = new Set(use.values()); for (const n of [...world.children]) if (!keep.has(n) && !n.classList.contains('leave') && !n.classList.contains('mate') && !n.classList.contains('agent-cur') && !n.matches('.stuck-lines,.stuck-on,.tk-site')) { if (swap || n === web.node) n.remove(); else { n.classList.add('leave'); setTimeout(() => n.classList.contains('leave') && n.remove(), 200) } }
    for (const k of [...nodes.keys()]) if (!use.has(k)) nodes.delete(k)
    let ref = null; for (const n of [...keep].reverse()) { if (n.nextSibling !== ref && !n.contains(document.activeElement) && !n.querySelector('iframe')) world.insertBefore(n, ref); ref = n } // the reading order follows the layout, for keyboards and screen readers
    settle(rows, use, was); for (const f of b.frames) known.add(f.id).add(f.shot || f.id)
    if (swap) { aim(true); requestAnimationFrame(() => world.classList.remove('still')) }
    else aim()
    const live = hot(rows.findLast(r => r.busy)); for (const [k, n] of use) n.classList.toggle('here', live.includes(k)); world.classList.toggle('focus', live.length > 0 && !live[0].startsWith('col:')); { const who = b.turns.at(-1)?.who, name = who?.name || b.by || 'The agent'; world.dataset.by = name; web.name(name); if (who) world.style.setProperty('--agent', tones[parts(lookOf(who)).tone]); else world.style.removeProperty('--agent') } onFollow(state())
  }
  /** A cursor for every agent at work. In the live browser window the main agent has its own. */
  function pointAll() {
    const r = lay.rows.findLast(r => r.busy), list = [], own = r && hot(r).filter(k => !k.startsWith('part:')), on = r && !r.web && around((own.length ? own : ['col:' + r.t.id]).map(k => lay.spots.get(k)))
    if (on) { const who = board.turns.at(-1)?.who, name = who?.name || board.by || 'The agent'; list.push({ key: 'main', name, color: who ? toneOf(who) : 'var(--pencil)', rest: [on.x + on.w - 18, on.y + on.h - 18] }) }
    for (const p of lay.rows.flatMap(r => r.parts)) { const s = !p.done && lay.spots.get(p.key); if (s) list.push({ key: p.key, name: p.who?.name || p.name, part: p.name, color: p.color, shot: p.shot, rest: [s.x + s.w - 18, s.y + s.h - 18], from: p.board, web: p.web, phone: p.view === 'phone', pic: { x: s.x, y: s.y + HEAD, w: s.w, h: s.h - HEAD }, tile: lay.use.get(p.key) }) }
    cursors.show(list)
    const all = lay.rows.flatMap(r => r.parts), spot = p => lay.spots.get(p.key) // who waits for whom
    waits.show(all.flatMap(p => (p.needs || []).flatMap(n => { const o = all.find(x => x.id === n.to), a = spot(p), b = o && spot(o); return a && b ? [{ key: n.id, from: p.id, to: o.id, a: { x: a.x, y: a.y, w: a.w, h: a.h }, b: { x: b.x, y: b.y, w: b.w, h: b.h }, color: o.color, name: o.name, text: n.text, open: canPart(o) && (() => onPart(o.board, lay.use.get(o.key))) }] : [] })))
  }
  /** For the buttons around the canvas: are we still with the agent, and how much is tucked away? */
  const state = () => { const l = lay && latest(), c = room(); if (!l) return { on: true, before: 0 }; const x = (l.x + l.w / 2) * cam.k + cam.x, y = (l.y + l.h / 2) * cam.k + cam.y; return { on: follow, busy: board.status === 'working', near: Math.abs(x - c.x) < c.w * .45 && Math.abs(y - c.y) < c.h * .45, before: lay.rows.before, past: lay.rows.past, reads: board.status !== 'working' && lay.rows.at(-1)?.open && (() => { const s = lay.spots.get('col:' + (lay.rows.findLast(r => !r.t.undone) || lay.rows.at(-1)).t.id); return !!s && s.x >= l.x - 1 && s.x + s.w <= l.x + l.w + 1 })() } }
  function settle(rows, use, was) {
    lay = { rows, use, spots: place(rows, k => use.get(k)?.offsetHeight || 0) }
    if (was) { // while you look around, keep what you are looking at still, even if something above it grew
      const cx = (stage.clientWidth / 2 - cam.x) / cam.k, cy = (stage.clientHeight / 2 - cam.y) / cam.k; let near, best = 1 / 0
      for (const [k, o] of was) { const dx = Math.max(o.x - cx, 0, cx - o.x - o.w), dy = Math.max(o.y - cy, 0, cy - o.y - o.h), d = Math.hypot(dx, dy); if (d < best && lay.spots.has(k)) { best = d; near = [o, lay.spots.get(k)] } }
      const own = pin && was.has(pin) && lay.spots.has(pin) ? [was.get(pin), lay.spots.get(pin)] : near; pin = null
      if (own && (own[0].x !== own[1].x || own[0].y !== own[1].y)) { world.classList.add('still'); cam = { ...cam, x: cam.x + (own[0].x - own[1].x) * cam.k, y: cam.y + (own[0].y - own[1].y) * cam.k }; apply(); requestAnimationFrame(() => world.classList.remove('still')) }
    }
    for (const [k, n] of use) { const s = lay.spots.get(k); if (s) move2(n, s) }
    pointAll()
  }
  const relay = () => { if (lay) { settle(lay.rows, lay.use); aim() } }
  let soon = 0; const grew = new ResizeObserver(() => { cancelAnimationFrame(soon); soon = requestAnimationFrame(() => { if (!lay) return; const at = place(lay.rows, k => lay.use.get(k)?.offsetHeight || 0); if ([...at].some(([k, s]) => { const o = lay.spots.get(k); return !o || o.x !== s.x || o.y !== s.y || o.h !== s.h })) relay() }) })
  let pin = null // the thing you just folded stays under your pointer
  const nodes = new Map(), shown = new Map(), told = new Set(); let queued = false, space = false; const touches = new Map(); let pinch = null
  const free = () => { still(); onFree(); const was = follow; follow = false; if (was) onFollow(state()); else { clearTimeout(quietly); quietly = setTimeout(() => lay && onFollow(state()), 160) } }; let quietly
  stage.addEventListener('wheel', e => {
    const inner = e.target.closest('.reply,.sticky textarea'); if (inner && !e.ctrlKey && inner.scrollHeight > inner.clientHeight) return
    e.preventDefault(); free(); const r = stage.getBoundingClientRect(), u = e.deltaMode ? 18 : 1
    if (e.ctrlKey || e.metaKey) zoomAt(cam.k * Math.exp(-e.deltaY * u * .0045), e.clientX - r.left, e.clientY - r.top)
    else { cam.x -= (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * u; cam.y -= (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * u; apply() }
  }, { passive: false })
  /** Where on the canvas a point on the screen is, as a spot inside the ask it belongs to. */
  const spotAt = (cx, cy) => { const r = stage.getBoundingClientRect(), x = (cx - r.left - cam.x) / cam.k, y = (cy - r.top - cam.y) / cam.k, open = lay.rows.filter(r => r.open), row = open.findLast(r => r.y <= y) || open[0]; return { turn: row?.t.id, x: Math.round(x), y: Math.round(y - (row?.top || 0)) } }
  stage.addEventListener('pointerdown', e => { if (!['note', 'talk'].includes(mode) || e.button !== 0 || !lay) return; e.stopPropagation(); e.preventDefault(); free(); const eat = x => { x.stopPropagation(); x.preventDefault() }; stage.addEventListener('click', eat, { capture: true, once: true }); addEventListener('pointerup', () => setTimeout(() => stage.removeEventListener('click', eat, true)), { once: true }); /* the same press must not also fold or open what lies under it */ (mode === 'talk' ? onTalk : onPlace)(spotAt(e.clientX, e.clientY), e.clientX, e.clientY) }, true)
  stage.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) { clearDraft(); const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: cam.k, m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; free() }
      if ((e.target.closest('.pic') && mode === 'draw') || touches.size > 1) return
    }
    if (e.button > 1) return; e.preventDefault(); stage.focus({ preventScroll: true }); still(); stage.classList.add('pan'); let x = e.clientX, y = e.clientY
    const move = m => { if (m.pointerId !== e.pointerId || touches.size > 1) return; if (m.clientX !== x || m.clientY !== y) free(); cam.x += m.clientX - x; cam.y += m.clientY - y; x = m.clientX; y = m.clientY; apply() }
    const end = m => { if (m.pointerId !== e.pointerId) return; stage.classList.remove('pan'); removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end) }
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end)
  })
  if (onPoint) { let last = 0; stage.addEventListener('pointermove', e => { const t = performance.now(); if (t - last < 60 || !board) return; last = t; const r = stage.getBoundingClientRect(); onPoint(spotOf((e.clientX - r.left - cam.x) / cam.k, (e.clientY - r.top - cam.y) / cam.k)) }, { capture: true, passive: true }) }
  addEventListener('pointermove', e => {
    if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size !== 2 || !pinch) return
    const [a, b] = [...touches.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r = stage.getBoundingClientRect(); cam.x += m[0] - pinch.m[0]; cam.y += m[1] - pinch.m[1]; pinch.m = m; zoomAt(pinch.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, m[0] - r.left, m[1] - r.top)
  })
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => setTimeout(() => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null }))
  addEventListener('keydown', e => { if (e.code === 'Space' && document.activeElement === stage) { space = true; e.preventDefault() } }); addEventListener('keyup', e => { if (e.code === 'Space') space = false })
  let size = ''; new ResizeObserver(() => { const now = stage.clientWidth + 'x' + stage.clientHeight; if (now !== size) { size = now; aim(true) } }).observe(stage)
  return {
    use, useTool, get using() { return !!using },
    /** Someone else's pointer, at the same spot of the same canvas. */
    mate(node, at) { const [x, y] = spotTo(at); if (node.parentNode !== world) world.append(node); node.style.left = x + 'px'; node.style.top = y + 'px' },
    /** What the helpers do this second, without laying out everything again. */
    lines() { if (lay && board) for (const p of helpers(board)) { const n = lay.use.get('part:' + p.id)?.querySelector('.part-l'); if (n && n.textContent !== p.line) n.textContent = n.title = p.line } },
    /** Are the helpers' tiles on the canvas now? */
    get crew() { return !!lay && lay.rows.some(r => r.open && r.parts.length > 0) },
    /** A helper agent's browser moved or clicked, as seen on the main canvas. */
    peer(e) { cursors.peer(e) },
    /** Where I am looking, and going to where someone else looks. */
    get view() { const w = stage.clientWidth / 2, h = stage.clientHeight / 2, [x, y, ...on] = spotOf((w - cam.x) / cam.k, (h - cam.y) / cam.k); return [x, y, cam.k * 1000 / Math.max(300, stage.clientWidth), ...on] },
    goTo([x, y, z, ...on]) { if (!lay) return; const [a, b] = spotTo([x, y, ...on]), k = clamp(z * Math.max(300, stage.clientWidth) / 1000, .08, 3); follow = false; led = true; fly({ k, x: stage.clientWidth / 2 - a * k, y: stage.clientHeight / 2 - b * k }) },
    /** What someone else is circling right now. */
    inkOf(who, color, m) { inks.get(who)?.remove(); inks.delete(who); const svg = m && nodes.get(m.f)?.n.querySelector('svg.ink'); if (!svg || m.p.length < 2) return; const l = ink(m.p, 'theirs'); l.style.stroke = color; svg.append(l); inks.set(who, l) },
    /** Talk: a window of its own on the canvas, and moving close to it or to one part of a picture. */
    stand(node, w, h) { stood = null; const b = lay && lay.spots.size ? bounds() : { x: 0 }, y = lay?.spots.size ? latest()?.y + 44 || 0 : 0; stood = { node, x: b.x - w - 90, y, w, h }; Object.assign(node.style, { left: stood.x + 'px', top: stood.y + 'px', width: w + 'px', height: h + 'px' }); world.append(node); return stood },
    near(at, part) { if (!lay) return; if (part && typeof at === 'string') { const s = lay.spots.get(at), z = s && s.w / part.w; if (s && (part.box.y + part.box.h) * z > s.h - 20 && !folds['long:' + at] && lay.rows.some(r => r.sizes?.get(at)?.shut)) { folds['long:' + at] = true; saveFolds(); follow = false; render(board) } } /* the part is further down than what shows, so the page opens up first */ const s = typeof at === 'string' ? lay.spots.get(at) : at; if (!s) return; follow = false; let r = { x: s.x - 14, y: s.y - 40, w: s.w + 28, h: Math.min(s.h, s.w * .8) + 60 }; if (part) { const z = s.w / part.w, w = Math.max(s.w * .7, part.box.w * z * 1.3), h = w * .6; r = { x: Math.max(s.x - 14, Math.min(s.x + s.w + 14 - w, s.x + (part.box.x + part.box.w / 2) * z - w / 2)), y: Math.max(s.y - 40, s.y + (part.box.y + part.box.h / 2) * z - h / 2), w, h } } fly(show(r)) },
    node: id => id ? lay?.use.get(id) : null,
    /** The line being drawn right now, finished or not. */
    get stroke() { return stroke && stroke.pts.length > 2 ? { frame: stroke.frame, shot: stroke.shot, path: stroke.pts.filter((_, i) => i % Math.ceil(stroke.pts.length / 300) === 0).map(q => q.map(v => Math.round(v * 10) / 10)), box: boxOf(stroke.pts) } : null }, dropStroke() { clearDraft(); if (queued) { queued = false; render(board) } },
    pan(x, y) { free(); fly({ ...cam, x: cam.x - x * stage.clientWidth, y: cam.y - y * stage.clientHeight }) },
    /** Everything on the canvas and how much of it is on the screen, for the helper that looks along. */
    things() {
      if (!lay) return []; const W = stage.clientWidth / cam.k, H = stage.clientHeight / cam.k, X = -cam.x / cam.k, Y = -cam.y / cam.k
      return [...lay.spots].flatMap(([key, s]) => { const n = lay.use.get(key); if (!n) return []; const x = Math.max(s.x, X), y = Math.max(s.y, Y), w = Math.min(s.x + s.w, X + W) - x, h = Math.min(s.y + s.h, Y + H) - y, on = w > 0 && h > 0, kind = n.matches('.frame') ? 'picture' : key.startsWith('head:') ? 'request' : key.startsWith('col:') ? 'answer' : key.startsWith('item:') ? n.matches('.sticky') ? 'note' : 'card' : key.startsWith('part:') ? 'helper agent' : 'card'
        return [{ key, kind, name: (n.querySelector('textarea')?.value || n.querySelector('.reply')?.textContent || n.querySelector('.cap span')?.textContent || n.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200), seen: on && w * h > s.w * s.h * .15, area: on ? w * h : 0, z: s.w, on: on ? { x: x - s.x, y: y - s.y, w, h } : null }] })
    },
    noteNode: id => nodes.get('item:' + id)?.n,
    render, focus, web: { ...web, on(e) { web.on(e); if (e.type === 'cast' || (e.type === 'now' && e.cast)) using?.see?.(e.data || e.cast) } }, relay, spotAt, get following() { return follow }, get mode() { return mode }, set mode(m) { mode = m; stage.dataset.mode = m },
    get folded() { return !!lay && lay.rows.every(r => !r.open) }, foldAll(shut) { if (!lay) return; for (const r of lay.rows) { folds['turn:' + r.t.id] = !shut; if (!shut) for (const d of r.boards) folds[d.key] = true } saveFolds(); follow = false; render(board); fly(show(bounds(), 1)) },
    /** An empty spot beside the newest open ask, so an added picture never lands on something. */
    room(w = 320, h = 300) {
      const row = lay.rows.findLast(r => r.open) || lay.rows.at(-1); if (!row.open) { folds['turn:' + row.t.id] = true; saveFolds(); render(board); return this.room(w, h) } const all = [...lay.spots.values()].filter(s => s.y + s.h > row.top && s.y < row.top + 4000)
      for (const x of [...new Set(all.map(s => s.x + s.w + 40))].sort((a, b) => a - b)) if (x >= SIDE && !all.some(s => s.x < x + w + 20 && s.x + s.w > x - 20 && s.y < row.top + h + 20 && s.y + s.h > row.top - 40)) return { turn: row.t.id, x: Math.round(x), y: 0 }
      return { turn: row.t.id, x: Math.round(Math.max(0, ...all.map(s => s.x + s.w)) + 40), y: 0 }
    },
    follow() { follow = true; aimAt = ''; aim(); if (lay) onFollow(state()) }, aim: () => aim(), get state() { return state() },
    /** Shows or hides what was asked before the newest request. */
    past(on) { if (!lay) return; folds.past = on; saveFolds(); if (on) { follow = false; render(board); fly(show(bounds(), 1)); onFollow(state()) } else { follow = true; aimAt = ''; render(board); aim() } },
    fit() { if (lay) { free(); fly(show(bounds(), 1)) } }, zoom(d) { free(); const w = stage.clientWidth / 2, h = stage.clientHeight / 2; zoomAt(cam.k * d, w, h) },
    release() { clearDraft(); if (queued) { queued = false; render(board) } },
  }
}
