import test from 'node:test'
import assert from 'node:assert/strict'
import { boards, all, main } from './sample.mjs'
import { outfit, placeOf, plan, projects, way } from '../public/views/office.js'
import { look, person, poses, joints } from '../public/views/props.js'
import { move } from '../public/views/scene.js'

test('the office shows the busiest projects first and never more than fit', () => {
  const l = projects(all, boards); assert.equal(l[0].id, main.id); const many = Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, updated: i, asks: [] })); assert.equal(projects(many, boards).length, 12); assert.equal(projects(many, boards, 6)[0].id, 'x39')
})
test('every kind of work has its own place, and nobody stands outside the room or shares a seat', () => {
  assert.deepEqual(['read', 'research', 'check', 'tool', 'think', 'ask', 'done', 'write', 'stuck'].map(placeOf), ['library', 'library', 'screen', 'bench', 'board', 'front', 'lounge', 'desk', 'desk'])
  for (const kind of ['full', 'slim', 'pod']) for (let n = 1; n <= 8; n++) { const p = plan(kind, n), at = Object.values(p.spots).flat(); assert.ok(p.seats >= Math.min(n, kind === 'pod' ? 4 : 8), `${kind} ${n}`); for (const s of at) assert.ok(Math.abs(s.x) < p.W / 2 && Math.abs(s.z) < p.D / 2, `${kind} ${n} ${JSON.stringify(s)}`); assert.equal(new Set(at.map(s => s.x.toFixed(2) + ',' + s.z.toFixed(2))).size, at.length) }
})
test('people walk around the furniture, not through it', () => {
  const box = [0, 0, 1, .4], p = way([0, -2], [0, 2], [box], 8, 6); assert.deepEqual([p[0], p.at(-1)], [[0, -2], [0, 2]]); assert.ok(p.length > 2)
  for (let i = 1; i < p.length; i++) for (let k = 0; k <= 40; k++) { const x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / 40, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / 40; assert.ok(Math.abs(x) > 1 || Math.abs(z) > .4, `${x} ${z}`) } assert.equal(way([-3, 2], [3, 2], [box], 8, 6).length, 2)
})
test('an agent always looks the same, and every part of the body is built', () => {
  assert.deepEqual(look('h1'), look('h1')); assert.ok(new Set(Array.from({ length: 60 }, (_, i) => JSON.stringify(look('a' + i)))).size > 45); for (let s = 0; s < 6; s++) for (const part of Object.values(person({ ...look('h1'), style: s, specs: true }))) { assert.ok(part.i.length > 0); assert.ok(part.v.every(Number.isFinite)) } for (const pose of Object.values(poses)) assert.equal(Object.values(joints(move(0, 0, 0), pose())).length, 10)
})

test('changing the chosen face changes the shirt and keeps the same person', () => {
  const first = outfit({id:'jo',look:1}), next = outfit({id:'jo',look:19})
  assert.equal(first.color,'#ff5a3c')
  assert.equal(next.color,'#3d7dff')
  assert.deepEqual({...first,color:next.color},next)
})
