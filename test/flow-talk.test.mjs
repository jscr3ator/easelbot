// Talk in the real app, typed instead of spoken: the wall, moving around, circling a part by its name, and nothing started by accident.
import test from 'node:test'
import assert from 'node:assert/strict'
import { flow, until } from './flow.mjs'
const now = p => p.locator('.tk-now').textContent(), tell = async (p, t) => { if (await p.locator('.tk-type').isHidden()) await p.click('.tk-t'); await p.fill('.tk-type input', t); await p.keyboard.press('Enter') }
test('canvases on a wall, opened and left by voice, and a stray sentence starts nothing', async t => {
  const { p, state, shot, prompts, visit } = await flow(t, { count: 4, viewport: { width: 1366, height: 850 } }); assert.equal(await p.locator('.bots button').allTextContents().then(l => l.join()), 'Easelbot,Askbot')
  await p.evaluate(() => document.querySelector('#to-talk').click()); await p.waitForSelector('.tk-card[data-mid]'); assert.equal(await p.locator('.tk-card').count(), 4); assert.ok(await p.locator('#composer').isHidden()); await shot('talk-wall')
  assert.equal(await p.locator('.tk-card[data-mid] i').textContent(), '2'); await tell(p, 'next one'); await until(async () => await p.locator('.tk-card[data-mid] i').textContent() === '3'); await p.keyboard.press('Escape')
  await tell(p, 'the weather was nice yesterday'); await until(async () => /Say “make”/.test(await now(p))); assert.equal((await state()).boards.length, 4); assert.equal(prompts().length, 0)
  await tell(p, 'open the first one'); await p.waitForSelector('#title:visible'); assert.equal(await p.locator('#title').textContent(), 'Tea 3'); assert.ok(await p.locator('#composer').isHidden()); assert.ok(await p.locator('.tk-mic').isVisible()); assert.ok(await p.locator('#tools').isHidden())
  await tell(p, 'stop'); await until(async () => await now(p) === 'Nothing is running'); await tell(p, 'go back home'); await p.waitForSelector('.tk-card'); await p.click('.tk-mic'); await until(async () => /no speech program/.test(await now(p)))
  const q = await visit(undefined, p.context()); await q.waitForSelector('.tk-wall:visible'); await q.setViewportSize({ width: 390, height: 800 }); assert.ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await q.close()
  await p.click('#to-ease'); await p.waitForSelector('#text:visible'); assert.ok(await p.locator('.tk-mic').isHidden())
})
test('“make the title bigger” is circled on the picture and sent as their own words', async t => {
  const { p, board, send, shot, prompts } = await flow(t, { viewport: { width: 1366, height: 850 } }); await send('Write site'); const b = await board(b => b.frames.length && b.status === 'idle')
  await p.click('#back'); await p.evaluate(() => document.querySelector('#to-talk').click()); await tell(p, 'open number one and make the title bigger'); await p.waitForSelector('.tk-ring', { state: 'attached' }); await shot('talk-ring')
  const n = (await board(x => x.id === b.id && x.notes.length)).notes[0]; assert.equal(n.text, 'make the title bigger'); assert.equal(n.target, 'Green tea'); assert.ok(n.path.length > 50); await until(() => prompts().some(x => x.includes('make the title bigger'))); await p.waitForSelector('.tk-ring', { state: 'detached' })
})
test('a new canvas opens empty, and the first thing said gives it its name', async t => {
  const { p, board, prompts } = await flow(t); await p.evaluate(() => document.querySelector('#to-talk').click()); await tell(p, 'new canvas'); await p.waitForSelector('#title:visible'); const b = await board(b => b.title === 'New canvas'); assert.equal(b.turns.length, 0)
  await tell(p, 'make a tiny tea page'); await board(x => x.id === b.id && x.title !== 'New canvas' && x.turns.length === 1); await until(() => prompts().some(x => x.includes('make a tiny tea page') && x.includes('said this out loud')))
})
test('a circle you drew without typing is what “this” means, and “circle the title” keeps it in hand', async t => {
  const { p, board, send, shot, prompts } = await flow(t, { viewport: { width: 1366, height: 850 } }); await send('Write site'); const b = await board(b => b.frames.length && b.status === 'idle'); await p.evaluate(() => document.querySelector('#to-talk').click()).catch(() => {}); if (await p.locator('.tk-mic').isHidden()) { await p.click('#back'); await p.evaluate(() => document.querySelector('#to-talk').click()); await p.waitForSelector('.tk-card'); await tell(p, 'open number one') }
  await p.waitForSelector('.frame .pic'); await p.waitForTimeout(900); const r = await p.locator('.frame .pic').last().boundingBox(), at = (x, y) => [r.x + r.width * x, r.y + r.height * y]; await p.mouse.move(...at(.1, .2)); await p.mouse.down(); for (const q of [[.2, .12], [.35, .15], [.4, .25]]) await p.mouse.move(...at(...q), { steps: 4 }); await p.mouse.up() // three quarters of a circle, never closed
  await p.waitForSelector('.tk-mine', { state: 'attached' }); assert.match(await now(p), /I see it/); assert.equal(await p.locator('.note-in').count(), 0); await tell(p, 'can you see my circle'); await until(async () => /Yes, I see your circle/.test(await now(p))); assert.equal(prompts().filter(x => /see my circle/.test(x)).length, 0)
  await p.click('.tk-mic'); await tell(p, 'make this green'); const n = (await board(x => x.id === b.id && x.notes.length === 1)).notes[0]; assert.equal(n.text, 'make this green'); assert.ok(n.path.length < 40); await p.waitForSelector('.tk-mine', { state: 'detached' }); await board(x => x.id === b.id && x.status === 'idle')
  await tell(p, 'circle the title'); await until(async () => /Green tea/.test(await now(p))); await p.waitForSelector('.tk-mine', { state: 'attached' }); await shot('talk-kept'); assert.equal((await board(x => x.id === b.id)).notes.length, 1); await tell(p, 'make it huge'); const m = (await board(x => x.id === b.id && x.notes.length === 2)).notes[1]; assert.equal(m.target, 'Green tea')
})
test('“use it here” presses that button, and small talk starts nothing', async t => {
  const { p, board, send, prompts } = await flow(t, { viewport: { width: 1366, height: 850 } }); await send('Write site'); const b = await board(b => b.frames.length && b.status === 'idle'); await p.click('#back'); await p.evaluate(() => document.querySelector('#to-talk').click()); await p.waitForSelector('.tk-card'); await tell(p, 'open number one'); await p.waitForSelector('.frame .use-it'); const had = prompts().length
  await tell(p, 'can you use it here?'); await p.waitForSelector('.frame.using'); await until(async () => /It’s live/.test(await now(p))); await tell(p, 'done'); await p.waitForSelector('.frame.using', { state: 'detached' }); await tell(p, 'hello'); await tell(p, 'move it to the right view'); await p.waitForTimeout(400); assert.equal(prompts().length, had); assert.equal((await board(x => x.id === b.id)).notes.length, 0)
})
