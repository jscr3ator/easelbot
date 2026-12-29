import { castOf } from '../views.js'
import { face } from '../face.js'
import { parts, tones, lookOf } from '../face.js'
// The Office: a small real room, in 3D, where every agent is a person. What they do is what the agent really does right now:
// they read at the shelves, write at their desk, look at the page on the big screen, ask you something, and rest when it is done.
import { agentsOf, doings, shotOf } from '../now.js'
import { el } from '../kit.js'
import { Shape, Stage, all, safely, move, shade, turnY } from './scene.js'
import * as is from './props.js'
const { PI, sin, cos, max, min, hypot, abs } = Math, P = is.day
/** People are a little larger than life, so you can see who does what. */
const BIG = 1.28
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The busiest projects first. */
export function projects(list, boards, most = 12) {
  const busy = b => !!(b.status === 'working' || b.asks?.length || b.team?.some(h => ['start', 'run', 'join', 'mix'].includes(h.state) || boards.get(h.board)?.asks?.length))
  return list.map(b => ({ b, busy: busy(b) })).sort((a, b) => b.busy - a.busy || (b.b.updated || b.b.created || 0) - (a.b.updated || a.b.created || 0)).slice(0, most).map(x => x.b)
}
/** Which part of the room belongs to what someone is doing. */
export const placeOf = doing => ({ read: 'library', research: 'library', check: 'screen', tool: 'bench', think: 'board', ask: 'front', done: 'lounge', rest: 'lounge' })[doing] || 'desk'

/** Everything in one room: where the furniture stands and where people can go. Sizes are metres. */
export function plan(kind, seats) {
  if (kind === 'pod') { const spots = { desk: [], lounge: [], front: [], screen: [], library: [], bench: [], board: [] }, W = 5, D = 4.3; const n = max(2, min(4, seats)); for (let i = 0; i < n; i++) spots.desk.push({ x: -.35 + (i % 2) * 2, z: (n < 3 ? -.1 : -.62) + (i >> 1) * 1.62 }); return { W, D, kind, seats: n, spots: { ...spots, screen: [{ x: .35, z: -1.55, ry: PI }, { x: -.15, z: -1.5, ry: PI }], lounge: [{ x: -1.93, z: 1.38, ry: 1.2, seat: .385, from: [-1.5, 1.4] }, { x: -1.93, z: .62, ry: 1.75, seat: .385, from: [-1.5, .62] }, { x: 1.95, z: -1.45, ry: .2 }, { x: 1.4, z: -1.5, ry: .5 }], front: [{ x: -.9, z: 1.8, ry: .55 }, { x: .6, z: 1.85, ry: .55 }, { x: 1.5, z: 1.85, ry: .55 }, { x: -1.6, z: 1.9, ry: .55 }], library: [], bench: [], board: [] } } }
  const slim = kind === 'slim', cols = slim ? 2 : 4, n = max(slim ? 2 : 4, min(8, seats)), rows = Math.ceil(n / cols), W = slim ? 6.4 : 10.4, D = (slim ? 5 : 4.25) + rows * 1.8, back = -D / 2, front = D / 2, left = -W / 2, desk = []
  for (let i = 0; i < n; i++) desk.push({ x: slim ? -.75 + (i % 2) * 2.3 : -2.5 + (i % cols) * 2.05, z: back + 2.3 + Math.floor(i / cols) * 1.8 })
  const z = front - (slim ? 1.5 : 1.35), lib = slim ? left + 1.3 : left + 1.45
  return { W, D, kind, seats: desk.length, z, lib, spots: {
    desk, library: [0, 1, 2, 3].map(i => ({ x: lib - .85 + i * .58, z: back + .82 + (i % 2) * .1, ry: PI + (i - 1.5) * .12 })),
    board: slim ? [] : [0, 1].map(i => ({ x: -2.35 + i * .8, z: back + .8, ry: PI - .25 + i * .5 })), screen: [0, 1, 2, 3].map(i => ({ x: (slim ? 1.05 : .1) + i * .56, z: back + 1.02 + (i % 2) * .12, ry: PI + (1.5 - i) * .16 })),
    bench: slim ? [] : [0, 1].map(i => ({ x: W / 2 - 1.35, z: z - .95 + i * .7, ry: PI / 2 })), front: [0, 1, 2, 3, 4].map(i => ({ x: (slim ? -.2 : -1.35) + i * .74, z: front - .4 - (i % 2) * .3, ry: .5 })),
    lounge: [{ x: left + .74, z: z - .66, ry: 1.4, seat: .43, from: [left + 1.38, z - .62] }, { x: left + .74, z: z + .66, ry: 1.7, seat: .43, from: [left + 1.38, z + .62] }, { x: left + 2.2, z: z + 1, ry: PI - .35, seat: .385, from: [left + 2.72, z + .9] }, { x: left + 2.3, z: z - .98, ry: .15, seat: .385, from: [left + 2.78, z - .8] }, { x: left + .74, z, ry: 1.55, seat: .43, from: [left + 1.38, z] }, ...(slim ? [{ x: left + 2.9, z, ry: -1.4 }, { x: left + 3.3, z: z + .7, ry: -1.8 }] : [{ x: W / 2 - 2.3, z: back + 1.1, ry: .2 }, { x: W / 2 - 1.4, z: back + 1.15, ry: -.3 }])],
  } }
}
/** Finds a way around the furniture. `shut` holds boxes [x, z, half width, half depth]. */
export function way(from, to, shut, W, D) {
  const s = .2, nx = Math.ceil(W / s), nz = Math.ceil(D / s), cell = ([x, z]) => [min(nx - 1, max(0, Math.floor((x + W / 2) / s))), min(nz - 1, max(0, Math.floor((z + D / 2) / s)))], mid = ([i, j]) => [(i + .5) * s - W / 2, (j + .5) * s - D / 2], hit = ([x, z], g = .13) => shut.some(([a, b, w, d]) => abs(x - a) < w + g && abs(z - b) < d + g), id = ([i, j]) => j * nx + i, a = cell(from), b = cell(to), cost = new Map([[id(a), 0]]), was = new Map(), open = [[0, a]]
  while (open.length) { open.sort((p, q) => q[0] - p[0]); const [, c] = open.pop(); if (id(c) === id(b)) break; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const n = [c[0] + i, c[1] + j]; if ((!i && !j) || n[0] < 0 || n[1] < 0 || n[0] >= nx || n[1] >= nz) continue; const near = hypot(n[0] - b[0], n[1] - b[1]) < 3 || hypot(n[0] - a[0], n[1] - a[1]) < 3; const g = cost.get(id(c)) + hypot(i, j) * (hit(mid(n)) ? near ? 4 : 60 : 1); if (g < (cost.get(id(n)) ?? 1e9)) { cost.set(id(n), g); was.set(id(n), c); open.push([g + hypot(n[0] - b[0], n[1] - b[1]), n]) } } }
  const path = [to]; let c = was.get(id(b)); while (c && id(c) !== id(a)) { path.unshift(mid(c)); c = was.get(id(c)) } path.unshift(from); const clear = (p, q) => { const l = hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(l / .1); for (let i = 1; i < n; i++) if (hit([p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n])) return false; return true }
  const out = [path[0]]; let i = 0; while (i < path.length - 1) { let j = path.length - 1; while (j > i + 1 && !clear(path[i], path[j])) j--; out.push(path[j]); i = j } return out
}

/* ----- the room itself ----- */
function build(L, night) {
  const s = new Shape(), glass = new Shape(), { W, D, kind, spots } = L, back = -D / 2, left = -W / 2, front = D / 2, pod = kind === 'pod', r = is.dice(W * 100 + L.seats), H = pod ? 1.95 : 2.65, T = .13, shut = [], lamps = [], block = (x, z, w, d) => shut.push([x, z, w / 2, d / 2])
  s.at(-T / 2, -.36, -T / 2, s => s.plate(W + T + .24, D + T + .24, .3, .16, P.base, .03)); s.at(0, -.065, 0, s => s.box(W, .06, D, shade(P.floor, .7), .004, 1))
  for (let z = back, k = 0; z < front - .01; z += .235, k++) { let x = left - r() * 1.4; while (x < W / 2) { const w = 1.5 + r() * .7, a = max(left, x + .004), b = min(W / 2, x + w - .004), e = min(front, z + .231); if (b > a) s.add([[a, 0, z, 0, 1, 0], [b, 0, z, 0, 1, 0], [b, 0, e, 0, 1, 0], [a, 0, e, 0, 1, 0]], [0, 1, 2, 0, 2, 3], shade(P.floor, .93 + r() * .13)); x += w } }
  // Walls with real windows, so the light falls in as it would.
  const wall = w => s.box(w, H, T, P.wall, .012, 1), holes = pod ? [[-.55, 1.5]] : L.kind === 'slim' ? [[back + 2.1, 1.5], [front - 1.5, 1.9]] : [[back + 2.25, 1.7], [front - 1.5, 2.1]], lo = pod ? .75 : .85, hi = pod ? 1.62 : 2.2
  s.at(-T / 2, 0, back - T / 2, () => wall(W + T)); let at = back - T; const piece = (a, b, y, h) => s.at(left - T / 2, y, (a + b) / 2, s => s.box(T, h, b - a, P.wall, .012, 1))
  for (const [z, w] of holes) { piece(at, z - w / 2, 0, H); piece(z - w / 2, z + w / 2, 0, lo); piece(z - w / 2, z + w / 2, hi, H - hi); at = z + w / 2; s.at(left - T / 2, lo, z, s => { for (const k of [-w / 2 + .02, -w / 6, w / 6, w / 2 - .02]) s.at(0, 0, k, s => s.box(.05, hi - lo, .035, P.oak, .006, 1)); s.at(0, 0, 0, s => s.box(.07, .035, w, P.oak, .006, 1)); s.at(0, hi - lo - .035, 0, s => s.box(.07, .035, w, P.oak, .006, 1)); s.at(.12, -.03, 0, s => s.box(.2, .035, w + .12, P.white, .01, 1)) }); glass.at(left - T / 2, lo, z, g => g.lit(night ? .5 : 1, g => g.box(.01, hi - lo, w, night ? '#3d5378' : '#e9f6ff', .001, 1))); if (!pod) s.at(left + .06, lo + .005, z + w * .28, s => { is.pot(s, .07, .11, P.clay); for (let j = 0; j < 12; j++) s.at(0, .1, 0, s => is.leaf(s, .2, .06, shade(P.leaf, .8 + r() * .5), .8), { ry: j * 2.4, rx: -.9 }) }) } piece(at, front, 0, H)
  for (const [x, z, w, d] of [[0, back + .012, W, .024], [left + .012, 0, .024, D]]) s.at(x, 0, z, s => s.box(w, .09, d, P.white, .006, 1))
  const screens = [], chairs = [P.moss, P.moss, P.moss, P.moss]
  const screen = (x, y, w) => { const h = w * .625; s.at(x, y, back + .02, s => { s.box(w + .1, h + .1, .05, P.dark, .022); s.at(0, .05, .028, s => s.box(w, h, .004, '#16181a', .001, 1)) }); screens.push(all(move(x, y + .05, back + .078))); return w }
  if (pod) { screen(.35, .66, 1.72); s.at(-1.95, 0, 1, s => is.rug(s, .95, 1.75, P.sand)); s.at(-1.93, 0, 1.38, s => is.pouf(s, P.mustard)); s.at(-1.93, 0, .62, s => is.pouf(s, P.clay)); s.at(-2, 0, -1.65, s => is.tree(s, L.seats + 3, 1.55)); s.at(2.05, 0, back + .2, s => { s.at(0, 0, 0, s => s.box(.72, .7, .34, P.oak, .02)); s.at(-.15, .7, 0, s => is.books(s, .34, 5, .2)); s.at(.22, .7, 0, s => is.mug(s, P.red)) }); block(-2, -1.65, .5, .5); block(2.05, back + .2, .72, .4) }
  else {
    const slim = kind === 'slim'; s.at(L.lib, 0, back + .03, s => is.shelf(s, slim ? 2 : 2.5, 2.05, 3)); block(L.lib, back + .2, 2.5, .4); s.at(L.lib, 0, back + 1, s => is.rug(s, slim ? 2.1 : 2.6, 1.1, '#c9d3c0')); screen(slim ? 1.85 : .95, .78, slim ? 2.3 : 2.45)
    if (!slim) { s.at(-1.95, 0, back + .04, s => { s.at(0, .85, 0, s => s.box(1.36, .98, .035, P.oak, .012)); s.at(0, .885, .018, s => s.box(1.29, .91, .006, '#ffffff', .003, 1)); const n = ['#f6cf6a', '#f7a08c', '#a9d3c2', '#f6cf6a', '#b9cbe4', '#f7a08c']; n.forEach((c, i) => s.at(-.46 + (i % 3) * .24, 1.52 - (i >> 1) * .22, .03, s => s.box(.17, .17, .006, c, .003, 1), { rz: (r() - .5) * .16 })); for (let i = 0; i < 4; i++) s.at(.4, 1.62 - i * .12, .026, s => s.box(.3 - i % 2 * .1, .018, .004, i ? '#9aa3a8' : P.red, .002, 1)); s.at(0, .84, .06, s => s.box(.6, .02, .07, P.steel, .008, 1)) }); s.at(W / 2 - 1.5, 0, back + .02, s => is.counter(s, 2.3)); block(W / 2 - 1.5, back + .35, 2.4, .7); s.at(W / 2 - .62, 0, L.z - .6, s => is.bench(s), { ry: -PI / 2 }); block(W / 2 - .62, L.z - .6, .66, 1.75); s.at(1.15, 0, L.z + .1, s => { is.rug(s, 2.3, 2, '#c9d3c0'); is.round(s, .62, .56, P.white); s.at(-.15, .56, .1, s => s.box(.36, .016, .25, P.steel, .006, 1), { ry: .5 }); s.at(-.21, .57, -.03, s => s.box(.36, .22, .014, P.steel, .006, 1), { ry: .5, rx: -.25 }); s.at(.25, .56, -.15, s => is.mug(s, P.mustard)); s.at(.2, .56, .25, s => is.mug(s, P.white)); for (const [a, c] of [[.6, P.clay], [2.6, P.teal], [4.6, P.mustard]]) s.at(cos(a) * .95, 0, sin(a) * .8, s => is.pouf(s, c), { s: .82 }) }); block(1.15, L.z + .1, 2, 1.7); s.at(W / 2 - .5, 0, front - .5, s => is.tree(s, 8, 1.45, P.clay)); block(W / 2 - .5, front - .5, .5, .5) }
    s.at(left + 1.62, 0, L.z, s => is.rug(s, 2.5, 2.7, P.sand, P.clay)); s.at(left + .55, 0, L.z, s => is.sofa(s, 2.15), { ry: PI / 2 }); block(left + .55, L.z, .9, 2.15); s.at(left + 1.72, 0, L.z, s => { is.round(s, .4, .34, P.oak); s.at(-.08, .34, .06, s => is.mug(s, P.red)); s.at(.12, .34, -.12, s => s.box(.24, .025, .17, P.navy, .006, 1), { ry: .4 }); s.at(.13, .365, -.12, s => s.box(.2, .02, .15, P.mustard, .006, 1), { ry: .15 }) }); block(left + 1.72, L.z, .72, .72); s.at(left + 2.2, 0, L.z + 1, s => is.pouf(s, P.mustard)); s.at(left + 2.3, 0, L.z - .98, s => is.pouf(s, P.teal)); block(left + 2.2, L.z + 1, .5, .5); block(left + 2.3, L.z - .98, .5, .5); s.at(left + .5, 0, back + 1.18, s => is.bush(s, 5, 1.15, P.leaf, P.white)); block(left + .5, back + 1.18, .5, .5)
  }
  const seats = spots.desk.map((d, i) => { s.at(d.x, 0, d.z, s => is.desk(s, i * 7 + 2 + (pod ? 1 : 0), [P.red, P.teal, P.mustard, P.navy][i % 4]), { ry: -PI / 2 }); block(d.x, d.z, .78, 1.52); s.at(d.x + .74, 0, d.z, s => is.chair(s, chairs[i % 4]), { ry: -PI / 2 }); block(d.x + .74, d.z, .4, .44); return { x: d.x + .74, z: d.z, ry: -PI / 2, seat: .375, from: [d.x + .82, d.z + .66], pic: all(move(d.x, 0, d.z), turnY(-PI / 2), move(0, .785, .121), turnY(PI)) } })
  if (!pod) { s.at(left + .5, 0, L.z - 1.45, s => is.standing(s)); lamps.push([left + .5, 1.55, L.z - 1.45, 3.4]); spots.desk.forEach(d => lamps.length < 7 && lamps.push([d.x + .3, 1.35, d.z, 1.9])) }
  lamps.push([pod ? .35 : .95, 1.4, back + .8, 2.6]); return { shape: s, glass, screens, seats, shut, lamps, H }
}

/* ----- the people in it ----- */
const ease = t => t * t * (3 - 2 * t), near = (a, b, k) => a + (b - a) * k, swing = (a, b, k) => { let d = (b - a + PI) % (2 * PI); if (d < 0) d += 2 * PI; return a + (d - PI) * k }
export function outfit(actor) {
  return { ...is.look(actor.id), color: tones[parts(lookOf(actor)).tone] }
}
class Worker {
  constructor(room, a) { this.room = room; this.look = outfit(a.actor); this.meshes = room.scene.bodies(this.look); this.parts = Object.fromEntries(['torso', 'head', 'thighl', 'thighr', 'shinl', 'shinr', 'arml', 'armr', 'forel', 'forer'].map(k => [k, room.scene.stage.add(this.meshes[k] || this.meshes[k.slice(0, -1)])])); this.q = is.poses.stand(); this.t = (is.seedOf(a.id) % 100) / 10; this.at = null; this.path = []; this.up = 0 }
  /** Sends the person somewhere: around the furniture first, then onto the seat. */
  go(spot, by = []) { this.spot = spot; const start = this.at ? this.seated ? [...this.seated] : [this.at[0], this.at[1]] : null, end = spot.from || [spot.x, spot.z]; if (!start || calm() || this.room.scene.stage.rest > 100) { this.at = [spot.x, spot.z]; this.ry = spot.ry; this.path = []; this.seated = spot.from || null; this.sat = !!spot.seat; this.snap = true; return } let from = start; this.path = []; if (this.seated && hypot(this.at[0] - start[0], this.at[1] - start[1]) > .05) this.path.push(start); for (const p of [...by, end]) { this.path.push(...way(from, p, this.room.shut, this.room.L.W, this.room.L.D).slice(1)); from = p } if (spot.from) this.path.push([spot.x, spot.z]); this.seated = null; this.sat = false }
  step(dt) {
    this.t += dt; const a = this.agent, walking = this.path.length > 0; if (walking) { const [x, z] = this.path[0], dx = x - this.at[0], dz = z - this.at[1], l = hypot(dx, dz), v = 1.55 * dt; if (l <= v) { this.at = [x, z]; this.path.shift(); if (!this.path.length) { this.seated = this.spot.from || null; this.sat = !!this.spot.seat; this.carry = false } } else { this.at = [this.at[0] + dx / l * v, this.at[1] + dz / l * v]; this.ry = swing(this.ry, Math.atan2(dx, dz), 1 - Math.exp(-dt * 11)) } } else this.ry = swing(this.ry, this.spot.ry, 1 - Math.exp(-dt * 7))
    const t = this.t, w = sin(t * 9.5), still = calm(), q = walking || !this.sat ? is.poses.stand() : is.poses.sit()
    if (walking) Object.assign(q, { lift: abs(cos(t * 9.5)) * .022, lean: .06, hl: -w * .62, hr: w * .62, kl: max(0, sin(t * 9.5 + 1.5)) * .85, kr: max(0, sin(t * 9.5 + 1.5 + PI)) * .85, al: this.carry ? -.75 : w * .6, ar: this.carry ? -.75 : -w * .6, el: this.carry ? -.75 : -.45, er: this.carry ? -.75 : -.45 })
    else { const breath = still ? 0 : sin(t * 1.7) * .006, turn = still ? 0 : sin(t * .37) * .5 + sin(t * .91) * .3; q.lift = (this.sat ? this.spot.seat / BIG + .06 - .47 : 0) + breath; q.hy = turn * .35
      if (this.spot.pic) { q.al = q.ar = -.72; q.el = q.er = -.82; q.ol = q.or = -.12; q.hy = .32 + turn * .12; q.hx = .12; if (a.state === 'work' && !still) { q.el += sin(t * 17) * .09; q.er += sin(t * 14 + 2) * .09; q.hx += sin(t * 2.1) * .04 } if (a.doing === 'stuck') { q.hx = .45; q.lean = .12; q.ar = -1.5; q.er = -1.7 } }
      else if (a.doing === 'ask') { q.ar = -2.75; q.er = -.25; q.or = .3 + (still ? 0 : sin(t * 7) * .22); q.hy = .1; q.hx = -.06 }
      else if (a.doing === 'read' || a.doing === 'research') { q.al = q.ar = -.62; q.el = q.er = -1.05; q.ol = q.or = -.18; q.hx = .28; q.hy = turn * .12 } else if (a.doing === 'check') { q.ar = -.5; q.er = -1.9; q.or = -.3; q.al = -.35; q.el = -1.2; q.ol = -.45; q.hx = -.1; q.hy = turn * .25 } else if (a.doing === 'think') { q.ar = -1.5 + (still ? 0 : sin(t * 1.2) * .12); q.er = -.5; q.hx = -.05 } else if (a.doing === 'tool') { q.al = -.75 + (still ? 0 : sin(t * 5) * .1); q.ar = -.75 + (still ? 0 : cos(t * 5) * .1); q.el = q.er = -.65; q.hx = .22 } else if (this.sat) { q.lean = -.12; q.al = q.ar = -.22; q.el = q.er = -.55 } else { q.ar = -.55; q.er = -1.35; q.or = -.15 } }
    const k = this.snap ? 1 : 1 - Math.exp(-dt * (walking ? 18 : 8)); this.snap = false; for (const n in q) this.q[n] = near(this.q[n], q[n], k)
    const m = all(this.room.place, move(this.at[0], 0, this.at[1]), turnY(this.ry), is.size(BIG)), j = is.joints(m, this.q); for (const n in this.parts) this.parts[n].m = j[n]
    this.head = [m[12], m[13] + (1.24 + this.q.lift) * BIG, m[14]]; const book = !walking && ['read', 'research'].includes(a.doing) && !this.spot.pic; this.hold(this.carry || book, this.carry ? 'card' : 'book', all(m, move(0, this.carry ? .72 : .78, .33), is.tilt(this.carry ? -.1 : .75)))
    return walking || a.state === 'work' || a.doing === 'ask'
  }
  hold(on, kind, m) { const s = this.room.scene; if (this.thing && (!on || this.held !== kind)) { s.stage.drop(this.thing); if (this.face) s.stage.drop(this.face); this.thing = this.face = null } if (!on) return; if (!this.thing) { this.held = kind; this.thing = s.stage.add(s.props[kind]); if (kind === 'card' && this.agent.result) this.face = s.stage.add(s.props.quad, m, { kind: 1, pic: s.stage.image(`/shots/${encodeURIComponent(this.agent.result)}.png`), shadow: false }) } this.thing.m = m; if (this.face) this.face.m = all(m, move(0, .014, .016), is.size(.4)) }
  gone() { for (const t of Object.values(this.parts)) this.room.scene.stage.drop(t); this.hold(false); this.tag?.remove() }
}

class Room {
  constructor(scene, b, kind, seats) { this.scene = scene; this.id = b.id; this.people = new Map(); this.L = plan(kind, seats); this.place = move(0, 0, 0); const st = scene.stage
    // All rooms with the same floor plan share one set of GPU buffers.
    const key = [kind, this.L.seats, scene.night].join()
    if (!scene.roomsBuilt.has(key)) {
      const {shape,glass,...made} = build(this.L, scene.night)
      scene.roomsBuilt.set(key, {...made, solid:st.mesh(shape), glass:st.mesh(glass)})
    }
    this.made = scene.roomsBuilt.get(key)
    this.shut = this.made.shut
    this.solid = this.made.solid
    this.glass = this.made.glass
    this.things = [this.base = st.add(this.solid), this.panes = st.add(this.glass, undefined, { shadow: false, alpha: scene.night ? .5 : .2 })]; this.wide = this.made.screens.map(m => ({ m, t: st.add(scene.props.quad, m, { kind: 1, shadow: false, show: false }) })); this.pcs = this.made.seats.map(s => ({ m: s.pic, t: st.add(scene.props.quad, s.pic, { kind: 1, shadow: false, show: false }) })); this.sign = kind === 'pod' ? el('button', { type: 'button', class: 'of-n', onclick: () => scene.x.go(b.id) }) : null; if (this.sign) { this.sign.dataset.target = 'room:'+b.id; scene.signs.append(this.sign) } }
  put(x, z) { this.place = move(x, 0, z); this.base.m = this.panes.m = this.place; this.wide.forEach(w => { w.t.m = all(this.place, w.m, is.size(this.L.kind === 'full' ? 2.45 : this.L.kind === 'slim' ? 2.3 : 1.72)) }); this.pcs.forEach(p => { p.t.m = all(this.place, p.m, is.size(.735)) }) }
  corners() { const { W, D } = this.L, H = this.made.H, x = this.place[12], z = this.place[14], o = []; for (const a of [-W / 2 - .2, W / 2 + .12]) for (const b of [-D / 2 - .2, D / 2 + .12]) { o.push([x + a, -.36, z + b]); if (a < 0 || b < 0) o.push([x + a, H, z + b]) } return o }
  show(slot, shot) { shot ||= null; if (slot.shot === shot) return; slot.shot = shot; slot.t.pic = this.scene.idle; slot.t.show = true; if (shot) { const p = this.scene.stage.image(`/shots/${encodeURIComponent(shot)}.png`, p => { if (slot.shot === shot) slot.t.pic = p }); if (p.tex) slot.t.pic = p } }
  update(b) {
    this.b = b; const x = this.scene.x, team = agentsOf(b, x.boards).slice(0, this.L.kind === 'pod' ? 4 : 8), used = {}; this.show(this.wide[0], shotOf(b)); for (const [id, p] of this.people) if (!team.some(a => a.id === id)) { p.gone(); this.people.delete(id) }
    const cast = castOf(b,x.boards)
    team.forEach((a, i) => {
      a.actor = cast(a.id)
      let p = this.people.get(a.id)
      const fresh = !p
      if (!p) {
        p = new Worker(this, a)
        this.people.set(a.id,p)
        p.tag = el('button', { type:'button', class:'of-p', onclick: () => this.scene.x.go(p.agent.board || p.agent.main,'canvas') },
          face(a.actor,22), el('span', {}, el('b'), el('small')))
        this.scene.signs.append(p.tag)
      } else if (p.agent.actor.id !== a.actor.id || lookOf(p.agent.actor) !== lookOf(a.actor)) {
        p.look = outfit(a.actor)
        p.meshes = this.scene.bodies(p.look)
        for (const k in p.parts) p.parts[k].mesh = p.meshes[k] || p.meshes[k.slice(0,-1)]
        p.tag.firstChild.replaceWith(face(a.actor,22))
      }
      const state = a.helper?.state
      p.agent = a
      p.tag.dataset.target = a.board || a.id; p.tag.dataset.flow = a.id
      p.name = a.actor.name
      let where = placeOf(a.doing), list = where === 'desk' ? null : this.L.spots[where]; const n = used[where] || 0; let spot = list?.[n]; if (!spot) { where = 'desk'; spot = this.made.seats[i] } else used[where] = n + 1; if (!spot) return; const key = where + (where === 'desk' ? i : n), joins = !fresh && state !== p.state && (state === 'join' || (state === 'in' && p.state !== 'join')); p.state = state
      if (p.key !== key || joins) { p.key = key; const by = joins ? [[this.L.spots.screen[1].x, this.L.spots.screen[1].z]] : []; p.carry = joins && !!a.result; p.go(spot, by) } if (this.pcs[i]) this.show(this.pcs[i], a.shot || a.result)
      const status = a.lead && b.status === 'stopped' ? 'Stopped' : a.line || doings[a.doing]
      if (p.tag.dataset.state !== a.state) {
        p.tag.dataset.state = a.state
        p.tag.className = 'of-p is-' + a.state
      }
      p.tag.title = [p.name, status, a.ai].filter(Boolean).join(' · '); const [name, line] = p.tag.querySelectorAll('b,small'); if (name.textContent !== p.name) name.textContent = p.name; if (line.textContent !== status) line.textContent = status; const by = p.tag.querySelector('.ai') || line.parentNode.appendChild(el('small', { class: 'ai' })); if (by.textContent !== a.ai) { by.textContent = a.ai; by.hidden = !a.ai } p.tag.setAttribute('aria-label', `${p.name}: ${status}. Open`)
    }); this.pcs.forEach((p, i) => { if (i >= team.length) this.show(p, null) })
    if (this.sign) { const team = agentsOf(b, this.scene.x.boards), on = b.asks?.length || team.some(a => a.state === 'ask') ? 'ask' : b.status === 'working' || (b.team || []).some(h => ['start', 'run', 'join', 'mix'].includes(h.state)) ? 'work' : b.status === 'failed' || team.some(a => a.state === 'stuck') ? 'stuck' : b.status === 'stopped' ? 'stopped' : 'done', key = [b.title, on].join(); if (this.sign.dataset.k !== key) { this.sign.dataset.k = key; this.sign.title = b.title; this.sign.className = 'of-n is-' + on; this.sign.replaceChildren(el('i'), el('b', {}, b.title || 'New project'), el('small', {}, { ask: 'Needs you', work: 'Working', stuck: 'Needs a hand', stopped: 'Stopped', done: b.turns?.length ? 'Finished' : 'Not started' }[on])) } }
  }
  gone() { for (const p of this.people.values()) p.gone(); const s = this.scene.stage; [...this.things, ...this.wide.map(w => w.t), ...this.pcs.map(p => p.t)].forEach(t => s.drop(t)); this.sign?.remove() }
}

/** The whole view: one room for a canvas, or a small one for every project. */
class Scene {
  open(root, x) {
    this.x = x; this.root = root; this.night = x.dark; this.rooms = new Map(); this.roomsBuilt = new Map(); this.cache = new Map(); this.canvas = el('canvas', { 'aria-hidden': 'true' }); this.signs = el('div', { class: 'of-s' }); this.back = el('button', { type: 'button', class: 'btn of-back', hidden: true, onclick: () => { this.home(); this.wake() } }, 'Reset the view'); this.more = el('p', { class: 'of-m' }); this.tall = el('div', { class: 'of-t' }, this.canvas, this.signs); this.box = el('div', { class: 'of' }, this.tall, this.more); root.append(this.box, this.back)
    const st = this.stage = new Stage(this.canvas), q = new Shape().picture(1, .625), book = new Shape(), card = new Shape(); for (const k of [-1, 1]) book.at(k * .085, 0, 0, s => { s.box(.17, .025, .24, P.red, .006, 1); s.at(0, .012, 0, s => s.box(.155, .02, .22, '#fffaf0', .006, 1)) }, { rz: k * .22 }); card.box(.44, .29, .025, P.white, .01); this.props = { quad: st.mesh(q), book: st.mesh(book), card: st.mesh(card) }; const c = Object.assign(document.createElement('canvas'), { width: 256, height: 160 }), k = c.getContext('2d'); k.fillStyle = '#26292d'; k.fillRect(0, 0, 256, 160); k.translate(128, 80); k.rotate(-.14); k.fillStyle = '#fff'; k.beginPath(); k.roundRect(-42, -32, 84, 64, 14); k.fill(); k.fillStyle = '#17181a'; for (const x of [-11, 15]) { k.beginPath(); k.roundRect(x, -17, 12, 26, 6); k.fill() } this.idle = st.image(c); const under = new Shape(); under.add([[-1, 0, -1, 0, 1, 0, 0, 0], [1, 0, -1, 0, 1, 0, 1, 0], [1, 0, 1, 0, 1, 0, 1, 1], [-1, 0, 1, 0, 1, 0, 0, 1]], [0, 1, 2, 0, 2, 3], '#000000'); this.floor = st.add(st.mesh(under), undefined, { kind: 2, shadow: false })
    Object.assign(st.light, this.night ? { sunColor: [.3, .4, .66], sky: [.17, .2, .3], earth: [.13, .115, .12], lampColor: [2.5, 1.6, .8], floor: .5 } : { sunColor: [1.62, 1.44, 1.16], sky: [.6, .63, .68], earth: [.46, .42, .38], floor: .2 }); const v = [-.72, .95, .5], l = hypot(...v); st.light.toSun = v.map(n => n / l)
    this.canvas.tabIndex = x.b ? 0 : -1
    if (x.b) {
      this.canvas.removeAttribute('aria-hidden')
      this.canvas.setAttribute('aria-label','Office. Arrow keys turn, plus and minus zoom, zero resets. Enter opens the picture.')
      this.canvas.onkeydown = e => {
        const k = this.stage.cam
        if (e.key === '0' || e.key === 'Escape') this.home()
        else if (e.key === 'Enter') {
          const shot = shotOf(this.x.b)
          if (shot) this.x.see([{shot,name:this.x.b.title}],0,this.x.b.title)
        } else {
          if (e.key === '+' || e.key === '=') k.far = max(7,k.far*.9)
          else if (e.key === '-') k.far = min(60,k.far*1.1)
          else if (/^Arrow(Left|Right)$/.test(e.key)) k.yaw = min(1.38,max(.16,k.yaw+(e.key==='ArrowLeft'?-.1:.1)))
          else if (/^Arrow(Up|Down)$/.test(e.key)) k.pitch = min(1.25,max(.22,k.pitch+(e.key==='ArrowUp'?.1:-.1)))
          else return
          this.back.hidden = false
        }
        e.stopPropagation()
        e.preventDefault()
        this.wake()
      }
    }
    this.eye = new ResizeObserver(() => { this.arrange(); this.wake() }); this.eye.observe(root); this.hands(); this.update(x)
  }
  bodies(l) { const k = JSON.stringify(l); let m = this.cache.get(k); if (!m) { const p = is.person(l); m = Object.fromEntries(Object.entries(p).map(([n, s]) => [n, this.stage.mesh(s)])); this.cache.set(k, m) } return m }
  update(x) {
    const focused = this.signs.contains(document.activeElement) && document.activeElement.dataset.target
    this.x = x; if (this.night !== x.dark && this.stage) { /* the theme changed: the room is built again for the other light */ for (const r of this.rooms.values()) r.gone(); this.rooms.clear(); this.night = x.dark; Object.assign(this.stage.light, this.night ? { sunColor: [.3, .4, .66], sky: [.17, .2, .3], earth: [.13, .115, .12], lampColor: [2.5, 1.6, .8], floor: .5 } : { sunColor: [1.62, 1.44, 1.16], sky: [.6, .63, .68], earth: [.46, .42, .38], lampColor: [0, 0, 0], floor: .2 }) }
    const slim = this.root.clientWidth < 620, shown = x.b ? [x.b] : projects(x.list, x.boards, slim ? 6 : 12); let fresh = this.slim !== slim; this.slim = slim
    for (const [id, r] of this.rooms) if (!shown.some(b => b.id === id)) { r.gone(); this.rooms.delete(id); fresh = true }
    for (const b of shown) { const seats = agentsOf(b, x.boards).length, kind = x.b ? slim ? 'slim' : 'full' : 'pod'; let r = this.rooms.get(b.id); if (r && (r.L.kind !== kind || (seats > r.L.seats && r.L.seats < (kind === 'pod' ? 4 : 8)))) { r.gone(); this.rooms.delete(b.id); r = null } if (!r) { r = new Room(this, b, kind, seats); this.rooms.set(b.id, r); fresh = true } r.update(b) }
    const shots = new Set(), bodies = new Set(), rooms = new Set()
    for (const r of this.rooms.values()) {
      rooms.add(r.made)
      for (const slot of [...r.pcs,...r.wide]) if (slot.shot) shots.add('/shots/'+encodeURIComponent(slot.shot)+'.png')
      for (const p of r.people.values()) {
        bodies.add(p.meshes)
        if (p.face && p.agent.result) shots.add('/shots/'+encodeURIComponent(p.agent.result)+'.png')
      }
    }
    this.stage.retain(shots)
    for (const [key,m] of this.cache) if (!bodies.has(m)) {
      Object.values(m).forEach(mesh=>this.stage.free(mesh))
      this.cache.delete(key)
    }
    for (const [key,m] of this.roomsBuilt) if (!rooms.has(m)) {
      this.stage.free(m.solid)
      this.stage.free(m.glass)
      this.roomsBuilt.delete(key)
    }
    if (focused && !this.signs.contains(document.activeElement)) {
      Array.from(this.signs.children).find(node=>node.dataset.target===focused)?.focus({preventScroll:true})
    }
    this.tall.hidden = !shown.length
    this.tall.classList.toggle('pods', !x.b)
    this.canvas.style.touchAction = x.b ? 'none' : 'pan-y'
    const text = !shown.length ? 'No projects yet' : x.list.length > shown.length ? `and ${x.list.length - shown.length} more under Projects` : ''; if (this.more.textContent !== text) this.more.textContent = text; if (fresh) this.arrange(); this.wake(fresh)
  }
  arrange() {
    const w = this.root.clientWidth, h = this.root.clientHeight, n = this.rooms.size, list = [...this.rooms.values()]; if (!w || !h || !n) return; if (this.slim !== (w < 620)) return this.update(this.x); const one = !!this.x.b, cols = one ? 1 : this.slim ? 1 : min(n, w / h > 2.1 ? 4 : 3, max(2, Math.ceil(Math.sqrt(n * w / h / 1.35)))), rows = Math.ceil(n / cols); this.tall.style.height = one ? '100%' : max(h - (this.more.textContent ? 34 : 0), rows * (this.slim ? 290 : 300)) + 'px'
    // The small rooms stand in rows across the screen, seen from the same corner.
    const yaw = one && this.slim ? .4 : .68; list.forEach((r, i) => { const c = i % cols, k = Math.floor(i / cols), in_row = min(cols, n - k * cols), a = (c - (in_row - 1) / 2) * 7.1, d = (k - (rows - 1) / 2) * 10.4; one ? r.put(0, 0) : r.put(a * cos(yaw) + d * sin(yaw), -a * sin(yaw) + d * cos(yaw)) }); this.spots = list.flatMap(r => r.corners()); const xs = this.spots.map(p => p[0]), zs = this.spots.map(p => p[2]), R = max(hypot(max(...xs) - min(...xs), max(...zs) - min(...zs)) / 2 + 1, 5); this.stage.reach = R; this.stage.centre = [(max(...xs) + min(...xs)) / 2, 0, (max(...zs) + min(...zs)) / 2]; this.stage.light.lamps = this.night ? list.flatMap(r => r.made.lamps.slice(0, one ? 9 : 1).map(([x, y, z, d]) => [x + r.place[12], y, z + r.place[14], d])) : []; this.floor.m = all(move(this.stage.centre[0], -.37, this.stage.centre[2]), is.size(R * 1.5, 1, R * 1.5)); this.yaw = yaw; if (this.back.hidden) this.home()
  }
  home() { const c = this.stage.cam, one = !!this.x.b; c.fov = one ? .32 : .12; c.yaw = this.yaw; c.pitch = one ? this.slim ? .86 : .56 : .6; c.at = [0, 0, 0]; this.fitted = this.stage.fit(this.spots, { l: 18, r: 18, t: one ? 30 : 46, b: one ? 14 : 24 }); this.back.hidden = true }
  /** Drag to look around, pinch or scroll to come closer. */
  hands() {
    const c = this.canvas, on = new Map(); let moved = 0, gap = 0; const change = () => { this.back.hidden = false; this.wake() }
    c.onpointerdown = e => { on.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (this.x.b) c.setPointerCapture(e.pointerId) }; c.onpointerup = c.onpointercancel = e => { on.delete(e.pointerId); gap = 0; if (e.type === 'pointerup' && moved < 6) this.pick(e) }
    c.onpointermove = e => { const p = on.get(e.pointerId); if (!p) { c.style.cursor = this.under(e) ? 'pointer' : this.x.b ? 'grab' : ''; return } const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += abs(dx) + abs(dy); on.set(e.pointerId, [e.clientX, e.clientY]); if (!this.x.b || moved < 6) return; const k = this.stage.cam; if (on.size === 2) { const [a, b] = [...on.values()], g = hypot(a[0] - b[0], a[1] - b[1]); if (gap) k.far = min(60, max(7, k.far * gap / g)); gap = g } else if (e.buttons === 2 || e.shiftKey) { const s = 2 * Math.tan(k.fov / 2) * k.far / c.clientHeight; k.at = [k.at[0] - (dx * cos(k.yaw) + dy * sin(k.yaw)) * s, k.at[1], k.at[2] + (dx * sin(k.yaw) - dy * cos(k.yaw)) * s] } else { k.yaw = min(1.38, max(.16, k.yaw - dx * .006)); k.pitch = min(1.25, max(.22, k.pitch + dy * .005)) } change() }
    c.oncontextmenu = e => this.x.b && e.preventDefault(); c.addEventListener('wheel', e => { if (!this.x.b) return; e.preventDefault(); const k = this.stage.cam, was = k.far; k.far = min(60, max(7, k.far * Math.exp(e.deltaY * .0012))); const r = c.getBoundingClientRect(), s = 2 * Math.tan(k.fov / 2) * (was - k.far) / c.clientHeight, dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2; k.at = [k.at[0] + (dx * cos(k.yaw) + dy * sin(k.yaw) / sin(k.pitch)) * s, k.at[1], k.at[2] + (-dx * sin(k.yaw) + dy * cos(k.yaw) / sin(k.pitch)) * s]; change() }, { passive: false })
  }
  under(e) { const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, per = this.canvas.clientHeight / (2 * Math.tan(this.stage.cam.fov / 2) * this.stage.cam.far); let best = null, d = .42 * per; const hit = (p, s, go) => { const q = this.stage.spot(p), l = hypot(q[0] - x, q[1] - y) / s; if (l < d) { d = l; best = go } }; for (const room of this.rooms.values()) { for (const p of room.people.values()) if (p.head) hit([p.head[0], p.head[1] - .45, p.head[2]], 1, () => this.x.go(p.agent.board || p.agent.main)); for (const w of [...room.wide, ...room.pcs]) if (w.shot) { const big = room.wide.includes(w), m = w.t.m; hit([m[12], m[13] + (big ? .75 : .23), m[14]], big ? 2.2 : .8, () => room.L.kind === 'pod' ? this.x.go(room.id) : this.x.see([{ shot: w.shot, name: big ? 'The result so far' : 'On this screen' }], 0, room.b.title)) } } return best }
  pick(e) { this.under(e)?.() }
  tags() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    const boxes = [], clamp = (value,lo,hi) => max(lo,min(hi,value))
    for (const r of this.rooms.values()) {
      if (r.sign) {
        const { W, D } = r.L
        const [x,y] = this.stage.spot([r.place[12]-W/2,r.made.H,r.place[14]-D/2])
        const [right] = this.stage.spot([r.place[12]+W/2,r.made.H,r.place[14]-D/2])
        r.sign.style.maxWidth = max(142,abs(right-x)*1.65)+'px'
        boxes.push({node:r.sign,x,y:y-6})
      }
      for (const p of r.people.values()) {
        if (!p.head) continue
        p.tag.hidden = false
        const [x,y] = this.stage.spot(p.head)
        p.tag.classList.toggle('quiet',!!r.sign || this.slim || r.people.size > 3 || p.agent.state === 'done' || p.agent.state === 'rest')
        boxes.push({node:p.tag,x,y:y-5})
      }
    }
    for (const box of boxes) {
      box.w = box.node.offsetWidth
      box.h = box.node.offsetHeight
    }
    boxes.sort((a,b)=>a.y-b.y)
    const placed = []
    if (!this.back.hidden) placed.push({x:this.back.offsetLeft,y:this.back.offsetTop,w:this.back.offsetWidth,h:this.back.offsetHeight})
    for (const b of boxes) {
      const left = clamp(b.x-b.w/2,6,w-b.w-6), top = clamp(b.y-b.h,6,h-b.h-6)
      // Pick the closest free place, including below a neighbour near the top edge.
      let best = Infinity, x = left, y = top
      for (const u of [left,...placed.flatMap(o=>[o.x-b.w-6,o.x+o.w+6])]) {
        if (u < 5 || u+b.w > w-5) continue
        for (const v of [top,...placed.flatMap(o=>[o.y-b.h-6,o.y+o.h+6])]) {
          if (v < 5 || v+b.h > h-5) continue
          const d = abs(left-u)+abs(top-v)
          if (d >= best || placed.some(o=>u<o.x+o.w+5 && u+b.w+5>o.x && v<o.y+o.h+5 && v+b.h+5>o.y)) continue
          best = d; x = u; y = v
        }
        if (!best) break
      }
      placed.push({x,y,w:b.w,h:b.h})
      b.node.style.transform = 'translate('+Math.round(x)+'px,'+Math.round(y)+'px)'
    }
  }
  wake(now = true) { if (this.over || document.hidden || !this.rooms.size) return; this.until = max(this.until || 0, performance.now() + 900); if (now) this.hurry = this.until; if (!this.going) { this.going = true; this.then = performance.now(); this.onScreen = false; this.ask = requestAnimationFrame(t => this.frame(t)) } }
  frame(t) {
    if (this.over || document.hidden || !this.rooms.size) { this.going = false; return } const busy = this.busy || t < this.until, wait = this.stage.rest > 30 ? this.stage.rest : this.fast || t < this.hurry ? 0 : 30; if (this.onScreen && t - this.then < wait) { this.ask = requestAnimationFrame(t => this.frame(t)); return } this.onScreen = true; if (!wait && this.on) this.stage.feel(t - this.then); this.on = !wait; const dt = min(wait > 100 ? .6 : .05, (t - this.then) / 1000); this.then = t; this.busy = this.fast = false; for (const r of this.rooms.values()) for (const p of r.people.values()) if (p.spot) { if (p.step(dt)) this.busy = true; if (p.path.length) this.fast = true }
    try { this.stage.draw(); this.tags() } catch { this.failure(); return } if ((busy || this.busy) && !calm()) this.ask = requestAnimationFrame(t => this.frame(t)); else this.going = false
  }
  close() { this.over = true; cancelAnimationFrame(this.ask); this.eye?.disconnect(); this.stage?.close(); this.box?.remove(); this.back?.remove() }
}

/** Without 3D graphics: the same people as a plain list. */
function simple(root, x) {
  const list = el('div', {class:'of-l'}), kept = new Map()
  root.append(list)
  function update(next) {
    x = next
    const keep = new Set()
    for (const b of x.list) {
      const cast = castOf(b,x.boards)
      for (const a of agentsOf(b,x.boards)) {
        const actor = cast(a.id), key = JSON.stringify([b.id,a.id])
        const node = kept.get(key) || el('button',{onclick:()=>x.go(node.board,'canvas')})
        node.board = a.board || b.id
        const title = x.b ? actor.name : b.title + ' · ' + actor.name
        const sig = JSON.stringify([title,actor,a.line,a.state,a.ai])
        if (node.sig !== sig) {
          node.sig = sig
          node.className = 'of-p is-'+a.state
          node.title = title
          node.replaceChildren(face(actor,30),el('span',{},el('b',{},title),el('small',{},a.line || doings[a.doing]),a.ai && el('small',{class:'ai',title:'Runs on '+a.ai},a.ai)))
        }
        if (!kept.has(key)) list.append(node)
        kept.set(key,node)
        keep.add(key)
      }
    }
    for (const [key,node] of kept) if (!keep.has(key)) { node.remove(); kept.delete(key) }
    if (!keep.size) list.textContent = 'No projects yet'
    else if (list.firstChild?.nodeType === 3) list.firstChild.remove()
  }
  update(x)
  return {update,close(){list.remove()}}
}
export default { id: 'office', name: 'Office', scope: 'both', hint: 'Watch your agents walk around and work', icon: 'people', open: (root, x) => safely(root, x, Scene, simple) }
