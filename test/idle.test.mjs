// When a page counts as left alone, and what the website does with pages that never let go.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { ASLEEP, IDLE, roomOf } from '../relay/room.mjs'
import { Hub } from '../relay/hub.mjs'
globalThis.document ??= {}; const { tired, waits } = await import('../public/idle.js'), m = 60000, now = 1e9
test('a hidden page freezes after a minute, an untouched one after ten, and later while an AI is at work', () => {
  const t = o => tired({ now, hid: 0, touched: now, heard: 0, told: false, ...o })
  assert.equal(t({ hid: now - .9 * m }), false); assert.equal(t({ hid: now - 1.1 * m }), true)
  assert.equal(t({ hid: now - 50 * m, told: true }), false, 'it was asked to tell when something is done'); assert.equal(t({ hid: now - 61 * m, told: true }), true)
  assert.equal(t({ touched: now - 9 * m }), false); assert.equal(t({ touched: now - 11 * m }), true)
  assert.equal(t({ touched: now - 29 * m, heard: now - 1000 }), false, 'watching an AI work is not being away'); assert.equal(t({ touched: now - 31 * m, heard: now - 1000 }), true)
  assert.ok(waits.told < ASLEEP && waits.watching < ASLEEP, 'the page always goes first')
})
test('the website lets go of a page that only listens, and keeps one that talks', () => {
  mock.timers.enable({ apis: ['Date'], now }); const hub = new Hub(), secret = 'e'.repeat(64), side = () => ({ got: 0, code: null, send() {}, bytes() { this.got++ }, close(c) { this.code = c ?? 1000; this.gone?.() } }), host = side(), quiet = side(), busy = side()
  hub.host(host, secret); hub.guest(quiet, roomOf(secret)); hub.guest(busy, roomOf(secret)); const say = id => { const b = new Uint8Array(9); new DataView(b.buffer).setUint32(0, id); host.hear(b) }
  for (let i = 0; i < 14; i++) { mock.timers.tick(5 * m); busy.hear(new Uint8Array(4)); say(1); say(2) }
  assert.equal(quiet.code, IDLE); assert.ok(quiet.got >= 12); assert.equal(busy.code, null); assert.equal(busy.got, 14); mock.timers.reset()
})
