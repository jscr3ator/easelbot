import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { flow, until } from './flow.mjs'

const html = `<!doctype html>
<html><head><title>Race</title></head>
<body>
  <main>
    <h1 class="big">Every tenth</h1>
    <div class="pill reveal"><i class="dot"></i><span>Live</span></div>
    <ul>
      <li>Bahrain</li>
      <li>Miami</li>
      <li>Monaco</li>
    </ul>
    <p id="clock">1:12</p>
  </main>
  <script>
    document.querySelectorAll('.reveal').forEach(n => n.classList.add('seen'))
    document.getElementById('clock').textContent = '1:13'
  </script>
</body></html>
`
async function design(t) {
  const f = await flow(t, { reducedMotion: 'reduce' }), { p } = f
  await f.send('Write site')
  const b = await f.board(b => b.turns[0]?.reply && b.status === 'idle'), file = b.dir + '/index.html'
  writeFileSync(file, html)
  await p.click('#look-one'); await p.click('.vm-i[data-view=studio]')
  const page = p.frameLocator('iframe[title="Page preview"]'), read = () => readFileSync(file, 'utf8')
  await page.locator('easelbot-outline').waitFor({ state: 'attached' })
  const bin = p.locator('.st-bin'), save = p.locator('.st-save')
  const saved = async what => { await save.click(); await until(() => read() === what, 'the file'); await save.waitFor({ state: 'hidden' }); await page.locator('easelbot-outline').waitFor({ state: 'attached' }) }
  return { ...f, page, read, bin, save, saved, file }
}

test('delete with the button and the key, undo, save, and undo after saving', async t => {
  const { p, page, read, bin, save, saved, shot } = await design(t)
  const pill = page.locator('.pill'), miami = page.getByText('Miami')
  assert.equal(await bin.count(), 0)
  await page.locator('.pill span').click(); await p.locator('.st-trail button').last().click()
  await bin.waitFor(); await shot('delete'); await bin.click()
  await pill.waitFor({ state: 'hidden' }); assert.equal(await bin.count(), 0); assert.equal(read(), html)
  await p.keyboard.press('Control+z')
  await pill.waitFor(); await bin.waitFor()
  await p.getByLabel('Redo', { exact: true }).click(); await pill.waitFor({ state: 'hidden' })
  // The middle one of three that look the same, with the key, right on the page.
  await miami.click(); await p.locator('.st-panel h2', { hasText: 'List item' }).waitFor(); await p.evaluate(() => document.activeElement.tagName).then(n => assert.equal(n, 'IFRAME')); await p.keyboard.press('Delete')
  await miami.waitFor({ state: 'hidden' }); assert.equal(await save.textContent(), 'Save 2')
  await p.keyboard.press('Control+z'); await miami.waitFor()
  await p.keyboard.press('Control+Shift+z'); await miami.waitFor({ state: 'hidden' })
  const less = html.replace('    <div class="pill reveal"><i class="dot"></i><span>Live</span></div>\n', '').replace('      <li>Miami</li>\n', '')
  await saved(less)
  await until(async () => await page.locator('li').count() === 2, 'the saved page') // the preview loads again after saving
  assert.equal(await bin.count(), 0)
  await p.getByLabel('Undo', { exact: true }).click(); await until(() => read() === html, 'undo'); await miami.waitFor()
  await p.getByLabel('Redo', { exact: true }).click(); await until(() => read() === less, 'redo'); await miami.waitFor({ state: 'hidden' })
})

test('typing never deletes, a change inside something deleted goes with it, and a page that breaks can be put back', async t => {
  const { p, page, read, bin, save, saved, errors } = await design(t)
  await page.locator('.big').click()
  const text = p.getByLabel('Text', { exact: true }); await text.fill('Every tenths'); await text.press('End'); await text.press('Backspace'); await text.press('Delete')
  await page.getByText('Every tenth', { exact: true }).waitFor(); assert.ok(await page.locator('.big').isVisible())
  await page.locator('.big').dblclick(); await p.keyboard.press('End'); await p.keyboard.press('Backspace'); await p.keyboard.press('Enter')
  await page.getByText('Every tent', { exact: true }).waitFor(); await bin.waitFor()
  await bin.click(); await page.locator('.big').waitFor({ state: 'hidden' })
  const less = html.replace('    <h1 class="big">Every tenth</h1>\n', '')
  await saved(less)
  assert.equal(await p.locator('.st-note').isVisible(), false)
  await page.locator('#clock').click(); await bin.click(); await save.click()
  await p.getByText('Put it back').click()
  await until(() => read() === less, 'put back'); await page.locator('#clock').waitFor()
  assert.ok(errors.length && errors.every(e => /null/.test(e))); errors.length = 0
})
