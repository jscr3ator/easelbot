import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Speed, speedFor } from '../server/speed.mjs'
import { Boards } from '../server/boards.mjs'
import { Claude } from '../server/claude.mjs'
import { Codex, Speaker, speakers } from '../server/agents.mjs'
import { flow } from './flow.mjs'

const temp = t => { const home = mkdtempSync(join(tmpdir(), 'easelbot-speed-')); t.after(() => rmSync(home, { recursive: true, force: true })); return home }
function meter() {
  let now = 0
  const speed = new Speed(null, () => now), b = { id: 'a', sessionID: 'secret', status: 'working', asks: [] }
  const ev = (type, d = {}, sid = b.sessionID) => speed.hear(b, sid, type, d)
  return { speed, b, ev, tick: ms => { now += ms }, text: (n = 4) => ev('session.text.delta', { delta: 'x'.repeat(n) }), read: () => speed.read()[0], output: output => ev('easelbot.output', { output }) }
}
test('a sliding four seconds, an idle gap and a bounded number of samples', () => {
  const { speed, text, tick, read } = meter()
  text(); assert.equal(read(), undefined)
  for (let i = 0; i < 40; i++) { tick(100); text() }
  assert.deepEqual(read(), { id: 'a', main: true, rate: 10, estimated: true })
  for (let i = 0; i < 40; i++) { tick(100); text(12); if (i === 19) assert.equal(read().rate, 20) }
  assert.equal(read().rate, 30)
  for (let i = 0; i < 50000; i++) { tick(1); text() }
  assert.ok(speed.runs.get('secret').chars.length < 85)
  tick(1200); assert.equal(read(), undefined); assert.equal(speed.runs.size, 0)
  text(); tick(500); text(); assert.equal(read().rate, 2)
})
test('tools, questions, retries and silent thinking break the window', () => {
  for (const type of ['session.tool.called', 'permission.asked', 'form.created', 'session.retry.scheduled', 'session.reasoning.started', 'session.text.ended']) {
    const { ev, text, tick, read } = meter()
    text(); tick(500); text(80); assert.equal(read().rate, 40)
    ev(type); assert.equal(read(), undefined)
    ev('session.tool.success', { content: [{ text: 'tool result' }] }); tick(400)
    text(); assert.equal(read(), undefined); tick(500); text(20); assert.equal(read().rate, 10)
  }
})
test('only advancing output counts during a stream replace the estimate', () => {
  const { ev, tick, text, output, read } = meter()
  output(800); tick(500); output(812); assert.equal(read(), undefined)
  ev('session.step.started'); text(); output(100); tick(500); text()
  for (const n of [NaN, Infinity, -2, 1e8, 1e30, '123', null, {}, [], 100.1, 99, 100]) output(n)
  assert.equal(read().estimated, true); output(115)
  assert.deepEqual(read(), { id: 'a', main: true, rate: 30, estimated: false })
  tick(500); text(); output(130)
  assert.equal(read().rate, 30)
  ev('session.step.streamed'); ev('session.step.ended', { tokens: { output: 9000 } }); assert.equal(read(), undefined)
  for (const n of [90, 300]) { tick(500); text(); ev('session.usage.updated', { tokens: { input: 1000, cache: { read: 9000 }, output: n } }) }
  assert.equal(read().rate, 2); assert.equal(read().estimated, true)
})
test('Claude partials, Codex thread totals and ACP context are different things', t => {
  const { b, ev, tick, read } = meter(), o = { home: temp(t), emit: e => ev(e.type, e.data) }, r = { sid: b.sessionID, s: { thread: 'T' } }
  const claude = new Claude(o), stream = event => claude.hear(r, { type: 'stream_event', event })
  stream({ type: 'message_start', message: { usage: { output_tokens: 1, input_tokens: 1000 } } })
  const delta = { type: 'content_block_delta', delta: { type: 'text_delta', text: 'some tea' } }
  stream(delta); tick(500); stream(delta); assert.equal(read().estimated, true)
  stream({ type: 'message_delta', usage: { output_tokens: 21, cache_read_input_tokens: 2000 } })
  assert.equal(read().rate, 40); assert.equal(read().estimated, false)
  stream({ type: 'message_stop' }); assert.equal(read(), undefined)
  const codex = new Codex(o), say = n => {
    codex.news(r, 'item/agentMessage/delta', { delta: 'tea ' })
    codex.news(r, 'thread/tokenUsage/updated', { tokenUsage: { total: { outputTokens: n, totalTokens: n * 20, reasoningOutputTokens: n }, last: { totalTokens: 5000 } } })
  }
  say(25000); tick(500); say(25008); assert.equal(read().rate, 16); assert.equal(read().estimated, false)
  codex.news(r, 'item/completed', { item: { type: 'agentMessage', text: 'tea tea' } })
  const acp = new Speaker(o, speakers[0]), news = update => acp.news(r, 'session/update', { update })
  for (const used of [200, 900]) { tick(500); news({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'tea ' } }); news({ sessionUpdate: 'usage_update', size: 10000, used }) }
  assert.equal(read().estimated, true); assert.equal(read().rate, 2)
})
test('the main AI, a sub-session and a team member add up only for someone who can see them', () => {
  const { speed, b, ev, tick, text, output } = meter(), c = { ...b, id: 'c', helps: 'a', sessionID: 'other' }, boards = new Map([['a', b], ['c', c]])
  for (const n of [10, 20]) {
    text(); output(n); ev('session.reasoning.delta', { delta: 'thoughts' }, 'private')
    speed.hear(c, c.sessionID, 'session.tool.input.delta', { delta: 'code' }); tick(500)
  }
  const see = person => speedFor(boards, 'a', person, speed.read())
  assert.equal(see().rate, 26); assert.deepEqual(see().parts.map(x => x.rate), [20, 4, 2])
  assert.deepEqual(see({ boards: ['a'] }), { type: 'speed', id: 'a', rate: 24, estimated: true })
  assert.equal(see({ boards: ['c'] }), undefined); assert.equal(see({ boards: null }).rate, 26)
  c.hidden = true; assert.equal(see().rate, 24); b.hidden = true; assert.equal(see(), undefined)
})
test('finishing clears every stream before the final picture and leaves no speed in the project', async t => {
  const home = temp(t), s = new Boards({ home, emit() {} }), { b, speed, text, tick, ev } = meter()
  s.speed = speed; s.capture = async () => {}; s.touch = s.measure = () => {}
  Object.assign(b, { frames: [], notes: [], turns: [], dir: home }); s.boards.set(b.id, b); s.bySession.set(b.sessionID, b.id)
  for (let i = 0; i < 2; i++) { text(); ev('session.text.delta', { delta: 'tea ' }, 'kid'); tick(500) }
  assert.equal(speed.read().length, 2); assert.doesNotMatch(JSON.stringify(s.view(b)), /"speed"|"estimated"/)
  s.onEvent({ type: 'session.execution.succeeded', data: { sessionID: b.sessionID } })
  assert.equal(speed.runs.size, 0); await Promise.resolve(); text(); assert.equal(speed.runs.size, 0)
})
test('the live number fits in the bar, goes away on small screens and can be switched off', async t => {
  const { p, send, state } = await flow(t, { reducedMotion: 'reduce', colorScheme: 'dark', viewport: { width: 1280, height: 800 } })
  await send('Slow tea')
  const box = p.locator('#speed'); await box.waitFor()
  const controls = () => p.locator('#top > button').evaluateAll(l => l.map(b => [b.offsetLeft, b.offsetWidth]))
  assert.match(await box.textContent(), /^~\d+ tok\/s$/); assert.match(await box.getAttribute('title'), /estimated/); assert.ok(await box.locator('svg').isHidden())
  assert.doesNotMatch(JSON.stringify(await state()), /"speed"|"estimated"/)
  await p.setViewportSize({ width: 500, height: 800 }); assert.ok(await box.isHidden())
  await p.setViewportSize({ width: 1280, height: 800 }); await p.emulateMedia({ reducedMotion: 'no-preference', colorScheme: 'light' }); await box.locator('svg').waitFor()
  await p.keyboard.press('Control+k'); await p.locator('#pop .mi').filter({ hasText: 'Preferences' }).click()
  const toggle = p.getByRole('switch', { name: 'Show writing speed' })
  const before = await controls(); await toggle.click(); await box.waitFor({ state: 'hidden' }); assert.deepEqual(await controls(), before)
  await toggle.click(); await box.waitFor()
  await p.keyboard.press('Escape'); await p.click('#live [aria-label=Stop]'); await box.waitFor({ state: 'hidden' })
})
test('the last number stays, paler, while the AI thinks, and goes when it stops', async t => {
  const { p, send } = await flow(t, { viewport: { width: 1280, height: 800 } })
  await send('Slow tea, then think')
  const rest = p.locator('#speed.rest'); await rest.waitFor(); assert.match(await rest.textContent(), /^~\d+ tok\/s$/); assert.match(await rest.getAttribute('aria-label'), /^Last /)
  await p.waitForTimeout(1600); assert.ok(await rest.isVisible())
  await p.click('#live [aria-label=Stop]'); await p.locator('#speed').waitFor({ state: 'hidden' })
})
test('Codex: a file that grows while it is written counts once', () => {
  const c = Object.create(Codex.prototype), heard = [], r = { sid: 's', s: {} }; c.say = (r, type, d) => heard.push([type, d.size])
  for (const diff of ['tea', 'tea tea', 'tea tea', 'tea tea tea']) c.news(r, 'item/fileChange/patchUpdated', { itemId: 'f', changes: [{ path: 'a', diff, kind: { type: 'add' } }] })
  assert.deepEqual(heard.filter(x => x[0] === 'easelbot.partial').map(x => x[1]), [3, 4, 4])
})
