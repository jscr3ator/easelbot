import test from 'node:test'
import assert from 'node:assert/strict'
import { flow } from './flow.mjs'

test('a canvas opens out of its picture and closes back into it, however fast it is pressed', async t => {
  const { p } = await flow(t, { count: 5, reducedMotion: 'no-preference', viewport: { width: 1600, height: 900 } })
  await p.waitForSelector('#tiles .cover')
  const row = await p.$$eval('#tiles [data-key]', l => l.filter(n => Math.abs(n.getBoundingClientRect().top - l[0].getBoundingClientRect().top) < 4).length)
  assert.equal(row, 4, 'a wide window shows four projects in a row')
  await p.evaluate(() => { const start = document.startViewTransition.bind(document); window.moved = []; document.startViewTransition = f => { const v = start(f); v.ready.then(() => moved.push(document.getAnimations().map(a => a.effect?.pseudoElement).filter(x => x?.includes('group(e-open)')).length > 0), () => {}); return v } })
  const title = await p.locator('#tiles [data-key] .cover').first().getAttribute('aria-label')
  await p.locator('#tiles .cover').first().click()
  await p.waitForFunction(n => document.querySelector('#title').checkVisibility() && n.includes(document.querySelector('#title').textContent), title)
  await p.waitForTimeout(800)
  await p.click('#back'); await p.waitForFunction(() => document.querySelector('#tiles').checkVisibility()); await p.waitForTimeout(800)
  assert.deepEqual(await p.evaluate(() => moved), [true, true])
  await p.evaluate(() => { document.querySelectorAll('#tiles .cover')[1].click(); document.querySelector('#back').click(); document.querySelectorAll('#tiles .cover')[2].click() })
  const third = await p.locator('#tiles [data-key] .cover').nth(2).getAttribute('aria-label'); await p.waitForTimeout(900)
  assert.ok(third.includes(await p.locator('#title').textContent()), 'the last one pressed is open')
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('*')].filter(n => n.style.viewTransitionName).length), 0)
})
