// The Garden: every project is a small piece of land with its own plant. It grows with the work in it,
// and while an agent is busy there, it is out watering.
import { shotOf, turnsOf } from '../now.js'
import { el } from '../kit.js'
import { Shape, Stage, all, safely, move, shade, tint, turnX, turnY, turnZ } from './scene.js'
import * as is from './props.js'
const { PI, sin, cos, max, min, sqrt } = Math, P = is.day, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function newestFirst(list) {
  const stamp=b=>b.updated || b.created || 0
  return [...list].sort((a,b)=>stamp(b)-stamp(a))
}

export function growth(b, boards, now=Date.now()) {
  let seed=7
  for (const c of String(b.id)) seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0
  const team=(b.team || []).filter(h=>h.state!=='left')
  const working=b.status==='working' || team.some(h=>['start','run','join','mix'].includes(h.state))
  const needs=!!b.asks?.length || b.status==='failed' || team.some(h=>
    ['clash','failed','stopped'].includes(h.state) || boards.get(h.board)?.asks?.length)
  const resting=!working && !needs && now-(b.updated || b.created || now)>30*86400000
  const progress=turnsOf(b).reduce((sum,t)=>sum+1+(t.trail?.length || 0)*.35,0)+2*(b.frames?.length || 0)
  return {kind:(seed^(seed>>>16))&7, lean:seed%2?1:-1, working, needs, resting,
    size:.59+.41*(1-Math.exp(-progress/7)), progress}
}

/* ----- plants, all about 1.6 high when grown ----- */
const stem = (s, h, r, c, bend = 0) => { const n = 5; let x = 0; for (let i = 0; i < n; i++) { const a = bend * (i + .5) / n; s.at(x, h * i / n, 0, s => s.can(r * (1 - i * .06), h / n * 1.06, c, { seg: 9, edge: .001 }), { rz: -a }); x += Math.tan(a) * h / n } return x }
/** Leaves that point outwards from a ball: a full, soft crown. */
const crown = (s, r, c, n, size, d, squash = 1) => { s.at(0, 0, 0, s => s.ball(r * .84, shade(c, .62), 18), { s: [1, squash, 1] }); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, q = sqrt(1 - y * y), a = i * 2.39996; s.at(cos(a) * q * r * .78, y * r * .78 * squash, sin(a) * q * r * .78, s => is.leaf(s, size * (.8 + d() * .4), size * .62, shade(c, .78 + d() * .5 + y * .14), .35), { ry: PI / 2 - a, rx: -Math.asin(y) * .75 - .25 }) } }
const petals = (s, n, len, wide, c, tilt, drop = .1) => { for (let i = 0; i < n; i++) s.at(0, 0, 0, s => is.leaf(s, len, wide, shade(c, .92 + (i % 3) * .07), drop, .12), { ry: i / n * 2 * PI, rx: -tilt }) }
const grown = {
  sunflower(s, d) { [[0, 0, 1.42, .16], [-.27, .1, 1.05, -.1], [.27, -.06, 1.16, .12]].forEach(([x, z, h, b], k) => s.at(x, 0, z, s => { const e = stem(s, h, .026, '#5f8f4e', b); for (let i = 0; i < 4; i++) s.at(e * i / 5, h * (.2 + i * .16), 0, s => is.leaf(s, .34 - i * .03, .2, shade('#5a9a55', .85 + d() * .3), .6), { ry: i * 2.2 + k, rx: -.35 }); s.at(e, h, .03, s => { petals(s, 18, .24, .085, '#f5b52e', .12); s.at(0, .012, 0, s => petals(s, 14, .19, .075, '#f8c94a', .3)); s.at(0, -.02, 0, s => s.turn([[0, 0], [.1, .005], [.115, .03], [.1, .052], [.055, .06], [0, .054]], '#6b4226', 24)); s.at(0, .036, 0, s => s.turn([[.06, 0], [.05, .014], [0, .014]], '#8f5c33', 20)) }, { rx: .95, s: k ? .82 : 1.08 }) })) },
  blossom(s, d) { stem(s, .72, .062, '#7a5443', .1); s.at(.05, .55, 0, s => stem(s, .46, .034, '#7a5443', .5)); s.at(.03, .5, .02, s => stem(s, .42, .03, '#7a5443', -.55)); for (const [x, y, z, r] of [[.05, 1.22, 0, .36], [.33, 1.02, .08, .27], [-.3, 1.02, .04, .28], [.02, 1.02, .27, .24], [.05, 1.02, -.24, .24]]) s.at(x, y, z, s => crown(s, r, '#f3a6b8', r * 260 | 0, .13, d, .86)); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .3 + d() * .4; s.at(cos(a) * r, .012, sin(a) * r, s => is.leaf(s, .06, .04, '#f7c3cf', .1), { ry: a * 3 }) } },
  tulip(s, d) { const c = ['#f2553d', '#f4a93b', '#f28aa0', '#f2553d', '#fff3df']; for (let i = 0; i < 11; i++) { const a = i * 2.4, r = .1 + sqrt(i) * .105, h = .82 - r * .5 + d() * .2; s.at(cos(a) * r, 0, sin(a) * r, s => { stem(s, h, .015, '#6aa05a', .05); for (let k = 0; k < 2; k++) s.at(0, 0, 0, s => is.leaf(s, .5, .1, shade('#5f9f5c', .85 + d() * .35), .35), { ry: a + k * 2.6, rx: -1.15 }); s.at(.02, h - .01, 0, s => { s.turn([[0, 0], [.05, .012], [.082, .06], [.084, .115], [.066, .16], [.05, .15], [0, .05]], c[i % 5], 18); for (let k = 0; k < 3; k++) s.at(0, .035, 0, s => is.leaf(s, .16, .1, shade(c[i % 5], 1.1), .02, .2), { ry: k * 2.09, rx: -1.2 }) }) }) } },
  cactus(s) { const rib = (s, r, h) => { s.pill(r, h, '#5c9a72', r, 22); for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; s.at(cos(a) * r * .9, r * .5, sin(a) * r * .9, s => s.pill(r * .16, h - r, '#79b88c', r * .16, 8)) } }; rib(s, .19, 1.2); for (const [k, y, h] of [[1, .5, .5], [-1, .34, .62]]) { s.at(k * .13, y, 0, s => s.pill(.085, .3, '#5c9a72', .085, 16), { rz: -k * 1.5 }); s.at(k * .36, y - .05, 0, s => rib(s, .1, h)) } s.at(0, 1.17, .04, s => { petals(s, 9, .13, .08, '#f28aa0', .7); petals(s, 7, .09, .06, '#ffd0d9', 1); s.at(0, .02, 0, s => s.ball(.03, '#f6c84c', 12)) }); s.at(.36, .92, 0, s => petals(s, 7, .08, .055, '#f5b52e', .8)); for (const [x, z, r] of [[.45, .3, .09], [-.42, .32, .07], [-.2, .45, .05]]) s.at(x, .02, z, s => s.ball(r, '#d8d2c6', 14), { s: [1, .6, 1] }) },
  orange(s, d) { stem(s, .66, .06, '#8a6146', .04); for (const [x, y, z, r] of [[0, 1.14, 0, .44], [.24, .94, .12, .27], [-.24, .96, .1, .28], [0, .92, -.22, .27]]) s.at(x, y, z, s => crown(s, r, '#5d9f55', r * 250 | 0, .17, d, .9)); for (let i = 0; i < 13; i++) { const a = i * 2.4, y = .82 + d() * .55, r = .43 - Math.abs(y - 1.08) * .32; s.at(cos(a) * r, y, sin(a) * r, s => s.ball(.062, '#f58a2c', 16)) } },
  lavender(s, d) { for (let i = 0; i < 34; i++) { const a = i * 2.4, r = sqrt(i / 34), h = .62 + d() * .24 - r * .14; s.at(cos(a) * r * .2, 0, sin(a) * r * .2, s => { stem(s, h, .008, '#7da56a'); for (let k = 0; k < 6; k++) s.at(0, h - .06 + k * .043, 0, s => s.ball(.032 - k * .0032, shade(['#8f74c9', '#a58ade', '#7b63b8'][(i + k) % 3], 1), 8), { s: [1, .8, 1] }) }, { ry: -a, rz: -r * .62 }) } for (let i = 0; i < 26; i++) s.at(0, .02, 0, s => is.leaf(s, .36, .035, shade('#8fb07c', .8 + d() * .4), .5), { ry: i * 2.4, rx: -.55 - d() * .4 }) },
  mushroom(s, d) { for (const [x, z, k, c] of [[0, 0, 1, '#e8523d'], [.4, .16, .55, '#e8523d'], [-.34, .2, .66, '#e98a4e'], [.17, .42, .34, '#e98a4e'], [-.12, -.36, .5, '#e8523d']]) s.at(x, 0, z, s => { s.turn([[0, 0], [.15, 0], [.165, .05], [.12, .26], [.1, .6], [.1, .72], [0, .72]], '#f8ecd9', 24); s.at(0, .62, 0, s => { s.turn([[.09, .02], [.36, .035], [.425, .06], [.42, .1], [.36, .24], [.24, .36], [.1, .425], [0, .435]], c, 34); s.at(0, .42, 0, s => s.turn([[.12, -.02], [.09, .012], [0, .02]], '#fff6e8', 16)); for (let i = 0; i < 9; i++) { const a = i * 2.4 + 1, t = .28 + (i % 3) * .28, y = .41 * cos(t * 1.25), r = .41 * sin(t * 1.25) + .015; s.at(cos(a) * r, y, sin(a) * r, s => s.at(0, 0, 0, s => s.ball(.052 - (i % 3) * .01, '#fff6e8', 12), { s: [1, .35, 1], rx: t * 1.1 }), { ry: PI / 2 - a }) } }) }, { s: k * 1.12, ry: k * 9, rz: (k - 1) * .12 }) },
  berry(s, d) { for (const [x, y, z, r] of [[0, .5, 0, .42], [.32, .34, .14, .3], [-.32, .36, .12, .31], [.04, .32, -.3, .29], [0, .3, .32, .28]]) s.at(x, y, z, s => crown(s, r, '#4f9560', r * 230 | 0, .17, d, .92)); for (let i = 0; i < 30; i++) { const a = i * 2.4, y = .2 + d() * .62, r = .56 - Math.max(0, y - .35) * .62; s.at(cos(a) * r, y, sin(a) * r, s => { s.ball(.042, i % 4 ? '#e23c4a' : '#f58f9c', 12) }) } },
}
export const kinds = Object.keys(grown)
const seedling = s => { stem(s, .24, .014, '#7bb567'); for (const k of [0, 1]) s.at(0, .22, 0, s => is.leaf(s, .21, .13, '#86c46e', .35), { ry: k * PI + .4, rx: -.5 }); s.at(.36, 0, .22, s => { s.box(.03, .34, .02, P.oak, .006, 1); s.at(0, .22, .014, s => s.box(.24, .16, .02, '#fff8ea', .012, 2)) }, { ry: .2 }) }
function land(k) { const s = new Shape(), d = is.dice(k * 77 + 5); s.can(.98, .15, P.base, { edge: .03, seg: 56 }); s.at(0, .13, 0, s => s.turn([[.94, 0], [.92, .05], [.8, .085], [.45, .105], [0, .11]], '#8db071', 56)); s.at(0, .222, 0, s => s.turn([[.47, 0], [.4, .022], [.2, .034], [0, .036]], '#8a6248', 36), { s: [1, 1, .94] }); for (let i = 0; i < 26; i++) { const a = i * 2.4 + d(), r = .56 + d() * .3; s.at(cos(a) * r, .2, sin(a) * r, s => { for (let j = 0; j < 4; j++) s.at(0, 0, 0, s => is.leaf(s, .1 + d() * .06, .022, shade('#8fbb68', .8 + d() * .4), .4), { ry: j * 1.7 + i, rx: -1.05 }); if (i % 5 === 0) s.at(0, .1, 0, s => { petals(s, 6, .035, .025, '#fffaf0', .3); s.ball(.012, '#f5b52e', 8) }) }) } for (let i = 0; i < 5; i++) { const a = 1.1 + k * 1.3 + i * .32, r = .72 + d() * .1; s.at(cos(a) * r, .2, sin(a) * r, s => s.ball(.05 + d() * .05, shade('#d9d3c7', .9 + d() * .15), 12), { s: [1.2, .55, 1], ry: d() * 3 }) } return s }
const can = () => { const s = new Shape(); s.turn([[0, 0], [.1, 0], [.105, .01], [.09, .2], [.08, .205], [.08, .19], [0, .19]], P.red, 24); s.at(0, .05, .08, s => { s.can(.018, .3, P.red, { seg: 10 }); s.at(0, .29, 0, s => s.turn([[.018, 0], [.05, .03], [0, .034]], '#fff3df', 16)) }, { rx: .95 }); for (const [y, z, r] of [[.17, -.12, 0], [.04, -.12, 0]]) s.at(0, y, z, s => s.box(.024, .024, .07, P.red, .008, 1)); s.at(0, .05, -.155, s => s.box(.024, .145, .024, P.red, .008, 1)); return s }

class Garden {
  open(root, x) {
    this.x = x; this.root = root; this.plots = new Map(); this.canvas = el('canvas', { 'aria-hidden': 'true' }); this.field = el('div', { class: 'gd-f' }); this.none = el('p', { class: 'vw-none' }, 'Your first project will grow here.'); this.box = el('div', { class: 'gd' }, this.canvas, this.field, this.none); root.append(this.box)
    const st = this.stage = new Stage(this.canvas); this.meshes = new Map(); this.night = null; const v = [-.62, .95, .55], l = Math.hypot(...v); st.light.toSun = v.map(n => n / l); this.lands = [0, 1, 2].map(k => st.mesh(land(k))); this.can = st.mesh(can()); this.drop = st.mesh(new Shape().ball(.018, '#7cc4ea', 8)); const q = new Shape(); q.add([[-1, 0, -1, 0, 1, 0, 0, 0], [1, 0, -1, 0, 1, 0, 1, 0], [1, 0, 1, 0, 1, 0, 1, 1], [-1, 0, 1, 0, 1, 0, 0, 1]], [0, 1, 2, 0, 2, 3], '#000000'); this.floor = st.add(st.mesh(q), undefined, { kind: 2, shadow: false })
    this.box.onscroll = () => this.wake(); this.eye = new ResizeObserver(() => { this.arrange(); this.wake() }); this.eye.observe(root); this.update(x)
  }
  plant(name, k) { const key = name + k; if (!this.meshes.has(key)) { const s = new Shape(); name === 'seed' ? seedling(s) : grown[name](s, is.dice(k * 31 + 7)); this.meshes.set(key, this.stage.mesh(s)) } return this.meshes.get(key) }
  body(l) { const k = 'body' + JSON.stringify(l); if (!this.meshes.has(k)) this.meshes.set(k, Object.fromEntries(Object.entries(is.person(l)).map(([n, s]) => [n, this.stage.mesh(s)]))); return this.meshes.get(k) }
  update(x) {
    this.x = x; if (this.night !== x.dark) { this.night = x.dark; Object.assign(this.stage.light, x.dark ? { sunColor: [.62, .72, 1], sky: [.2, .24, .34], earth: [.13, .13, .12], floor: .5 } : { sunColor: [1.62, 1.46, 1.18], sky: [.56, .6, .64], earth: [.42, .4, .34], floor: .2 }) } const list = newestFirst(x.list), ids = new Set(list.map(b => b.id)); for (const [id, p] of this.plots) if (!ids.has(id)) { p.node.remove(); this.hide(p); this.plots.delete(id) } this.none.hidden = list.length > 0; this.field.hidden = this.canvas.hidden = !list.length
    list.forEach((b, i) => {
      let p = this.plots.get(b.id); if (!p) { const pic = el('span', { class: 'gd-i' }), name = el('b'), state = el('small'), node = el('button', { type: 'button', class: 'gd-p', onclick: () => this.x.go(b.id) }, pic, el('span', { class: 'gd-n' }, el('i'), name, state)), look = () => { if (p.shot && !pic.firstChild) pic.append(el('img', { alt: '', src: `/shots/${encodeURIComponent(p.shot)}.png`, onerror: e => e.target.remove() })) }; node.onpointerenter = () => { look(); p.up = 1; this.wake() }; node.onfocus = look; node.onpointerleave = () => { p.up = 0; this.wake() }; p = { node, pic, name, state, id: b.id, seed: is.seedOf(b.id), up: 0, at: 0, t: 0 }; this.plots.set(b.id, p) }
      const g = growth(b, x.boards), shot = shotOf(b), title = b.title || 'New project', status = g.needs ? 'Needs you' : g.working ? 'Growing' : b.status === 'stopped' ? 'Stopped' : g.resting ? 'Resting' : ''; if (p.shot !== shot) { p.shot = shot; p.pic.replaceChildren(); if (p.up || document.activeElement === p.node) p.node.onfocus() } if (p.i !== i) { p.i = i; if (this.field.children[i] !== p.node) {
        const focus = document.activeElement === p.node
        this.field.insertBefore(p.node,this.field.children[i] || null)
        if (focus) p.node.focus({preventScroll:true})
      } } p.g = g; const key = g.progress ? kinds[g.kind] : 'seed'; if (p.plant) p.plant.tone = g.resting ? tint('#d9c39a') : 1; if (p.kind !== key) { this.hide(p); p.kind = key }
      p.node.className = 'gd-p' + (g.needs ? ' needs' : g.working ? ' work' : ''); if (p.name.textContent !== title) p.name.textContent = p.name.title = title; if (p.state.textContent !== status) p.state.textContent = status; p.node.setAttribute('aria-label', [title, status].filter(Boolean).join(', '))
    }); this.arrange(); this.wake(false)
  }
  arrange() {
    if (!this.plots.size) return
    const w = this.root.clientWidth, h = this.root.clientHeight; if (!w || !h) return; const n = this.plots.size, cols = max(2, min(7, Math.floor(w / 190), max(3, Math.ceil(sqrt(n * 1.8))))), cell = min(w / cols, 290), c = this.stage.cam, step = 2.55; this.cols = min(cols, n); this.cell = cell; this.per = cell / step; this.tall = cell * 1.02; c.yaw = 0; c.pitch = .62; c.fov = .035; c.far = h / this.per / (2 * Math.tan(c.fov / 2)); const wide = this.cols * cell, rows = Math.ceil(n / cols); this.colsN = cols; this.field.style.cssText = `width:${wide}px;height:${max(rows * this.tall + 20, 0)}px;grid-template-columns:repeat(${this.cols},1fr);grid-auto-rows:${this.tall}px;margin-top:${-h}px;padding-top:${max(14, (h - rows * this.tall) / 2.4)}px`; this.canvas.style.height = h + 'px'; this.pad = max(14, (h - rows * this.tall) / 2.4); for (const p of this.plots.values()) { p.x = (p.i % cols - (min(cols, n) - 1) / 2) * step; p.row = Math.floor(p.i / cols) }
  }
  hide(p) {
    if (!p.things) return
    for (const t of p.things) this.stage.drop(t)
    p.things = p.land = p.plant = p.who = null
  }
  show(p) { if (p.things) return; const st = this.stage, worn = p.g.resting ? tint('#d9c39a') : 1; p.land = st.add(this.lands[p.seed % 3], undefined); p.plant = st.add(this.plant(p.kind, p.kind === 'seed' ? 0 : p.seed % 2), undefined, { tone: worn }); p.things = [p.land, p.plant]; p.who = null }
  gardener(p, on) { if (!on) { if (p.who) { p.who.all.forEach(t => this.stage.drop(t)); p.things = p.things.filter(t => !p.who.all.includes(t)); p.who = null } return } if (p.who) return; const m = this.body(is.look(p.id)), st = this.stage, parts = Object.fromEntries(['torso', 'head', 'thighl', 'thighr', 'shinl', 'shinr', 'arml', 'armr', 'forel', 'forer'].map(k => [k, st.add(m[k] || m[k.slice(0, -1)])])), can = st.add(this.can), drops = [0, 1, 2, 3, 4, 5].map(() => st.add(this.drop, undefined, { shadow: false })); p.who = { parts, can, drops, all: [...Object.values(parts), can, ...drops] }; p.things.push(...p.who.all) }
  place(p, dt) {
    // Rows lie flat on the ground, so one step down the page is a step towards you.
    const st = this.stage, z = (p.row * this.tall) / this.per / sin(st.cam.pitch); p.at += (p.up - p.at) * (calm() ? 1 : 1 - Math.exp(-dt * 12)); p.t += dt; const m = move(p.x, p.at * .12, z); p.land.m = m; const sway = p.g.working && !calm() ? sin(p.t * 1.9 + p.seed) * .03 : 0, k = p.kind === 'seed' ? 1 : p.g.size * 1.02; p.plant.m = all(m, move(0, .245, 0), turnZ(sway), turnX(sway * .6), turnY((p.seed % 60) / 100 - .3), is.size(k)); this.gardener(p, p.g.working)
    if (p.who) { const q = is.poses.stand(), t = p.t, dip = calm() ? 0 : sin(t * 1.3) * .06; Object.assign(q, { ar: -.95 + dip, er: -.5, or: -.1, al: -.12, hx: .18, hy: .1, lean: .05 }); const b = all(m, move(-.66, .2, .42), turnY(1.95), is.size(.92)), j = is.joints(b, q); for (const n in p.who.parts) p.who.parts[n].m = j[n]; const hand = all(j.forer, move(0, -.2, .05), turnX(1.25 - dip)), at = all(b, move(-.17, .5 - dip * .3, .52), turnX(.5)); p.who.can.m = at; void hand; const o = all(at, move(0, .24, .36)); p.who.drops.forEach((d, i) => { const f = ((t * 1.5 + i / 6) % 1); d.m = move(o[12] + f * .1 + (i % 3 - 1) * .02, o[13] - .1 - f * f * .42, o[14] - f * .05 + (i % 2) * .02); d.show = !calm() }) }
    return p.g.working && !calm() || Math.abs(p.up - p.at) > .01
  }
  wake(now = true) { if (this.over || document.hidden || !this.plots.size) return; this.until = max(this.until || 0, performance.now() + 250); if (now) this.hurry = this.until; if (!this.going) { this.going = true; this.then = performance.now(); this.onScreen = false; this.ask = requestAnimationFrame(t => this.frame(t)) } }
  frame(t) {
    if (this.over || document.hidden || !this.plots.size) { this.going = false; return } const quick = t < this.hurry, wait = this.stage.rest > 30 ? this.stage.rest : quick ? 0 : 30; if (this.onScreen && t - this.then < wait) { this.ask = requestAnimationFrame(t => this.frame(t)); return } this.onScreen = true; if (!wait && this.on) this.stage.feel(t - this.then); this.on = !wait; const dt = min(.05, (t - this.then) / 1000), h = this.canvas.clientHeight, st = this.stage, y = this.box.scrollTop; this.then = t; let busy = false
    // Only the plants you can see are drawn.
    const mid = (y + h / 2 - this.pad - this.tall * .60) / this.per / sin(st.cam.pitch); st.cam.at = [0, 0, mid]; st.centre = [0, 0, mid]; st.reach = max(this.cols * 1.35, h / this.per / sin(st.cam.pitch) / 2) + 1.6; this.floor.m = all(move(0, -.02, mid), is.size(st.reach * 2.2)); for (const p of this.plots.values()) { const top = this.pad + p.row * this.tall - y; if (top > h + 60 || top + this.tall < -60) { this.hide(p); continue } this.show(p); if (this.place(p, dt)) busy = true }
    const visible = new Set([...this.plots.values()].filter(p=>p.who).map(p=>p.who.parts.torso.mesh))
    for (const [key,meshes] of this.meshes) if (meshes.torso && !visible.has(meshes.torso)) {
      Object.values(meshes).forEach(m=>st.free(m))
      this.meshes.delete(key)
    }
    try { st.draw() } catch { this.failure(); return } if (!calm() && (busy || t < this.until)) this.ask = requestAnimationFrame(t => this.frame(t)); else this.going = false
  }
  close() { this.over = true; cancelAnimationFrame(this.ask); this.eye?.disconnect(); this.stage?.close(); this.box?.remove() }
}
/** Without 3D graphics: the same projects as plain buttons. */
function simple(root, x) {
  const list = el('div', { class: 'gd-l' }), kept = new Map()
  root.append(list)
  function update(next) {
    x = next
    const items = newestFirst(x.list), keep = new Set(items.map(b => b.id))
    for (const [id,node] of kept) if (!keep.has(id)) { node.remove(); kept.delete(id) }
    items.forEach(({id,title},i) => {
      const node = kept.get(id) || el('button',{class:'btn',onclick:()=>x.go(id)})
      kept.set(id,node)
      if (node.textContent !== title) node.textContent = node.title = title || 'New project'
      if (list.children[i] !== node) list.insertBefore(node,list.children[i] || null)
    })
    if (!items.length) list.textContent = 'No projects yet'
    else if (list.firstChild?.nodeType === 3) list.firstChild.remove()
  }
  update(x)
  return { update, close() { list.remove() } }
}
export default { id: 'garden', name: 'Garden', scope: 'all', hint: 'Every project is a plant that grows', icon: 'plant', open: (root, x) => safely(root, x, Garden, simple) }
