import test from 'node:test'
import assert from 'node:assert/strict'
import { flow, until } from './flow.mjs'

test('full access is one click away, answers what waits, and can be turned off again', async t => {
  const { p, send, board, shot, prompts } = await flow(t, { reducedMotion: 'reduce' }), chip = p.locator('#trust')
  assert.equal(await chip.innerText(), 'Ask first'); await shot('trust-start')
  await send('Permission please'); await board(b => b.asks.length)
  await p.waitForSelector('.ask .full:visible'); await shot('trust-ask'); await p.click('.ask .full')
  const b = await board(b => b.trust === 'free' && !b.asks.length && b.status === 'idle'); assert.equal(b.turns[0].reply, 'Finished.')
  await until(async () => await chip.innerText() === 'Full access'); await shot('trust-on')
  await p.fill('#text', 'Permission again'); await p.click('#send'); const c = await board(b => b.turns.length === 2 && b.status === 'idle'); assert.equal(c.asks.length, 0); assert.equal(prompts().length, 2)
  await chip.click(); assert.equal(await p.locator('#pop [data-trust=free]').getAttribute('aria-checked'), 'true'); await shot('trust-menu')
  await p.getByText('Use this for new canvases too').click(); assert.equal(await p.evaluate(() => localStorage.trust), 'free')
  await chip.click(); await p.click('#pop [data-trust=normal]'); await board(b => b.trust === 'normal'); await until(async () => await chip.innerText() === 'Ask first')
  await p.fill('#text', 'Permission three'); await p.click('#send'); await board(b => b.asks.length === 1)
  await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(400); await shot('trust-phone'); assert.ok(await chip.isVisible()); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.click('.ask .full'); await board(b => b.trust === 'free' && !b.asks.length); await p.waitForTimeout(400); await shot('trust-phone-on')
})
