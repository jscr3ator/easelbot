import test from 'node:test'
import assert from 'node:assert/strict'
import { flow } from './flow.mjs'

test('a link shows up also when the clipboard never answers', async t => {
  const { p, send, board } = await flow(t, { reducedMotion: 'reduce' }); await send('Tea shop'); await board(b => b.turns[0]?.reply)
  await p.evaluate(() => { navigator.clipboard.writeText = () => new Promise(() => {}) })
  await p.click('#share'); await p.fill('.sh-in input', 'Mia'); await p.getByText('Get link').click()
  assert.match(await p.locator('.sh-new code').textContent(), /^http/)
})
