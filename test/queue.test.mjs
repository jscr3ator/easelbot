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
