// The sealed line, the meeting point and the accounts.
import test from 'node:test'
import assert from 'node:assert/strict'
import { ASK, ASK_BODY, Caller, Host, NEWS, Remote, SAY, SAY_BODY, TELL, identity, makeIdentity, text } from '../public/tunnel.js'
import { Hub, roomOf } from '../relay/hub.mjs'
import { Accounts } from '../relay/accounts.mjs'
const wait = ms => new Promise(r => setTimeout(r, ms))
async function pair(me, print = me.print, spy = x => x) {
  const seen = [], heard = []; let ended = null, c, h; h = new Host(me, b => { seen.push(b); setTimeout(() => c.hear(spy(b, 'down'))) }, (...a) => heard.push(a), w => { ended = w || 'end' }); c = new Caller(print, b => { seen.push(b); setTimeout(() => h.hear(spy(b, 'up'))) }, () => {}, () => {}); await c.start(); return { c, h, seen, heard, over: () => ended }
}
test('questions, answers and news get across, big ones in pieces, and nothing readable is on the way', async () => {
  const me = await identity(await makeIdentity()), { c, h, seen } = await pair(me), r = new Remote(c), asked = {}; h.on = (kind, id, last, b) => { if (kind === ASK) asked[id] = { head: JSON.parse(text(b)), n: 0 }; if (kind === ASK_BODY) { asked[id].n += b.length; if (last) { h.say(SAY, id, JSON.stringify({ status: 200, headers: { a: 'b' } }), false); h.say(SAY_BODY, id, new Uint8Array(200000).fill(7)) } } if (kind === TELL) h.say(NEWS, 0, 'heard ' + text(b)) }
  const got = await r.ask('POST', '/api/secret-canvas', {}, new Uint8Array(130000).fill(65)); assert.equal(got.status, 200); assert.equal(got.body.length, 200000); assert.equal(asked[1].n, 130000); assert.equal(asked[1].head.path, '/api/secret-canvas')
  const news = new Promise(ok => { r.news = ok }); r.tell('hello'); assert.equal(await news, 'heard hello'); assert.ok(!seen.some(b => /secret-canvas|AAAAAAAA|heard/.test(Buffer.from(b).toString('latin1'))))
})
test('someone in between can not pretend, change, repeat or leave out anything', async () => {
  const me = await identity(await makeIdentity()), evil = await identity(await makeIdentity()); const a = await pair(evil, me.print); await assert.rejects(a.c.ready, /not the computer/)
  for (const how of ['flip', 'twice', 'skip']) { let n = 0; const x = await pair(me); await x.c.ready; const out = x.c.out; x.c.out = b => { n++; if (n !== 1) return out(b); if (how === 'flip') { b = b.slice(); b[9] ^= 1; out(b) } if (how === 'twice') { out(b); out(b) } }; x.c.say(TELL, 0, 'one'); x.c.say(TELL, 0, 'two'); for (let i = 0; i < 250 && !x.over(); i++) await wait(20); await wait(40); assert.ok(x.over(), how); assert.ok(x.heard.length <= (how === 'twice' ? 1 : 0), how) }
})
test('a room belongs to the computer with its secret, and only its own people get its bytes', () => {
  const end = () => { const e = { got: [], said: [], behind: 0, closed: false, send: m => e.said.push(m), bytes: b => e.got.push([...b]), close() { if (!e.closed) { e.closed = true; e.gone?.() } }, hear() {}, gone() {} }; return e }
  const hub = new Hub(), s1 = 'a'.repeat(64), s2 = 'b'.repeat(64), h1 = end(), h2 = end(), g1 = end(), g2 = end(); assert.ok(hub.host(h1, s1)); assert.ok(hub.host(h2, s2)); assert.ok(!hub.host(end(), 'x')); assert.notEqual(roomOf(s1), roomOf(s2)); assert.ok(!hub.guest(end(), 'nope'))
  assert.ok(hub.guest(g1, roomOf(s1), new Uint8Array([5]))); assert.ok(hub.guest(g2, roomOf(s2))); assert.deepEqual(h1.got, [[0, 0, 0, 1, 5]]); assert.deepEqual(h2.got, []); h1.hear(new Uint8Array([0, 0, 0, 1, 9])); assert.deepEqual(g1.got, [[9]]); assert.deepEqual(g2.got, [])
  g1.hear({ odd: 1 }); assert.ok(g1.closed); assert.deepEqual(h1.said.at(-1), { gone: 1 }); const again = end(); hub.host(again, s2); assert.ok(g2.closed && h2.closed)
})
test('accounts keep a locked box, refuse wrong passwords and slow down guessing', async () => {
  const m = new Map(); let now = 1; const a = new Accounts({ get: async k => m.get(k) && { ...m.get(k) }, put: async (k, v) => void m.set(k, v) }, () => now), pass = 'p'.repeat(43), me = { name: 'Ada', pass }
  await a.make({ ...me, box: 'locked' }); await assert.rejects(a.make({ ...me, box: 'x' }), /taken/); assert.deepEqual(await a.open(me), { box: 'locked', rev: 1 }); await a.save({ ...me, box: 'two', rev: 1 }); await assert.rejects(a.save({ ...me, box: 'three', rev: 1 }), /another device/); assert.ok(!JSON.stringify([...m]).includes(pass))
  for (let i = 0; i < 10; i++) await assert.rejects(a.open({ name: 'ada', pass: 'q'.repeat(43) }), /go together/); await assert.rejects(a.open(me), /Too many/); now += 1e6; assert.equal((await a.open(me)).rev, 2); await assert.rejects(a.make({ name: '../x', pass, box: 'x' }), /letters/)
})
test('a wall of pictures takes turns, and other questions go first', async () => {
  let now = 0, most = 0; const order = [], line = { ready: Promise.resolve(), say(kind, id, b) { if (kind !== ASK) return; const { path } = JSON.parse(b); if (++now > most) most = now; order.push(path); setTimeout(() => { now--; line.on(SAY, id, true, new TextEncoder().encode('{"status":200}')); line.on(SAY_BODY, id, true, new Uint8Array(3)) }, 2) } }, r = new Remote(line)
  const all = [...Array(150).keys()].map(i => r.ask('GET', `/shots/${i}`)); all.push(r.ask('GET', '/api/state')); const got = await Promise.all(all); assert.equal(got.length, 151); assert.ok(got.every(x => x.status === 200)); assert.ok(most <= 11, String(most)); assert.ok(order.indexOf('/api/state') < 15); assert.equal(r.turns.now, 0)
})
test('a computer that sleeps is noticed, and one that only takes long is left alone', async t => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1e12 }); const me = await identity(await makeIdentity()), step = async seconds => { for (let i = 0; i < seconds; i++) { t.mock.timers.tick(1000); await wait(1) } }
  { const { c, h } = await pair(me), r = new Remote(c); let done; h.on = (kind, id, last, b) => { if (kind !== ASK) return; const { path } = JSON.parse(text(b)); const say = () => { h.say(SAY, id, JSON.stringify({ status: 200, headers: {} }), false); h.say(SAY_BODY, id, 'ok') }; path === '/api/awake' ? say() : done = say }; const slow = r.ask('POST', '/api/long'); await wait(20); await step(120); assert.equal(c.dead, false); done(); assert.equal((await slow).status, 200); await step(60); assert.equal(r.look, null, 'nothing is asked while nothing is waited for') }
  { const { c, h } = await pair(me), r = new Remote(c); h.on = () => {}; const lost = assert.rejects(r.ask('GET', '/api/state'), /lost/); await wait(20); await step(45); await lost; assert.equal(c.dead, true) }
})
test('the way in has a name the system does not cut off', { skip: process.platform === 'win32' }, async () => { const { socketIn } = await import('../server/far.mjs'); assert.match(socketIn('/run/user/1000'), /^\/run\/user\/1000\/easelbot-\w{16}\.sock$/); assert.match(socketIn('/x/' + 'long'.repeat(30)), /^\/tmp\/easelbot-\w{16}\.sock$/) })
