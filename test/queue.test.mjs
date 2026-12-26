import test from 'node:test'
import assert from 'node:assert/strict'
import { flow, until } from './flow.mjs'

test('messages can wait their turn, be changed, removed and sent early, and the context used is shown', async t => {
  const { p, board, send, calls, prompts, shot } = await flow(t, { reducedMotion: 'reduce' })
  await send('Brew one')
  assert.equal(await p.locator('#later').isVisible(), false)
  for (const x of ['Second', 'Third', 'Fourth']) { await p.fill('#text', x); await p.click('#later'); await p.waitForSelector(`#queue .q-m:has-text("${x}")`) }
  await shot('queue')
  assert.equal(prompts().length, 1); assert.ok(!calls().some(c => c.method === 'turn/steer'))
  await p.locator('.q-m', { hasText: 'Third' }).getByLabel('Remove it').click()
  await p.locator('.q-m', { hasText: 'Fourth' }).getByLabel('Change it').click(); await until(async () => await p.inputValue('#text') === 'Fourth')
  await p.fill('#text', 'Brew four'); await p.press('#text', 'Alt+Enter')
  await board(b => b.turns.length === 3 && b.status === 'idle' && !b.queue?.length)
  assert.deepEqual(prompts().map(x => x.split('\n')[0]), ['Brew one', 'Second', 'Brew four'])
  assert.equal(await p.locator('#queue').isVisible(), false)
  await p.waitForSelector('#room:visible'); assert.equal(await p.innerText('#room'), '45%')
  await p.click('#room'); await p.waitForSelector('#pop:has-text("9k of 20k")'); await shot('context'); await p.getByText('Shorten it now').click()
  await until(() => calls().some(c => c.method === 'thread/compact/start')); await until(async () => await p.innerText('#room') === '10%')
})

test('after Stop the waiting messages stay until they are sent', async t => {
  const { p, board, send, prompts } = await flow(t, { reducedMotion: 'reduce' })
  await send('Pause here'); await p.fill('#text', 'Afterwards'); await p.click('#later'); await p.waitForSelector('#queue .q-m')
  await p.click('#live [aria-label=Stop]'); await board(b => b.status === 'stopped' && b.held)
  await p.waitForSelector('#queue:has-text("You stopped it")'); assert.equal(prompts().length, 1)
  await p.locator('#queue').getByText('Send now').click(); await board(b => b.turns.length === 2 && !b.queue?.length)
  await until(() => prompts()[1]?.startsWith('Afterwards'))
})

test('the level is shown, and one waiting message can think harder than the rest', async t => {
  const { p, base, key, board, send, calls, shot } = await flow(t, { reducedMotion: 'reduce' }), efforts = () => calls().filter(c => c.method === 'turn/start').map(c => c.params.effort), level = p.locator('#who .lvl-n')
  await send('Brew one'); await p.waitForSelector('#live:visible'); assert.equal(await level.innerText(), 'Low')
  for (const x of ['Second', 'Third']) { await p.fill('#text', x); await p.click('#later'); await p.waitForSelector(`#queue .q-m:has-text("${x}")`) }
  const second = p.locator('.q-m', { hasText: 'Second' }).locator('.q-l'); assert.equal(await second.innerText(), 'Low'); await second.click()
  await p.waitForSelector('#pop:has-text("for this message only")'); await shot('level'); await p.locator('#pop .lvl', { hasText: 'High' }).click(); await until(async () => await second.innerText() === 'High')
  assert.equal(await p.locator('.q-m', { hasText: 'Third' }).locator('.q-l').innerText(), 'Low'); assert.equal(await level.innerText(), 'Low'); await shot('levels')
  const b = await board(b => b.queue?.length === 2), to = (id, think, who = key) => p.request.patch(`${base}/api/boards/${b.id}/queue/${id}`, { data: { think }, headers: { authorization: 'Bearer ' + who } }).then(r => r.status())
  assert.equal(await to('nobody', 'high'), 404); assert.equal(await to(b.queue[0].id, 'x; rm'), 400); assert.equal(await to(b.queue[0].id, 'high', 'wrong'), 401)
  const done = await board(b => b.turns.length === 3 && b.status === 'idle' && !b.queue?.length); assert.deepEqual(efforts(), ['low', 'high', 'low']); assert.equal(done.think, 'low')
})
