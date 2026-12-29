// Where everything on the canvas goes. Plain numbers in, plain numbers out, so it can be checked without a screen.
// Pictures a program was only tested with are left out, unless pictures are what was asked for.
const code = /\.(py|go|rs|rb|java|kt|c|cpp|cs|sh|lua|swift)$/i, pic = /\.(png|jpe?g|webp|gif|avif|bmp|tiff?)$/i
import { broke, checksOf, isSite, madeFiles, research, story } from './plain.js'
export const W = { desktop: 680, phone: 260 }, GAP = 48, SIDE = 400, TALK = 640, SOLO = { w: 640, h: 560 }, HEAD = 58 // HEAD: the name on top of a helper's picture
/** Sizes for a board of pictures: a tidy grid when open, a fanned stack when folded. */
export function boardSize(n, open) {
  if (!open) return { w: 330, h: 218, at: i => ({ x: 22 + Math.min(i, 3) * 44, y: 76 + (i % 2) * 5, w: 150, h: 104, r: [-5, -1.5, 2, 5][Math.min(i, 3)], show: i < 4 }) }
  const cols = Math.min(n, n > 16 ? 6 : n === 5 || n === 6 ? 3 : 4), w = [0, 460, 340, 290][n] || (cols === 3 ? 290 : 240), h = Math.round(w * .66), top = 72
  return { w: 32 + cols * w + (cols - 1) * 16, h: top + Math.ceil(n / cols) * (h + 42) + 4, at: i => ({ x: 16 + i % cols * (w + 16), y: top + (i / cols | 0) * (h + 42), w, h, r: 0, show: true }) }
}
/** How big a screen is drawn on the canvas. A very long page shows its first part until you open it. */
export function sizeOf(f, open = false) { const w = W[f.view] || W.desktop, full = w * f.h / f.w, cap = w * (f.view === 'phone' ? 2.7 : 1.7), long = full > cap * 1.2; return { w, full, long, shut: long && !open, h: long && !open ? cap : full } }
const ranIt = /(?:^|[|;&\n]\s*)(?:timeout\s+\S+\s+)?(?:\w+=\S+\s+)*(?:(?:[\w.~-]*\/)*(?:python3?|node|deno|bun|ruby|php|perl|bash|sh|go run|cargo run|java|lua)\s+(?:-u\s+)?(?!-|<<)|\.\/)[\w./-]*[\w-]\.\w+/
/** Programs Easelbot can start for you. */
export const runs = p => /\.(py|[mc]?js|ts|rb|sh|lua|php|pl|go)$/i.test(p || '')
/** Files that only check the others are never the thing to start. */
export const isTest = p => /(^|\/)(tests?|spec|__tests__)\/|(^|\/)test_[^/]*$|[._-](test|spec)\.\w+$/i.test(p || '')
export const mainOf = files => { const all = files.filter(runs), l = all.filter(f => !isTest(f)); return l.findLast(f => /(^|\/)(main|app|index|cli|server|game)\.\w+$/i.test(f)) || l.at(-1) || all.at(-1) }
/** What each ask holds, before anything has a place. `open(key, normally)` says what is folded. */
export function plan(b, open = (_, normal) => normal, helpers = []) {
  const turns = b.turns.filter(t => !t.gone), now = turns.findLast(t => !t.undone) || turns.at(-1), at = turns.indexOf(now)
  const all = turns.map((t, i) => {
    const last = i === turns.length - 1, busy = last && b.status === 'working', trail = t.trail || [], frames = b.frames.filter(f => f.turn === t.id), isOpen = open('turn:' + t.id, t === now)
    const found = research(trail), boards = found.map((d, n) => { const key = 'board:' + d.id; return { ...d, key, busy: busy && (d.busy || (b.live?.at === 'card' && d.cards.includes(b.live.card))), mulling: !d.busy, open: open(key, last && n >= found.length - 2) } })
    const wrote = trail.filter(c => c.kind === 'file' && c.op !== 'read' && !c.path.startsWith('..') && !c.path.startsWith('/')), runs = frames.length ? [] : trail.filter(c => c.kind === 'run' && c.state !== 'busy' && c.out?.trim() && !checksOf(c) && (c.screen?.length || t.shell || ranIt.test(c.command || ''))), wroteAt = trail.findLastIndex(c => wrote.includes(c)), ran = runs.findLast(c => trail.indexOf(c) > wroteAt && !broke(c)) || runs.at(-1), tested = frames.length || t.shell ? null : trail.findLast(c => c.kind === 'run' && c.state !== 'busy' && checksOf(c)), shown = !frames.length && trail.findLast(c => c.screen?.length)
    const all = madeFiles([...(t.files || []), ...wrote.map(c => c.path)], frames.length > 0 || [...(t.files || []), ...wrote.map(c => c.path)].some(f => /\.html?$/.test(f))).slice(-24), tool = all.some(f => code.test(f)) && !/\b(pictures?|images?|photos?|logo|icon|draw|art|poster)\b/i.test((t.text || '').replace(/\b(app|tool|program|script)\b[\s\S]*/i, '')), paths = (tool ? all.filter(f => !pic.test(f)) : all).slice(-6).sort((a, b) => /\.(xls[xm]|csv|tsv|pdf|docx?)$/i.test(b) - /\.(xls[xm]|csv|tsv|pdf|docx?)$/i.test(a))
    const made = paths.map(path => ({ key: `made:${t.id}:${path}`, path, name: path.split('/').pop(), icon: /\.(csv|tsv|xls[xm])$/i.test(path) ? 'table' : /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(path) ? 'image' : 'file', ...(w => ({ at: w?.at || t.took || 0, fresh: busy && w?.text, first: w && !w.times, now: busy && !!w && w.at === Math.max(...wrote.map(c => c.at || 0)) }))(wrote.findLast(c => c.path === path)) })); if (shown) made.unshift({ key: `made:${t.id}:screen`, name: 'How it looks when it runs', icon: 'term', print: shown.out, screen: shown.screen, card: shown, at: shown.at }); else if (ran) made.push({ key: `made:${t.id}:out`, name: t.shell ? 'What it printed' : 'What it prints when it runs', icon: 'term', print: ran.out, card: ran, at: ran.at }); if (tested) made.push({ key: `made:${t.id}:tests`, name: 'What it checked', icon: 'check', print: tested.out, checks: checksOf(tested), card: tested, at: tested.at })
    const sizes = new Map(frames.map(f => { const z = sizeOf(f), past = b.notes.some(n => n.frame === f.id && (n.box.y + n.box.h) / f.w * z.w > z.h - 60); return [f.id, sizeOf(f, open('long:' + f.id, past || open('long:*', false)))] }))
    const hunts = trail.filter(c => c.kind === 'web'), sites = t.sites || [], finds = (hunts.length || sites.length) && { id: 'finds:' + t.id, key: 'app:finds:' + t.id, finds: true, cards: hunts.map(c => c.id), w: 660, state: busy && hunts.at(-1)?.state === 'busy' ? 'busy' : hunts.length && hunts.every(c => c.state === 'failed') && !sites.length ? 'failed' : 'ok', asks: [...new Set(hunts.filter(c => !/^https?:/.test(c.title)).map(c => c.title))], sites, open: open('app:finds:' + t.id, true) }
    const parts = t === now && !t.undone ? helpers.map(h => ({ ...h, key: 'part:' + h.id, w: h.view === 'phone' ? 180 : 440, h: HEAD + (h.view === 'phone' ? 390 : 275) })).sort((a, b) => b.w - a.w) : []
    const r = { t, last, sizes, busy, open: isOpen, steps: story(trail, b.dir), boards, frames, made, parts, apps: [...(finds ? [finds] : []), ...trail.filter(c => c.app).map((c, n, l) => ({ ...c, key: 'app:' + c.id, w: appWidth(c), open: open('app:' + c.id, n >= l.length - 6) }))], pages: trail.filter((c, _, l) => isSite(c) && !(c.search && (sites.length || l.some(x => isSite(x) && !x.search)))).sort((a, b) => !!b.note - !!a.note), items: (b.items || []).filter(x => x.turn === t.id || (last && !turns.some(y => y.id === x.turn))), web: busy && b.live?.at === 'browser' }
    r.pics = boards.reduce((n, d) => n + d.pics.length, 0) + r.pages.length + r.apps.reduce((n, c) => n + (c.finds ? c.sites.filter(s => s.shot).length : c.seen?.length || 0), 0); const f = frames.at(-1); r.cover = f ? f.shot || f.id : boards.at(-1)?.pics[0]?.shot || r.pages[0]?.shot || sites.find(s => s.shot)?.shot || t.gave?.find(p => p.shot)?.shot
    r.panels = r.items.filter(x => x.panel); r.slot = !parts.length && !frames.length && !r.web && !made.length && !r.panels.length && !r.apps.length && (busy ? !boards.length : last && b.needsDev && 'dev'); r.col = !!(t.gave?.length || t.reply || (last && !busy && (b.error || b.shotError)) || r.steps.length || t.added?.length || t.todo?.length); r.lone = r.made.length === 1 && !frames.length && !r.made[0].screen; r.talk = !busy && !frames.length && !made.length && !r.panels.length && !r.apps.length && !r.pages.length && !boards.length; return r
  })
  // Only the newest request is on the canvas. What came before waits behind one button, and is never thrown away.
  const past = open('past', false), rows = past ? all : all.slice(Math.max(0, at)); rows.before = Math.max(0, at); rows.past = past; rows.all = all
  if (!past && at > 0) {
    const r = all[at], old = all.slice(0, at), had = old.findLast(x => !x.t.undone && (x.frames.length || x.made.length || x.panels.length || x.apps.length))
    r.kept = old.flatMap(x => x.items.filter(i => !i.panel)) // your own notes and pictures stay with you
    if (had && !r.frames.length && !r.made.length && !r.panels.length && !r.apps.length && !r.web) { // what there was so far, until there is something newer to see
      r.carried = true; r.frames = had.frames.slice(-1); r.sizes = had.sizes; if (!r.frames.length) { r.made = had.made.map(m => ({ ...m, now: false, fresh: false })); r.panels = had.panels; r.items = [...r.items, ...had.panels]; if (!r.made.length && !r.panels.length) r.apps = had.apps }
      if (!r.busy && r.slot !== 'dev') r.slot = false
    }
  }
  return rows
}
/** Wider for a table with many columns. */
export const appWidth = c => { const n = Math.max(0, ...(c.view || []).filter(p => p.is === 'table').map(p => p.columns.length)); return n > 4 ? 620 : n > 3 ? 540 : 460 }
/** Gives everything a place: what was asked on top, then its answer, the result, and what it studied, side by side. `high(key)` is a measured height. */
export function place(rows, high = () => 0) {
  const spots = new Map(); let y = 0
  for (const r of rows) {
    const id = r.t.id, hh = high('head:' + id) || 64; r.y = y; spots.set('head:' + id, { x: 0, y, w: 900, h: hh }); if (!r.open) { y += hh + 26; continue }
    const top = r.top = y + hh + 54; let low = top, x = 0; const put = (k, x, y, w, h, more = 0) => { spots.set(k, { x, y, w, h }); low = Math.max(low, y + h + more) }
    if (r.col) { const w = r.talk ? TALK : SIDE; put('col:' + id, 0, top, w, high('col:' + id) || 200); x = w + GAP }
    const pages = from => { // the websites and pictures it opened, in rows
      let py = from, px = 0, line = 0; spots.set('sites:' + id, { x, y: py - 46, w: 400, h: 26 }); py += 20
      for (const c of r.pages) { const w = Math.min(400, Math.max(120, 250 * c.w / c.h)), h = w * c.h / c.w; if (px && px + w > (r.frames.length ? 1240 : 1000)) { px = 0; py += line + 72; line = 0 } put(c.id, x + px, py, w, h, 20); px += w + 32; line = Math.max(line, h) } return py + line
    }
    let from = top; const pinned = r.pages.some(c => c.note) && !r.frames.length && !r.made.length && !r.boards.length; if (pinned) from = pages(top + 34) + 44 // pictures it picked out for you come before everything else
    { // the result
      let fx = x, fy = from, tall = 0, far = x; const next = (w, h, gap) => { if (fx > x && fx + w > x + 1760) { fx = x; fy += tall + gap; tall = 0 } const at = [fx, fy]; fx += w + GAP; tall = Math.max(tall, h); far = Math.max(far, fx); return at }
      if (r.slot) put('slot', ...next(W.desktop, 425, 90), W.desktop, 425)
      for (const f of r.frames) { const { w, h } = r.sizes?.get(f.id) || sizeOf(f, true); if (f.x === undefined) put(f.id, ...next(w, h, 110), w, h, 60); else put(f.id, f.x, top + f.y, w, h, 60) }
      if (r.web) put('now', ...next(W.desktop, 461, 60), W.desktop, 461)
      if (r.made.length) { const cols = r.frames.length || r.made.length < 2 ? 1 : 2, mx = fx; if (r.lone) put(r.made[0].key, mx, fy, SOLO.w, SOLO.h); else r.made.forEach((m, i) => put(m.key, mx + i % cols * 452, fy + (i / cols | 0) * 342, 420, 310)); far = Math.max(far, mx + (r.lone ? SOLO.w + GAP : cols * 452 + 20)) }
      if (r.parts?.length) { let px = far, py = from, wide = 0; for (const p of r.parts) { if (py > from && py + p.h > from + 840) { px += wide + 68; py = from; wide = 0 } put(p.key, px, py, p.w, p.h); py += p.h + 36; wide = Math.max(wide, p.w); far = Math.max(far, px + wide + GAP) } } // helpers stand together, in short columns, with room for a line between them
      if (r.apps?.length) { let px = far, py = from, wide = 0; for (const c of r.apps) { const h = high(c.key) || 240; if (py > from && py + h > from + 780) { px += wide + 36; py = from; wide = 0 } put(c.key, px, py, c.w, h); py += h + 28; wide = Math.max(wide, c.w); far = Math.max(far, px + wide + GAP) } }
      const loose = [...r.panels.filter(it => it.x === undefined), ...(r.kept || []).map(it => ({ id: it.id, w: it.w || (it.shot ? 320 : 250) }))]
      if (loose.length) { let px = far, py = top; for (const it of loose) { const h = high('item:' + it.id) || 240; if (py > top && py + h > top + 760) { px = far; py = top } put('item:' + it.id, px, py, it.w, h); py += h + 32; far = Math.max(far, px + it.w + GAP) } }
      x = far
    }
    const under = r.pages.length && !r.frames.length && !r.boards.length && low > top && x > (r.col ? SIDE + GAP : 0) && (r.apps.length || r.made.length || r.parts?.length) // websites go below a result, so all of it fits one view
    if (under) x = r.col ? SIDE + GAP : 0; const floor = under ? Math.max(...[...r.made.map(m => m.key), ...r.apps.map(c => c.key), ...(r.parts || []).map(p => p.key), ...r.panels.map(p => 'item:' + p.id)].map(k => spots.get(k)).filter(Boolean).map(s => s.y + s.h)) + 36 : top
    let by = floor, bx = 0, line = 0 // what it studied
    for (const d of r.boards) { const z = boardSize(d.pics.length, d.open); if (bx && bx + z.w > 1240) { bx = 0; by += line + 40; line = 0 } put(d.key, x + bx, by, z.w, z.h); bx += z.w + 40; line = Math.max(line, z.h) }
    if (r.pages.length && !pinned) pages(by + (line ? line + 40 : 0) + 34)
    for (const it of r.items) if (it.x !== undefined) put('item:' + it.id, it.x, top + it.y, it.w || (it.shot ? 320 : 250), high('item:' + it.id) || 180)
    y = low + 120
  }
  return spots
}

