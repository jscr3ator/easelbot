// Typing together: whatever people do at the same time, everyone ends up with the same text.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Mine, Shared, apply, caret, diff, transform } from '../public/text.js'
let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n, word = () => 'abcdefgh'.slice(rnd(8)).slice(0, 1 + rnd(3))
const change = s => { const at = rnd(s.length + 1), del = rnd(3) ? 0 : rnd(Math.min(4, s.length - at) + 1); return { at, del, ins: del && rnd(2) ? '' : word() } }
test('two changes at once give the same text in either order', () => { for (let i = 0; i < 20000; i++) { const s = 'the quick brown'.slice(0, rnd(15)), a = change(s), b = change(s); assert.equal(apply(apply(s, a), transform(b, a, true)), apply(apply(s, b), transform(a, b, false)), JSON.stringify([s, a, b])) } })
test('three people typing at once over a slow line all end with the same text', () => {
  for (let round = 0; round < 400; round++) {
    const hub = new Shared('hello world'), up = [], down = [[], [], []], all = [0, 1, 2].map(n => new Mine('hello world', 0, (ver, o) => up.push([n, ver, o]), () => {})), serve = () => { const [n, ver, o] = up.shift(), x = hub.take(ver, o); assert.ok(x); down.forEach((d, i) => d.push([hub.ver, x, i === n])) }, hear = n => all[n].hear(...down[n].shift())
    for (let i = 0; i < 60; i++) { const n = rnd(3), k = rnd(3); if (k === 0) all[n].type(apply(all[n].text, change(all[n].text))); else if (k === 1 && up.length) serve(); else if (down[n].length) hear(n) }
    for (let go = true; go;) { go = false; if (up.length) { serve(); go = true } for (const n of [0, 1, 2]) if (down[n].length) { hear(n); go = true } }
    for (const m of all) assert.equal(m.text, hub.text)
  }
})
test('letters typed in different places all stay, cursors move along, and nonsense is refused', () => {
  const h = new Shared('tea shop'); h.take(0, { at: 0, del: 0, ins: 'My ' }); h.take(0, { at: 8, del: 0, ins: '!' }); assert.equal(h.text, 'My tea shop!'); assert.equal(caret(3, { at: 0, del: 0, ins: 'My ' }), 6); assert.deepEqual(diff('abc', 'abXc'), { at: 2, del: 0, ins: 'X' })
  for (const [v, o] of [[9, { at: 0, del: 0, ins: 'x' }], [2, { at: -1, del: 0, ins: 'x' }], [2, { at: 0, del: 99, ins: '' }], [2, null], [2, { at: 0, del: 0, ins: 5 }]]) assert.equal(h.take(v, o), null); h.take(2, { at: 0, del: 0, ins: 'x'.repeat(9000) }); assert.equal(h.text.length, 4000)
})
