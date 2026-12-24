import test from 'node:test'
import assert from 'node:assert/strict'
import { studio } from './studio-stand-in.mjs'
import { field, history, moved } from '../public/studio/changes.js'
import { step } from '../public/studio/inspector.js'
import { rgba, hsv, ratio } from '../public/studio/color.js'

test('numbers keep their units, colours round trip and a shared rule cannot leak an individual edit', () => {
  assert.equal(step('1.25rem', 10, 'font-size'), '1.35rem')
  assert.equal(step('1', 1, 'opacity'), '1')
  assert.equal(step('0px', -1, 'margin-top'), '-1px')
  assert.equal(step('0px', -1, 'padding-left'), '0px')
  const color = [187, 84, 135, 99]
  assert.deepEqual(rgba(hsv(color)), color)
  assert.equal(ratio([0, 0, 0, 255], [255, 255, 255]), 21)
  const n = { name: 'Heading', key: 'h2:nth-of-type(1)', rules: [{ property: 'font-size', count: 3, selector: 'h2', value: '2em' }] }
  assert.equal(field(n, 'font-size', true, 'index.html').change.selector, 'h2')
  assert.equal(field(n, 'font-size', false, 'index.html').change.selector, n.key)
  assert.equal(field(n, 'font-size', false, 'index.html').base, '2em')
})

const label = (page, name) => page.getByLabel(name, { exact: true })
const click = (page, name) => label(page, name).click()
const waitText = (target, text) => target.evaluate((node, text) => new Promise(resolve => {
  const check = () => node.textContent === text || performance.now() > until ? resolve() : requestAnimationFrame(check)
  const until = performance.now() + 2000
  check()
}), text)
const waitStyle = (locator, property, value) => locator.evaluate((n, [p, v]) => new Promise((resolve, reject) => {
  const until = performance.now() + 2000
  function check() {
    const actual = getComputedStyle(n)[p]
    if (actual === v) resolve()
    else if (performance.now() >= until) reject(Error(actual + ' instead of ' + v))
    else requestAnimationFrame(check)
  }
  check()
}), [property, value])

test('real loader keeps unsaved text through updates, switching views and reloading, then saves, undoes and redoes', async t => {
  const { page, preview, calls, errors, docs } = await studio(t)
  const h1 = preview.locator('h1'), input = label(page, 'Text')
  await h1.click()
  await input.fill('Walk with us.')
  await waitText(h1, 'Walk with us.')
  assert.equal(await h1.textContent(), 'Walk with us.')
  await page.evaluate(() => views.sync())
  await page.waitForTimeout(300)
  assert.ok(await input.evaluate(n => document.activeElement === n))
  await page.evaluate(() => views.go('canvas'))
  await page.evaluate(() => views.go('studio'))
  await preview.getByText('Walk with us.').waitFor()
  assert.ok(calls.some(c => c.do === 'close'))
  await page.reload()
  await preview.getByText('Walk with us.').waitFor()
  await page.getByText('Save 1').click()
  await page.getByText('Save 1').waitFor({ state: 'hidden' })
  assert.match(docs()['index.html'], /Walk with us\./)
  const change = calls.find(c => c.do === 'save').changes[0]
  assert.deepEqual(change, { id: change.id, path: 'index.html', kind: 'text', before: 'Take the long way.', after: 'Walk with us.', nth: 0, count: 1, tag: 'h1' })
  await click(page, 'Undo')
  await preview.getByText('Take the long way.').waitFor()
  await click(page, 'Redo')
  await preview.getByText('Walk with us.').waitFor()
  assert.deepEqual(errors, [])
})

test('live variables, colour controls, keyboard steps and individual resets', async t => {
  const { page, preview, errors } = await studio(t)
  const h1 = preview.locator('h1')
  await click(page, 'Pine')
  await label(page, 'Hex colour').fill('#112233')
  await waitStyle(h1, 'color', 'rgb(17, 34, 51)')
  await page.keyboard.press('Escape')
  await click(page, 'Reset Pine')
  await waitStyle(h1, 'color', 'rgb(21, 62, 51)')
  await h1.click()
  await label(page, 'Size').press('Shift+ArrowUp')
  await waitStyle(h1, 'fontSize', '101.12px')
  await click(page, 'Text colour')
  await click(page, 'Paper')
  await page.getByText('Hard to read').waitFor()
  await page.keyboard.press('Escape')
  await page.getByText('Save 2').waitFor()
  await click(page, 'Reset Text colour')
  await waitStyle(h1, 'color', 'rgb(21, 62, 51)')
  await click(page, 'Undo')
  await waitStyle(h1, 'color', 'rgb(250, 248, 239)')
  await click(page, 'Redo')
  await waitStyle(h1, 'color', 'rgb(21, 62, 51)')
  await click(page, 'Reset Size')
  await page.locator('.st-save').waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
})

test('conflicts retain drafts, partial saves offer exactly the outstanding request and never send it', async t => {
  const state = await studio(t)
  const { page, preview, errors } = state
  await preview.locator('h1').click()
  await label(page, 'Text').fill('New heading')
  await label(page, 'Size').press('ArrowUp')
  assert.match(await page.evaluate(() => window.about), /On index\.html, Heading.*found with body/)
  state.error = 'Wait until the agent is done, then save.'
  await page.getByText('Save 2').click()
  await page.getByText(state.error).waitFor()
  state.error = ''
  await click(page, 'Dismiss')
  await click(page, 'Text colour')
  await click(page, 'Fern')
  await page.getByText('Save 3').click()
  await page.getByText('Let the agent do them').click()
  const text = await page.evaluate(() => window.told)
  assert.match(text, /#56795A/)
  assert.doesNotMatch(text, /New heading|font size/)
  assert.match(state.docs()['index.html'], /New heading/)
  assert.match(state.docs()['style.css'], /font-size: 7.81vw/)
  await page.getByText('Save 1').waitFor()
  assert.deepEqual(errors, [])
})

test('phone checks are separate, fixes select the affected element and change it live', async t => {
  const { page, preview, errors } = await studio(t, { extra: '<button style="width:15px;height:16px">Go</button>' })
  await click(page, 'Check')
  await page.getByText(/small to tap/).waitFor()
  assert.equal(await preview.locator('body').evaluate(() => innerWidth), 1280)
  await page.getByText('Fix', { exact: true }).first().click()
  await waitStyle(preview.locator('small').first(), 'fontSize', '14px')
  await page.getByText('Save 1').waitFor()
  await click(page, 'Phone · 390 px')
  await preview.locator('h1').click()
  assert.equal(await preview.locator('body').evaluate(() => innerWidth), 390)
  await click(page, 'Use')
  await preview.locator('.action').first().click()
  assert.equal(await preview.locator('body').evaluate(() => location.hash), '#walks')
  assert.deepEqual(errors, [])
})

test('scrubbing a label streams live sizes and one undo restores the whole gesture', async t => {
  const { page, preview, errors } = await studio(t)
  const h1 = preview.locator('h1')
  await h1.click()
  const label = page.getByText('Size', { exact: true })
  await label.waitFor()
  const box = await label.boundingBox()
  await page.mouse.move(box.x + 5, box.y + 8)
  await page.mouse.down()
  await h1.evaluate(n => {
    window.samples = []
    const watch = time => {
      const v = getComputedStyle(n).fontSize
      if (samples.at(-1)?.v !== v) samples.push({ time, v })
      if (!window.stopSampling) requestAnimationFrame(watch)
    }
    requestAnimationFrame(watch)
  })
  await label.evaluate((target, start) => new Promise(resolve => {
    let i = 1
    function drag() {
      target.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: start + ++i, buttons: 1 }))
      if (i === 91) requestAnimationFrame(() => requestAnimationFrame(resolve))
      else requestAnimationFrame(drag)
    }
    requestAnimationFrame(drag)
  }), box.x + 5)
  await page.mouse.up()
  const [initial, ...samples] = await h1.evaluate(() => { window.stopSampling = true; return samples })
  if (process.env.CI && samples.length < 2) t.diagnostic('This build machine drew no frames meanwhile, so the speed was not measured')
  else {
    const elapsed = samples.at(-1).time - samples[0].time
    const fps = 1000 * (samples.length - 1) / elapsed
    t.diagnostic('Setup to first change ' + (samples[0].time - initial.time).toFixed(1) + ' ms. ' + samples.length +
      ' distinct preview sizes in ' + elapsed.toFixed(1) + ' ms at ' + fps.toFixed(1) + ' fps')
    assert.ok(samples.length >= 60)
    if (!process.env.CI) assert.ok(samples.length >= 85 && fps > 55) // build machines have no graphics card
  }
  await click(page, 'Undo')
  await waitStyle(h1, 'fontSize', '99.84px')
  assert.deepEqual(errors, [])
})

test('on a small phone Save stays visible, switching widths respects media rules and the sheet can close', async t => {
  const { page, preview, errors } = await studio(t, { size: [340, 720] })
  await preview.locator('h1').click()
  await label(page, 'Size').press('Shift+ArrowUp')
  await waitStyle(preview.locator('h1'), 'fontSize', '62.79px')
  const bar = page.locator('.st-bar')
  assert.ok(await bar.evaluate(n => n.scrollWidth <= n.clientWidth))
  await label(page, 'Screen size').selectOption('1280')
  await waitStyle(preview.locator('h1'), 'fontSize', '99.84px')
  await label(page, 'Screen size').selectOption('390')
  await waitStyle(preview.locator('h1'), 'fontSize', '62.79px')
  await click(page, 'Collapse inspector')
  assert.ok(await label(page, 'Inspector').isHidden())
  await click(page, 'Pick')
  assert.ok(await label(page, 'Inspector').isVisible())
  assert.deepEqual(errors, [])
})

test('a shared heading edit changes all matches and a picture can be replaced and reset', async t => {
  const { page, preview, errors } = await studio(t)
  const titles = preview.locator('h3')
  await titles.first().click()
  await click(page, 'All like this')
  await label(page, 'Size').press('ArrowUp')
  await waitStyle(titles.last(), 'fontSize', '35px')
  await click(page, 'Reset Size')
  await waitStyle(titles.first(), 'fontSize', '34px')
  const picture = preview.locator('figure img')
  await picture.click()
  await label(page, 'File').selectOption('/forest.svg')
  await preview.locator('figure img[src="/forest.svg"]').waitFor()
  await click(page, 'Reset File')
  await preview.locator('figure img[src="ridge.svg"]').waitFor()
  assert.deepEqual(errors, [])
})

test('empty project explains what happened and returns to canvas', async t => {
  const state = await studio(t)
  state.error = 'There is no page yet.'
  await state.page.reload()
  await state.page.getByText(state.error).waitFor()
  await state.page.getByRole('button', { name: 'Back to canvas' }).click()
  assert.equal(await state.page.evaluate(() => views.plain()), true)
  assert.deepEqual(state.errors, [])
})

test('what waits to be saved follows its element when an earlier one was deleted', () => {
  assert.equal(moved('body > ul:nth-of-type(1) > li:nth-of-type(3) > b:nth-of-type(1)', 'body > ul:nth-of-type(1) > li:nth-of-type(2)'), 'body > ul:nth-of-type(1) > li:nth-of-type(2) > b:nth-of-type(1)')
  for (const key of ['body > ul:nth-of-type(1) > li:nth-of-type(1)', 'body > ul:nth-of-type(1) > a:nth-of-type(3)', 'body > ul:nth-of-type(2) > li:nth-of-type(3)']) assert.equal(moved(key, 'body > ul:nth-of-type(1) > li:nth-of-type(2)'), key)
  assert.equal(moved('body > p:nth-of-type(2) > b:nth-of-type(1)', 'body > p:nth-of-type(2)'), null)
  const kept = new Map(); globalThis.sessionStorage = { getItem: k => kept.get(k), setItem: (k, v) => kept.set(k, v), removeItem: k => kept.delete(k) }
  const h = history('x', () => {}, () => {}, () => {}), li = n => 'body > li:nth-of-type(' + n + ')'; h.replay('index.html')
  const put = (type, n) => h.edit({ id: type + ':' + li(n), base: '', live: { type, key: li(n) }, change: { kind: type, before: '' } }, 'x')
  put('remove', 1); put('remove', 3); put('text', 3); put('text', 4)
  assert.deepEqual(h.covered(), [{ id: 'index.html:text:' + li(3), by: 'index.html:remove:' + li(3) }])
  h.saved(['index.html:remove:' + li(1), 'index.html:remove:' + li(3)])
  assert.deepEqual([...h.pending].map(([id, t]) => [id, t.id, t.live.key]), [['index.html:text:' + li(2), 'index.html:text:' + li(2), li(2)]])
  delete globalThis.sessionStorage
})
