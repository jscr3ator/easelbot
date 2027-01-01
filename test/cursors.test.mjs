import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HEAD, place, plan } from '../public/layout.js'
import { onPic } from '../public/cursors.js'
import { madeOf, madePage, ownPage, toolFirst } from '../public/now.js'
import { Boards } from '../server/boards.mjs'

const board = (extra = {}) => ({
  id: 'main', dir: '/p', status: 'working', notes: [], items: [],
  frames: [{ id: 'f0', shot: 'q0', turn: 't0', w: 1280, h: 800, view: 'desktop', files: [], past: [] }],
  turns: [{ id: 't0', text: 'Make a site', at: 1, reply: '', files: ['index.html'], trail: [] }],
  ...extra,
})
const helpers = n => Array.from({ length: n }, (_, i) => ({ id: 'h' + i, name: 'Part ' + i, state: 'run', board: 'b' + i, view: i % 3 === 2 ? 'phone' : 'desktop' }))
const clash = spots => {
  const all = [...spots].filter(([k]) => !k.startsWith('sites:')), out = []
  all.forEach(([k, s], i) => all.slice(i + 1).forEach(([q, r]) => {
    if (s.x < r.x + r.w && r.x < s.x + s.w && s.y < r.y + r.h && r.y < s.y + s.h) out.push(k + ' ' + q)
  }))
  return out
}

test('helper parts have their sizes, turn off the slot, and never overlap', () => {
  for (const n of [1, 3, 6]) {
    const rows = plan(board(), undefined, helpers(n)), last = rows.at(-1), spots = place(rows, k => k.startsWith('col:') ? 1300 : 70)
    assert.equal(last.parts.length, n); assert.equal(last.slot, false)
    for (const p of last.parts) {
      const i = +p.key.slice(6); assert.equal(p.name, 'Part ' + i)
      assert.deepEqual([p.w, p.h - HEAD], i % 3 === 2 ? [180, 390] : [440, 275], 'the picture keeps the shape of the browser, so a cursor lands where it really is')
      assert.ok(spots.has(p.key))
    }
    assert.deepEqual(clash(spots), [], String(n))
  }
})

test('rows without parts keep the same places', () => {
  const b = board({ frames: [{ id: 'f0', shot: 'q0', turn: 't0', w: 1280, h: 800, view: 'desktop', files: [], past: [] }], turns: [{ id: 't0', text: 'x', at: 1, reply: 'Done', files: ['index.html'], trail: [{ id: 'r', kind: 'run', command: 'python3 run.py', state: 'ok', out: 'Total 12', at: 2 }] }] })
  const rows = plan(b), same = plan(b, undefined, []), high = k => k.startsWith('col:') ? 1300 : 70
  assert.deepEqual(same, rows); assert.deepEqual([...place(same, high)], [...place(rows, high)])
  const idle = plan(board({ status: 'idle' }), undefined, helpers(3)).at(-1); assert.equal(idle.parts.length, 3, 'helpers can still be at work when the main agent is done')
})

test('a spot in the browser is the same spot on its picture', () => {
  assert.deepEqual(onPic(640, 400, false), [.5, .5]); assert.deepEqual(onPic(640, 800, true), [.5, 1]); assert.deepEqual(onPic(455, 0, true), [0, 0]); assert.deepEqual(onPic(-9, 9999, false), [0, 1])
})

test('a busy canvas with nothing of its own shows parts instead of an empty slot', () => {
  const b = board({ frames: [], turns: [{ id: 't0', text: 'x', at: 1, reply: '', files: [], trail: [] }] })
  assert.equal(plan(b).at(-1).slot, true)
  const row = plan(b, undefined, helpers(2)).at(-1)
  assert.equal(row.slot, false); assert.equal(row.parts.length, 2)
})

const temp = t => { const d = mkdtempSync(join(tmpdir(), 'easelbot-cur-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const make = t => {
  const s = new Boards({ home: temp(t), oc: { call: async () => null }, emit() {} })
  const main = { id: 'mainboard', dir: '/m', status: 'idle', turns: [], frames: [], notes: [], items: [] }
  const kid = { id: 'kidboard', helps: main.id, dir: '/k', status: 'working', turns: [], frames: [], notes: [], items: [] }
  s.boards.set(main.id, main); s.boards.set(kid.id, kid)
  return { s, main, kid }
}

test('a helper browser sends the main canvas where it points, which site it is on, and a picture now and then', async t => {
  const { s, kid } = make(t), main = [], own = []
  s.watch(kid.helps, e => main.push(e)); s.watch(kid.id, e => own.push(e))
  const w = s.browser(kid)
  w.send({ type: 'cursor', do: 'move', x: 320, y: 200, box: { x: 1, y: 2, width: 3, height: 4 } })
  w.send({ type: 'cursor', do: 'click', x: 640, y: 400 })
  w.send({ type: 'where', url: 'https://Example.com:8443/secret/page?q=1', loading: true })
  w.send({ type: 'cast', data: 'picture bytes' })
  assert.deepEqual(own.map(e => e.type), ['cursor', 'cursor', 'where', 'cast'])
  assert.deepEqual(main, [
    { type: 'peer', from: kid.id, do: 'move', x: 320, y: 200 },
    { type: 'peer', from: kid.id, do: 'click', x: 640, y: 400 },
    { type: 'peer', from: kid.id, do: 'open', url: 'example.com' },
  ])
  main.length = 0; w.send({ type: 'cast', data: 'one' }); w.send({ type: 'cast', data: 'two' }); await new Promise(r => setTimeout(r, 750))
  assert.deepEqual(main.at(-1), { type: 'peer', from: kid.id, do: 'see', data: 'two' }); assert.ok(main.length < 3, 'not every picture goes along')
})

test('a canvas without a main canvas forwards nothing', t => {
  const { s, main } = make(t), other = { id: 'other', dir: '/o', status: 'idle', turns: [], frames: [], notes: [], items: [] }, got = [], elsewhere = []
  s.boards.set(other.id, other); s.watch(other.id, e => elsewhere.push(e)); s.watch(main.id, e => got.push(e))
  const w = s.browser(main)
  w.send({ type: 'cursor', do: 'move', x: 10, y: 20 }); w.send({ type: 'where', url: 'https://example.com/a' }); w.send({ type: 'cast', data: 'x' })
  assert.ok(got.every(e => e.type !== 'peer')); assert.deepEqual(elsewhere, [])
  assert.deepEqual(got.map(e => e.type), ['cursor', 'where', 'cast'])
})

test('an agent that made a page of its own is shown with that page', () => {
  const page = (url, at, more = {}) => ({ kind: 'page', shot: 's' + at, url, at, ...more }), b = (trail, frame = {}) => ({ frames: [{ id: 'f', shot: 'start', at: 5, files: [], ...frame }], turns: [{ id: 't', trail }] })
  assert.equal(madeOf(b([page('http://127.0.0.1:4000/', 9), page('http://127.0.0.1:4000/index.html?v=2', 10)])), 'start', 'the start page is on the canvas already')
  assert.equal(madeOf(b([page('http://127.0.0.1:4000/diner.html?v=2', 9), page('https://example.com/a', 10)])), 's9', 'its own page, not a website it looked at')
  assert.equal(madeOf(b([page('http://127.0.0.1:4000/diner.html', 3)])), 's3', 'a later picture of an untouched start page does not hide it')
  assert.equal(madeOf(b([page('http://127.0.0.1:4000/diner.html', 3)], { files: ['index.html'] })), 'start', 'but one it changed does')
  assert.equal(ownPage({ turns: [{ undone: true, trail: [page('http://127.0.0.1:4000/diner.html', 3)] }] }), undefined); assert.equal(ownPage(undefined), undefined)
})
test('an agent that made a page keeps its window when the team is done, also if it never opened the page', () => {
  const b = (files, extra = {}) => ({ turns: [{ id: 't', trail: [], ...extra }], frames: [{ id: 'f', turn: 't', files }] })
  assert.ok(madePage(b(['win95.html']))); assert.ok(madePage(b(['pages/shop.HTML', 'a.css']))); assert.ok(madePage(b(['index.html', 'about.html'])))
  assert.ok(!madePage(b(['index.html']))); assert.ok(!madePage(b(['shop/index.html']))); assert.ok(!madePage(b(['app.js']))); assert.ok(!madePage(b(['win95.html'], { undone: true }))); assert.ok(!madePage(undefined)); assert.ok(!madePage({ turns: [] }))
})

test('a tool used after the page was made does not hide the page', () => {
  const made = { turns: [], frames: [{ id: 'a', at: 5, files: ['win95.html'] }] }, none = { turns: [], frames: [] }, step = (kind, at) => ({ at, card: { kind } })
  assert.equal(toolFirst(made, step('tool', 9), made.frames[0]), false); assert.equal(toolFirst(made, step('run', 9), made.frames[0]), false)
  assert.equal(toolFirst(none, step('run', 9), null), true); assert.equal(toolFirst(none, step('tool', 9), { at: 12 }), false); assert.equal(toolFirst(none, step('file', 9), null), false); assert.equal(toolFirst(none, undefined, null), false)
})
