// Talk: your canvases on a wall, a microphone instead of a message box, and a helper with a cursor of its own that listens, moves around, points at things and hands the work to your AI.
import { el, icon } from './kit.js'
import { pointer } from './cursors.js'
import { makeMic } from './mic.js'
import { atCircle, atCursor, buttonIn, clean, command, isWhole, isWork, noise, pickOf, steps } from './say.js'
const ns = 'http://www.w3.org/2000/svg', wait = ms => new Promise(r => setTimeout(r, ms)), calm = globalThis.matchMedia?.('(prefers-reduced-motion:reduce)') || { matches: false }, W = 1280, H = 800
/** A loop drawn by hand around a part of a page, a little past where it began. */
export function loop(box, w, h, room = 1) {
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, rx = box.w / 2 * 1.08 + 14 * room, ry = box.h / 2 * 1.16 + 12 * room, in_ = (v, m) => Math.round(Math.max(2, Math.min(m - 2, v)) * 10) / 10
  return Array.from({ length: 57 }, (_, i) => { const a = -2.3 + i / 56 * (Math.PI * 2 + .4), k = 1 + .035 * Math.sin(a * 2 + 1) + i / 56 * .03; return [in_(cx + rx * k * Math.cos(a), w), in_(cy + ry * k * Math.sin(a), h)] })
}
export function makeTalk({ $, api, hear, store, cur, list, open, home, canvas, cover, status, choice, draw, allowed }) {
  const on = () => store.bot === 'talk' && allowed(), act = (what, b) => api('POST', '/talk/' + what, b)
  let ear = null, at = 0, sig = '', pending = null, line = Promise.resolve(), run = 0, was = null, site = null, here = null, halted = false, told, mine = null, last = null, over = null, asked = null, redo_ = null
  /* ---------- the microphone and what is said ---------- */
  const heard = el('p', { class: 'tk-heard', 'aria-live': 'polite' }), saying = el('p', { class: 'tk-now', role: 'status' }), mic = el('button', { type: 'button', class: 'tk-mic', 'aria-pressed': 'false', 'aria-label': 'Start listening', title: 'Start listening' }, el('i'), el('i'), icon('mic'))
  const field = el('input', { type: 'text', maxlength: 2000, placeholder: 'Type what you would say', 'aria-label': 'Type what you would say', autocomplete: 'off' }), form = el('form', { class: 'tk-type', hidden: true }, field, el('button', { class: 'ic', 'aria-label': 'Send', title: 'Send' }, icon('send'))), type = el('button', { type: 'button', class: 'tk-t', 'aria-expanded': 'false' }, 'Type')
  const pad = el('div', { id: 'tk' }, el('div', { class: 'tk-c' }, heard, saying), form, el('div', { class: 'tk-b' }, mic, type))
  const say = (t, kind = '') => { saying.textContent = t || ''; saying.dataset.kind = kind }, words = (t, half) => { heard.textContent = t || ''; heard.classList.toggle('half', !!half) }
  const rest = () => say(m.on ? 'Listening' : on() && !cur() ? 'Say a canvas, a website, or what you want to make' : 'Click the mic and talk')
  const m = makeMic({ hear, on: {
    start() { if (pending) clearTimeout(pending.t); pad.classList.add('talks'); say('Listening') }, level: v => mic.style.setProperty('--l', v.toFixed(2)), part: t => words((pending ? pending.text + ' ' : '') + t, true),
    words(t) { pad.classList.remove('talks'); if (!t || noise(t)) { words(pending?.text || ''); if (pending) hold(); else rest(); return } take(t) }, wrong(e) { pad.classList.remove('talks'); lit(); say(e.message, 'bad') },
  } })
  const lit = () => { mic.setAttribute('aria-pressed', String(m.on)); const t = m.on ? 'Stop listening' : 'Start listening'; mic.title = t; mic.setAttribute('aria-label', t) }
  async function listen(yes) {
    if (!yes) { m.stop(); pad.classList.remove('talks'); lit(); return rest() }
    if (ear === false) { typing(true); return say('There is no speech program on this computer yet, so type for now', 'bad') }
    say('Getting ready'); mic.classList.add('wakes'); try { const w = act('wake', {}); await m.start(); lit(); ear = (await w).ear; if (!ear) { listen(false); return listen(true) } rest() } catch (e) { m.stop(); lit(); say(e.message, 'bad') } finally { mic.classList.remove('wakes') }
  }
  function typing(yes) { form.hidden = !yes; type.setAttribute('aria-expanded', String(yes)); type.textContent = yes ? 'Hide' : 'Type'; canvas.aim(); if (yes) field.focus() }
  mic.onclick = () => listen(!m.on); type.onclick = () => typing(form.hidden); form.onsubmit = e => { e.preventDefault(); const t = field.value.trim(); if (!t) return; field.value = ''; take(t, true) }; field.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); typing(false); type.focus() } })
  /* ---------- its cursor ---------- */
  const p = pointer('px'), over_ = el('div', { id: 'tk-over' }, p.node); p.name('Easelbot')
  let moved = Promise.resolve(); const to = (x, y, ms = 520) => { p.node.classList.toggle('now', !ms); p.to(Math.round(x), Math.round(y)); return ms && !calm.matches ? wait(ms) : Promise.resolve() }
  const mid = n => { const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, home_ = () => { const r = mic.getBoundingClientRect(); if (r.width) moved = to(r.right + 22, r.top - 6) }
  /** Draws a loop around a part of a picture, with its cursor on the tip of the pencil. */
  async function circle(pic, svg, s) {
    const r0 = pic.getBoundingClientRect(), pts = loop(s.box, s.w, s.h, s.w / Math.max(1, r0.width)), l = document.createElementNS(ns, 'path'); l.setAttribute('class', 'tk-ring'); l.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(l)
    const spot = q => { const r = pic.getBoundingClientRect(); return [r.left + q[0] / s.w * r.width, r.top + q[1] / s.h * r.height] }, d = n => l.setAttribute('d', 'M' + pts.slice(0, Math.max(2, n)).join('L'))
    await to(...spot(pts[0])); if (!calm.matches) await new Promise(done => { const t0 = performance.now(), go = t => { const k = Math.min(1, (t - t0) / 560), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2, n = Math.max(1, Math.round(e * (pts.length - 1))); d(n + 1); to(...spot(pts[n]), 0); k < 1 && !document.hidden ? requestAnimationFrame(go) : done() }; requestAnimationFrame(go) })
    d(pts.length); return { path: pts, done: () => { l.classList.add('gone'); setTimeout(() => l.remove(), 500) } }
  }
  /* ---------- the website it has open ---------- */
  function shows(e) {
    if (!site) { const img = el('img', { alt: 'The website', draggable: false }), svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'ink'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none')
      const name = el('b'), node = el('section', { class: 'tk-site', 'aria-label': 'Website' }, el('header', {}, icon('globe'), name, el('button', { type: 'button', class: 'ic', title: 'Close', 'aria-label': 'Close the website', onpointerdown: e => e.stopPropagation(), onclick: () => does.close() }, icon('x'))), el('div', { class: 'tk-v', onpointerdown: e => { if (!e.button) sketch(e, svg) } }, img, svg)); site = { node, img, svg, name, host: '', loaded: false } }
    if (!site.node.isConnected) site.rect = canvas.stand(site.node, 960, 640)
    if (e.url) { try { const u = new URL(e.url); site.host = u.host; site.name.textContent = u.host.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname) } catch {} } if ('loading' in e || e.type === 'cast') site.node.classList.toggle('loads', !!e.loading)
    const pic = e.type === 'cast' ? e.data : e.cast; if (pic) site.img.src = 'data:image/jpeg;base64,' + pic
    if (e.type === 'cursor') { const r = site.img.parentNode.getBoundingClientRect(); moved = to(r.left + e.x / W * r.width, r.top + e.y / H * r.height); p.act(e.do) }
  }
  /** Your own pencil on the website, the same as on a picture of the canvas. */
  function sketch(e, svg) {
    e.stopPropagation(); e.preventDefault(); unmark(); const pts = [], l = document.createElementNS(ns, 'path'); l.setAttribute('class', 'tk-mine'); l.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(l)
    const add = m => { const r = svg.getBoundingClientRect(), q = [Math.max(0, Math.min(W, (m.clientX - r.left) / r.width * W)), Math.max(0, Math.min(H, (m.clientY - r.top) / r.height * H))].map(v => Math.round(v * 10) / 10), o = pts.at(-1); if (o && Math.hypot(q[0] - o[0], q[1] - o[1]) < 6) return; pts.push(q); l.setAttribute('d', 'M' + pts.join('L')); if (pts.length > 2) mine = { in: 'site', w: W, h: H, path: pts, box: around(pts) } }
    const end = () => { removeEventListener('pointermove', add); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); l.remove(); if (mine) drawn(mine) }; add(e); addEventListener('pointermove', add); addEventListener('pointerup', end); addEventListener('pointercancel', end)
  }
  const around = l => { const x = Math.min(...l.map(q => q[0])), y = Math.min(...l.map(q => q[1])); return { x, y, w: Math.max(...l.map(q => q[0])) - x, h: Math.max(...l.map(q => q[1])) - y } }
  /** What you drew stays on the page until you say what to do with it. */
  function drawn(mark) { const f = mark.in !== 'site' && cur()?.frames.find(f => f.id === mark.frame); mine = mark.in === 'site' ? mark : { ...mark, in: 'frame', w: f?.w, h: f?.h }; if (mine.w) keepMark(); if (!pad.classList.contains('busy') && !pending) say(m.on ? 'I see it. Say what to do with it' : 'I see it. Click the mic and say what to do') }
  function keepMark() { if (!mine) return; if (mine.line?.isConnected) return; const n = mine.in === 'site' ? site?.node : canvas.node(mine.frame), svg = n?.querySelector('svg.ink'); if (!svg) return; const l = mine.line = document.createElementNS(ns, 'path'); l.setAttribute('class', 'tk-mine'); l.setAttribute('vector-effect', 'non-scaling-stroke'); l.setAttribute('d', 'M' + mine.path.join('L')); svg.append(l) }
  const unmark = () => { mine?.line?.remove(); mine = null }
  /** Your circle, also when the pencil is still down. */
  const myMark = () => { const s = canvas.stroke; if (s) { canvas.dropStroke(); drawn(s) } return mine }
  /** Everything it can see right now: what fills the screen, what else is on the canvas, where your mouse is, and what you talked about last. */
  function see(more) {
    lookUnder();    const b = cur(), all = canvas.things(), f = all.filter(t => t.on && b.frames.some(f => f.id === t.key)).sort((x, y) => y.area - x.area)[0], pic = f && b.frames.find(x => x.id === f.key), k = pic && pic.w / f.z; let web = 0
    if (site) { const r = site.node.getBoundingClientRect(); web = Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left)) * Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top)) } const fr = f && canvas.node(f.key)?.getBoundingClientRect(), shown = fr ? Math.max(0, Math.min(innerWidth, fr.right) - Math.max(0, fr.left)) * Math.max(0, Math.min(innerHeight, fr.bottom) - Math.max(0, fr.top)) : 0
    return { in: web > shown ? 'site' : 'frame', frame: f?.key, view: f && { x: f.on.x * k, y: f.on.y * k, w: f.on.w * k, h: f.on.h * k }, over: over && { ...over, el: undefined, fresh: Date.now() - over.t < 2e4 }, last: last && { text: last.text, name: last.name }, buttons: buttons().map(b => b.name), rest: all.filter(t => t.key !== f?.key).sort((x, y) => y.seen - x.seen).slice(0, 16).map(t => ({ key: t.key, kind: t.kind, name: t.name.slice(0, 50), seen: t.seen })), ...more }
  }
  const drop = () => { if (mine?.in === 'site') mine = null; site?.node.remove(); site = null }
  /* ---------- what it does ---------- */
  const ctx = () => cur() ? { boards: list().map(b => b.title), site: !!site } : { home: true, boards: list().map(b => b.title) }
  async function enter(id) { const i = list().findIndex(b => b.id === id); if (!cur() && i >= 0) { spin(i); await wait(calm.matches ? 0 : 260); const c = wall.querySelector(`[data-id="${id}"]`); if (c) { await to(...mid(c)); p.act('click'); await wait(120) } open(id, c?.querySelector('.tk-pic')) } else open(id); await wait(calm.matches ? 0 : 420) }
  const fresh = async () => { const r = await act('new', choice()); await open(r.id); await wait(60) }
  const does = {
    turn: s => spin(at + s.by), home: () => home(), mute: () => listen(false), nevermind: () => { letGo(); unmark(); redo_ = null; say('Okay, never mind') },
    open: async s => { const b = s.id ? { id: s.id } : list()[s.n - 1]; if (b) await enter(b.id) }, new: fresh,
    async visit(s) { if (!cur()) await fresh(); const i = cur().id; say(`Opening ${new URL(s.url).host}`); shows({ url: s.url, loading: true }); canvas.near(site.rect); await act('site', { board: i, do: 'open', url: s.url }).catch(e => { if (site && !site.img.src) drop(); throw e }); if (cur()?.id === i) say('It’s open. Say what to look at, or what to make of it') },
    async scroll(s) { if (!site) return does.show({ what: s.way }); canvas.near(site.rect); await act('site', { board: cur().id, do: 'scroll', way: s.way }) }, async click(s) { if (!site) return does.point({ what: s.name }); canvas.near(site.rect); await act('site', { board: cur().id, do: 'click', name: s.name }) }, async back() { if (!site) return home(); await act('site', { board: cur().id, do: 'back' }) },
    async close() { const i = cur()?.id; drop(); if (cur()?.turns.length) canvas.follow(); if (i) await act('site', { board: i, do: 'close' }) },
    shut() { document.activeElement?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); say('Closed') },
    async show(s) { if (!cur()) return; if (['top', 'bottom'].includes(s.what)) { const v = see(), f = cur().frames.find(f => f.id === v.frame) || cur().frames.at(-1); if (!f) return canvas.fit(); return canvas.near(f.id, { w: f.w, h: f.h, box: { x: 0, y: s.what === 'top' ? 0 : f.h - 40, w: f.w * .5, h: 40 } }) } if (s.what === 'all') canvas.fit(); else if (s.what === 'latest') canvas.follow(); else if (s.what === 'site' && site) canvas.near(site.rect); else if (['left', 'right', 'up', 'down'].includes(s.what)) canvas.pan(...{ left: [-.45, 0], right: [.45, 0], up: [0, -.45], down: [0, .45] }[s.what]); else canvas.zoom(s.what === 'closer' ? 1.5 : .66) },
    async stop() { const b = cur(); if (b?.status !== 'working') return say('Nothing is running'); halted = true; await api('POST', `/boards/${b.id}/stop`); say('Stopped') },
    async undo() { if (cur()) { await api('POST', `/boards/${cur().id}/undo`); say('Took it back. Say “redo” to bring it back') } }, async redo() { if (cur()) { await api('POST', `/boards/${cur().id}/redo`); say('It’s back') } },
    none: () => say('I left that alone. Say what to change, or “help”'), help: () => say('Try “make the title bigger”, “circle the menu”, “zoom out”, “scroll down”, “undo”, “stop”, “go home”, or the name of any button'),
    said() { const r = cur().turns.findLast(t => t.reply && !t.undone)?.reply.replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim(); say(r ? r.length > 220 ? r.slice(0, 220).replace(/\s+\S*$/, '') + '…' : r : 'It hasn’t said anything yet') },
    /** One of Easelbot's own buttons, pressed with its cursor where you can see it. */
    async press(s) {
      const b = s.n || buttons().find(b => b.name === s.name)?.n; if (!b?.isConnected) return say('That button isn’t there right now', 'bad'); const t = b.closest('#world') && canvas.things().find(t => canvas.node(t.key)?.contains(b)); if (t && !t.seen) { canvas.near(t.key); await wait(calm.matches ? 0 : 480) }
      const name = nameOn(b); await to(...mid(b)); p.act('click'); await wait(calm.matches ? 0 : 140); if (name === 'Hold for before') { b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); say('This is how it looked before'); await wait(2600); b.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true })); return say('And this is how it looks now') }
      b.click(); say(name === 'Use it here' ? 'It’s live. Click and type in it, and say “done” when you’re finished' : `Pressed “${name}”`)
    },
    status() { const b = cur(); say(b.status === 'working' ? (b.live?.line || b.live?.said || `Working on “${(b.turns.at(-1)?.text || b.title).slice(0, 80)}”`).slice(0, 160) : b.status === 'failed' ? b.error || 'It stopped with a problem' : b.turns.length ? 'It’s done. Say what to change' : 'Nothing is running') },
    async see() { const k = myMark(); if (k) { keepMark(); k.line?.classList.remove('seen'); k.line?.getBoundingClientRect(); k.line?.classList.add('seen'); return say('Yes, I see your circle. Say what to do with it') } const r = await act('spot', { board: cur().id, words: 'my cursor', see: see() }).catch(() => null); if (!r?.spot) return say('Not yet. Draw a circle, or put your mouse on something'); const g = await mark(r.spot); say(`Yes, you’re on ${called(r.spot)}`); setTimeout(g.done, 1400) },
    async unmark(s) { if (!mine) return does.ask({ text: s.text || 'remove the circle' }); unmark(); say('Gone') },
    async wrong(s) { if (!last) return s.what ? does.ask({ text: s.what }) : say('Say its name, point at it, or circle it'); const was = last; if (s.what) unmark(); if (s.what && !was.text) return does.point({ what: s.what, not: was.name }); if (!s.what && !myMark()) { redo_ = was; return say('Which one, then? Say its name, point at it, or circle it') } return again(was, s.what || 'what I circled') },
    async which(s) { asked = { spots: s.spots, text: s.text, go: s.go, marks: [] }; const n = s.spots.length; canvas.near(s.spots[0].in === 'site' ? site.rect : s.spots[0].frame); await wait(calm.matches ? 0 : 480); for (const [i, x] of s.spots.entries()) { const g = await mark(x, true); if (!asked) return g.done(); const b = el('button', { type: 'button', class: 'tk-pick', onclick: () => pick(i + 1), 'aria-label': `This one: ${x.name || i + 1}` }, String(i + 1)), at = g.at(); Object.assign(b.style, { left: at[0] + 'px', top: at[1] + 'px' }); over_.append(b); asked.marks.push(() => { g.done(); b.remove() }) } say(n === 2 ? 'One or two?' : 'One, two or three?', 'ask') },
    /** Shows one thing with a circle, and keeps it in hand: “make it bigger” is then about that. */
    async point(s) {
      const b = cur(), k = s.spot || await find(s.what, see(s.not && { not: s.not }), `circle ${s.what}`); if (cur()?.id !== b.id) return; if (k?.spots) return does.which({ spots: k.spots, go: x => does.point({ spot: x }) }); if (!k?.box && !k?.key) return say(k?.lost ? 'I can’t tell where your mouse is. Move it onto the canvas' : 'I can’t find that on the canvas. Say “make” if you want it made', 'bad')
      unmark(); const g = await mark(k); if (k.box) { drawn({ ...k, path: g.path, named: k.name }); g.path && keepMark() } setTimeout(g.done, k.box ? 0 : 1600); last = { text: '', name: k.name || nameOf(k), spot: k }; say(`This: ${called(k)}. Say what to do with it`)
    },
    async ask(s) {
      const b = cur(), i = b?.id; let text = s.text; if (!b) { say('Starting a new canvas'); const r = await act('ask', { text, ...choice() }); return open(r.id) }
      if (redo_) { const was = redo_; redo_ = null; return again(was, text) }
      let spot = s.spot; const own = !spot && (!isWhole(text) || atCircle(text)) && myMark()
      if (own) spot = own; else if (!spot && !s.whole) { if (atCircle(text)) return say('I don’t see a circle yet. Draw around it and say it again', 'bad'); spot = await find(s.find || text, see(s.not && { not: s.not })); if (spot?.lost) return say('I can’t tell where your mouse is. Move it onto the canvas and say it again', 'bad'); if (cur()?.id !== i) return; if (spot?.spots) return does.which({ spots: spot.spots, text }) }
      if (spot?.steps) { for (const x of spot.steps) await does[x.a](x); return }
      if (cur()?.id !== i) return; const name = spot && (spot.named || spot.name || nameOf(spot)); last = { text, name, spot }
      if (spot?.key) { const t = canvas.things().find(t => t.key === spot.key); if (t) { const g = await mark(spot); say(`This: ${called(spot)}`); try { await act('ask', { board: i, text, about: { in: 'thing', kind: t.kind, name: t.name } }) } finally { g.done() } return say('On it') } }
      if (spot?.box) {
        const web = spot.in === 'site'; if (web ? site : canvas.node(spot.frame)) {
          say(own && !spot.named ? 'What you circled' : `This: ${called(spot)}`); const g = own ? { path: spot.path, done: unmark } : await mark(spot)
          try { if (web) await act('ask', { board: i, text, about: { in: 'site', box: spot.box } }); else await api('POST', `/boards/${i}/notes`, { frame: spot.frame, shot: spot.shot, path: g.path, box: spot.box, text }) } finally { g.done() } say('On it'); return
        } }
      await act('ask', { board: i, text }); say('On it'); canvas.follow()
    },
  }
  /** The buttons of Easelbot that are on the screen. Deleting, and saying yes to what an AI asks, stay yours to click. */
  const nameOn = n => ({ back: 'Back to all canvases', title: 'Rename this canvas' }[n.id] || n.getAttribute('aria-label') || n.textContent || n.title || '').replace(/\s+/g, ' ').trim().slice(0, 40)
  const buttons = () => { const got = new Map(); for (const n of document.querySelectorAll('button,[role=menuitem]')) { if (n.disabled || n.closest('#tk,#tk-over,.tk-site,#answer,.ask,#home,[inert]') || n.matches('.tag,.lid') || !n.getClientRects().length) continue; const name = nameOn(n); if (!name || name.length < 2 || /delete|remove|erase|sign out|log ?out|allow|approve|always|full access|reset/i.test(name)) continue; const r = n.getBoundingClientRect(), far = Math.hypot(r.x - innerWidth / 2, r.y - innerHeight / 2), was = got.get(name); if (!was || far < was.far) got.set(name, { name, n, far }) } return [...got.values()].sort((a, b) => a.far - b.far).slice(0, 24) }
  const press_ = t => { const c = command(t, ctx()); if (c && !['click', 'point'].includes(c.a)) return null; const l = buttons(), i = buttonIn(t, l.map(b => b.name)); return i < 0 ? null : { a: 'press', n: l[i].n } }
  const nameOf = k => k?.key ? canvas.things().find(t => t.key === k.key)?.name.slice(0, 40) : '', called = k => { const n = k.named || k.name || nameOf(k); return n && !/^(svg|img|div|span|spot)$/.test(n) ? `“${n.slice(0, 40)}”` : 'this part' }
  /** What the words are about: free when it is clear, one small question when it is not. */
  async function find(words, at, said = words) { const i = cur()?.id, r = await act('spot', { board: i, words, see: at }).catch(() => null); if (r?.spot || r?.lost || !r?.maybe) return r?.spot || r; say('Looking'); const l = (await act('think', { board: i, words: said, see: at }).catch(() => null))?.do, x = l?.find(x => x.spot || x.spots); return x?.spots ? x : x?.spot || (l && !l.some(x => x.a === 'ask') ? { steps: l } : null) }
  /** The same request, for another part than the one it took. */
  const again = (was, what) => { const text = was.text ? `${was.text} (I meant: ${what}.${was.name ? ` Not “${was.name}”: if that already changed, put it back.` : ''})` : what; return does.ask({ text, find: was.text ? `${was.text}. I mean ${what}` : what, not: was.name }) }
  const letGo = () => { for (const f of asked?.marks || []) f(); asked = null }, pick = n => { const a = asked; letGo(); if (!n) return say('Okay, none of them'); const spot = a.spots[n - 1]; line = line.then(() => a.go ? a.go(spot) : does.ask({ text: a.text, spot })).catch(e => say(e.message, 'bad')) }
  /** Goes to something and draws around it, with its cursor on the line. */
  async function mark(k, stay) {
    if (k.key) { canvas.near(k.key); await wait(calm.matches ? 0 : 480); const r = canvas.node(k.key).getBoundingClientRect(), svg = document.createElementNS(ns, 'svg'), w = innerWidth, h = innerHeight, x = Math.max(8, r.left), y = Math.max(8, r.top); svg.setAttribute('class', 'tk-far'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); over_.prepend(svg); const pic = { getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }) }, g = await circle(pic, svg, { w, h, box: { x, y, w: Math.min(w - 8, r.right) - x, h: Math.min(h - 160, r.bottom) - y } }); return { ...g, path: null, done: () => { g.done(); setTimeout(() => svg.remove(), 520) } } }
    const web = k.in === 'site'; if (!stay) { web ? canvas.near(site.rect) : canvas.near(k.frame, k); await wait(calm.matches ? 0 : 480) } const n = web ? site.node : canvas.node(k.frame), pic = n.querySelector(web ? '.tk-v' : '.pic'), g = await circle(pic, n.querySelector('svg.ink'), k), q = pic.getBoundingClientRect(); moved = to(q.left + (k.box.x + k.box.w) / k.w * q.width + 14, q.top + (k.box.y + k.box.h) / k.h * q.height + 12, 0) /* off the thing itself, so its name never covers it */; return { ...g, at: () => { const r = pic.getBoundingClientRect(); return [r.left + (k.box.x + k.box.w) / k.w * r.width + 8, r.top + k.box.y / k.h * r.height - 4] } }
  }
  /** Where your mouse is on the canvas: a spot in a picture or on the website, or a card. Going to the microphone does not lose it. */
  function under(e) {
    if (!on() || !cur()) return; const n = e.target, v = n.closest?.('.tk-v'), f = !v && n.closest?.('.frame'), pic = v || f?.querySelector('.pic'), now = { t: Date.now() }
    if (pic && (v || n.closest('.pic,.win,svg.ink'))) { const r = pic.getBoundingClientRect(), k = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height], w = v ? { w: W, h: H } : cur().frames.find(x => x.id === f.dataset.id); if (w) over = { in: v ? 'site' : 'frame', ...(f && { frame: f.dataset.id }), x: k[0] * w.w, y: k[1] * w.h, ...now }; return }
    if (!n.closest?.('#world')) return; const t = canvas.things().find(t => canvas.node(t.key)?.contains(n)); over = t ? { in: 'thing', key: t.key, ...now } : null
  }
  let looked = 0, at_ = null; addEventListener('pointermove', e => { at_ = [e.clientX, e.clientY]; if (e.timeStamp - looked < 50) return; looked = e.timeStamp; under(e) }, { passive: true })
  /** The canvas may have moved under a mouse that stood still. */
  const lookUnder = () => { const n = at_ && document.elementFromPoint(...at_), t = over?.t; if (n?.closest('#stage')) { under({ target: n, clientX: at_[0], clientY: at_[1] }); if (over && t) over.t = Math.max(t, Date.now() - 1e4) } }
  /** What was said. Stopping works at once; everything else happens in the order it was said. */
  function take(t, typed) {
    if (asked) { const n = pickOf(t, asked.spots.length); if (n !== null) { words(t); return pick(n) } letGo() }
    const c = command(t, ctx()); words(pending && !c ? pending.text + ' ' + t : t)
    if (['stop', 'nevermind', 'mute'].includes(c?.a)) { if (pending) { clearTimeout(pending.t); pending = null } run++; return Promise.resolve(does[c.a](c)).catch(e => say(e.message, 'bad')) }
    if (pending && !c) { pending.text += ' ' + t; pending.whole = false; return hold() } if (pending) send()
    const n = run; line = line.then(() => n === run && go(t, typed)).catch(e => { say(e.message, 'bad'); home_() })
  }
  async function go(t, typed) {
    const n = run, w = clean(t); if (!w || noise(t)) return rest(); const hit = cur() ? press_(t) : null; let l = hit ? [hit] : steps(t, ctx()); pad.classList.add('busy')
    try {
      if (!l) { say('Thinking'); p.act('type'); const i = cur()?.id; l = (await act('think', { board: i, words: w, ...choice(), ...(i && { see: see() }) }).catch(() => null))?.do?.map(s => ['ask', 'which'].includes(s.a) ? { ...s, text: w, ...(s.a === 'ask' && !s.spot && { whole: true }) } : s); if (n !== run) return
        if (!cur() && (!l || l[0].a === 'ask')) return say('Say “make” and what you want, a canvas, or a website', 'bad') // a stray sentence never starts an agent
        if (!l && !isWork(w)) return say('I didn’t get that. Say it once more, or “help”'); l ??= [{ a: 'ask', text: w }] }
      for (const s of l) { if (n !== run) return; if (s.a === 'ask' && !typed && m.on) { pending = { text: s.text, spot: s.spot, whole: s.whole }; hold(); return } say(''); await does[s.a](s); if (n !== run) return }
      if (!saying.textContent) rest()
    } finally { p.act('move'); pad.classList.remove('busy'); clearTimeout(told); told = setTimeout(home_, 1600) }
  }
  /** After a request it waits a moment, in case you were only taking a breath. */
  function hold() { clearTimeout(pending.t); say('Anything else?'); pending.t = setTimeout(send, 1100) }
  function send() { const s = pending; clearTimeout(s.t); pending = null; const n = run; line = line.then(async () => { if (n !== run) return; pad.classList.add('busy'); try { await does.ask(s) } finally { pad.classList.remove('busy'); clearTimeout(told); told = setTimeout(home_, 1600) } }).catch(e => say(e.message, 'bad')) }
  /* ---------- the wall of canvases ---------- */
  const wall = el('div', { class: 'tk-wall', role: 'group', 'aria-label': 'Your canvases' }), view = el('div', { id: 'tk-home' }, wall)
  function spin(i) { const n = list().length; at = Math.max(0, Math.min(n - 1, i)); place() }
  function place() { for (const c of wall.children) { const d = c.i - at, far = Math.abs(d); c.style.setProperty('--d', d); c.style.setProperty('--o', far > 3.4 ? 0 : 1 - far * .17); c.style.visibility = far > 3.4 ? 'hidden' : ''; c.tabIndex = d ? -1 : 0; c.toggleAttribute('data-mid', !d) } }
  function wallNow() {
    const l = list(), s = JSON.stringify(l.map(b => [b.id, b.title, cover(b)?.shot, status(b)])); if (s === sig) return; const first = !sig; sig = s; if (first && l.length > 2) at = 1; at = Math.max(0, Math.min(at, l.length - 1))
    wall.replaceChildren(...l.map((b, i) => { const f = cover(b), c = el('button', { type: 'button', class: 'tk-card', 'data-id': b.id, onclick: () => { if (dragged) return; if (i !== at) return spin(i); enter(b.id) } }, el('span', { class: 'tk-pic' }, f ? el('img', { src: `/shots/${f.shot || f.id}.png`, alt: '', draggable: false, loading: 'lazy' }) : el('span', { class: 'tk-no' }, b.turns[0]?.text?.slice(0, 160) || 'Nothing here yet')), el('span', { class: 'tk-cap' }, el('i', {}, String(i + 1)), el('b', {}, b.title), b.status === 'working' && el('small', {}, 'Working'))); c.i = i; return c }))
    place(); if (first && !calm.matches) [...wall.children].slice(0, 5).forEach((c, i) => c.animate([{ opacity: 0, translate: '0 40px' }, { translate: '0 0' }], { duration: 520, delay: i * 60, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' }))
  }
  let dragged = false, rolled = 0; view.addEventListener('wheel', e => { rolled += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(rolled) > 60) { spin(at + Math.sign(rolled)); rolled = 0 } e.preventDefault() }, { passive: false })
  view.addEventListener('pointerdown', e => { if (e.button) return; dragged = false; const x = e.clientX, from = at, go = m => { const d = Math.round((x - m.clientX) / 220); if (Math.abs(m.clientX - x) > 8) dragged = true; if (from + d !== at) spin(from + d) }, end = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); setTimeout(() => { dragged = false }) }; addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end) })
  view.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); spin(at + d); wall.children[at]?.focus({ preventScroll: true }) } })
  $('#home').append(view); document.body.append(over_); addEventListener('resize', home_)
  /* ---------- on and off ---------- */
  function sync() {
    const yes = on(), b = cur(); document.body.classList.toggle('talking', yes); const s = $('#home .bots'); const other = document.body.classList.contains('adding'); s.firstChild.classList.toggle('r', yes || other); $('#to-ease').setAttribute('aria-pressed', String(!yes && !other)); $('#to-talk').setAttribute('aria-pressed', String(yes)); if (!yes) return
    const place = b ? $('#dock') : view; if (pad.parentNode !== place) { place.append(pad); requestAnimationFrame(() => { home_(); if (b) canvas.aim() }) } if (!b) wallNow()
    if (here !== (b?.id || null)) { here = b?.id || null; letGo(); unmark(); last = over = redo_ = null; drop(); was = b?.status; if (!pad.classList.contains('busy')) { words(''); rest() } if (b) act('site', { board: b.id, do: 'state' }).then(s => { if (s.cast && cur()?.id === b.id && !site) shows(s) }, () => {}) }
    if (b && was !== b.status) { if (was === 'working' && halted) { halted = false; say('Stopped') } else if (was === 'working' && !pad.classList.contains('busy')) { const r = b.turns.at(-1)?.reply?.replace(/[*_`#]/g, '').trim().split(/(?<=[.!?])\s|\n/)[0]; say(b.status === 'failed' ? b.error || 'That did not work' : r ? r.slice(0, 140) : 'Done'); const n = canvas.node(b.frames.at(-1)?.id); if (n) { to(...mid(n)); clearTimeout(told); told = setTimeout(home_, 2400) } } was = b.status }
    keepMark(); if (b?.asks.length) say('It needs your OK. Click your answer', 'ask')
  }
  async function set(yes) { if (yes === on()) return; store.bot = yes ? 'talk' : ''; if (!yes) { listen(false); letGo(); unmark(); drop(); run++; pending = null } sig = ''; draw(); if (yes) { ear = (await api('GET', '/talk').catch(() => ({ ear: null }))).ear; rest() } }
  if (on()) api('GET', '/talk').then(r => { ear = r.ear }, () => {})
  return { drawn, sync, set, on, hear: (id, e) => { if (on() && cur()?.id === id) shows(e) }, take }
}
