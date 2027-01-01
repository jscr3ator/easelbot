// What a person sees when a new version is ready, and when there is no browser for the pictures yet.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { flow, until } from './flow.mjs'
test('the app says when a new version is ready, restarts when asked, and can be told not to', async t => {
  const heard = []; let child; const { p, base, key } = await flow(t, { more: { EASELBOT_DESKTOP: '1' }, line: { hear(m) { child = this; heard.push(m) } } }), api = (path, data) => p.request.post(base + path, { data, headers: { authorization: 'Bearer ' + key } })
  await until(() => heard.length); assert.deepEqual(heard, [{ auto: true }]); assert.ok(await p.locator('#fresh').isHidden())
  await p.click('#home-menu'); await p.locator('#pop .mi').filter({ hasText: 'Setup' }).click(); await p.click('[data-tab=prefs]'); const box = p.locator('#updates'); await box.getByText('Easelbot ' + (await import('../package.json', { with: { type: 'json' } })).default.version, { exact: true }).waitFor()
  await box.getByRole('button', { name: 'Check now' }).click(); await until(() => heard.some(m => m.check)); await box.getByText('Looking for a newer one').waitFor(); child.send({ update: { state: 'getting', version: '9.9.9', percent: 40 } }); await box.getByText('Getting 9.9.9, 40%').waitFor()
  await box.getByRole('switch').click(); await until(() => heard.some(m => m.auto === false)); await p.reload(); await p.waitForSelector('#home-menu'); child.send({ update: { state: 'ready', version: '9.9.9' } })
  const fresh = p.locator('#fresh'); await fresh.waitFor(); assert.doesNotMatch(await p.locator('#first').innerText(), /null/); assert.notEqual(...await fresh.evaluate(n => [getComputedStyle(n).color, getComputedStyle(n).backgroundColor])); if (process.env.FLOW_SHOTS) await p.screenshot({ path: process.env.FLOW_SHOTS + '/update-home.png' }); await p.click('#home-menu'); await p.getByText('Restart to update').waitFor(); await p.locator('#pop .mi').filter({ hasText: 'Setup' }).click(); await p.click('[data-tab=prefs]'); assert.equal(await box.getByRole('switch').getAttribute('aria-checked'), 'false'); if (process.env.FLOW_SHOTS) await p.screenshot({ path: process.env.FLOW_SHOTS + '/update-setup.png' })
  await p.keyboard.press('Escape'); await fresh.click(); await until(() => heard.some(m => m.install)); assert.equal(await fresh.textContent(), 'Restarting…')
  assert.equal((await p.request.post(base + '/api/app', { data: { do: 'install' } })).status(), 401); assert.ok((await api('/api/app', { do: 'nothing' })).ok())
})
test('a new version announces itself after a start, also on a canvas, and Later leaves only the button', async t => {
  const heard = []; let child; const { p, send, board, base, key } = await flow(t, { reducedMotion: 'reduce', more: { EASELBOT_DESKTOP: '1' }, line: { hear(m) { child = this; heard.push(m) } } }), api = (path, data) => p.request.post(base + path, { data, headers: { authorization: 'Bearer ' + key } }), card = p.locator('#newer'), top = p.locator('#fresh-top'), any = p.locator('#fresh:visible, #fresh-top:visible'), shot = n => process.env.FLOW_SHOTS && p.screenshot({ path: `${process.env.FLOW_SHOTS}/newer-${n}.png` }); await until(() => heard.length)
  assert.ok(await card.isHidden()); child.send({ update: { state: 'getting', version: '9.9.9', percent: 40 } }); await card.getByText('Easelbot 9.9.9 is out').waitFor(); await card.getByText('40%').waitFor(); assert.equal(await card.getByText('Update now').count(), 0); assert.equal(await card.getByRole('link').getAttribute('href'), 'https://easelbot.com/updates#9.9.9')
  child.send({ update: { state: 'ready', version: '9.9.9' } }); await card.getByText('Update now').waitFor(); await shot('home')
  await send('Pause here'); await top.waitFor(); await until(() => card.isHidden()); await p.click('#back'); await card.getByText('still working').waitFor(); await shot('busy'); const b = await board(b => b.status === 'working'); await api(`/api/boards/${b.id}/stop`, {}); await card.getByText('Your projects stay').waitFor(); assert.equal(await any.count(), 1)
  await card.getByText('Later').click(); assert.ok(await card.isHidden()); await p.reload(); await any.waitFor(); assert.ok(await card.isHidden())
  await p.evaluate(() => sessionStorage.clear()); await p.reload(); await card.getByText('Update now').click(); await until(() => heard.some(m => m.install)); await until(async () => await any.innerText() === 'Restarting…')
  child.send({ update: { state: 'page', version: '9.9.9' } }); await card.waitFor()
})
test('without a browser for the pictures it gets one, and says so when that fails', async t => {
  let asked = 0; const s = createServer((q, r) => { asked++; r.writeHead(404).end() }); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); t.after(() => s.close())
  const { p } = await flow(t, { more: { EASELBOT_BROWSER: 'own', PLAYWRIGHT_DOWNLOAD_HOST: 'http://127.0.0.1:' + s.address().port } }), box = p.locator('#first .need')
  await box.getByText('No browser yet').waitFor({ timeout: 20000 }); assert.ok(asked); if (process.env.FLOW_SHOTS) await p.screenshot({ path: process.env.FLOW_SHOTS + '/update-browser.png' }); const n = asked; await box.getByRole('button', { name: 'Try again' }).click(); await until(() => asked > n, 'another try')
})
test('the large new version tells what it brings once, and never again', async t => {
  const f = await flow(t, { count: 2, more: { EASELBOT_NEWS: '' } }), { p } = f, box = p.locator('#news'); await box.getByRole('heading', { name: 'Meet Askbot' }).waitFor()
  assert.equal(JSON.parse(readFileSync(join(f.home, 'setup.json'), 'utf8')).met, '1.0', 'it is remembered as soon as it is seen'); assert.match(await box.getByRole('link').getAttribute('href'), /^https:\/\/easelbot\.com\/updates#1\.0\.\d+$/)
  await until(() => box.locator('video').evaluate(v => !v.hasAttribute('src') || v.readyState > 1 && !v.error), 'its film, or its picture where the clip cannot be played'); if (process.env.FLOW_SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: process.env.FLOW_SHOTS + '/news.png' }); await p.emulateMedia({ colorScheme: 'dark' }); await p.screenshot({ path: process.env.FLOW_SHOTS + '/news-dark.png' }); await p.setViewportSize({ width: 375, height: 760 }); await p.screenshot({ path: process.env.FLOW_SHOTS + '/news-phone.png' }); await p.setViewportSize({ width: 1024, height: 768 }) }
  assert.deepEqual(await box.locator('video').evaluate(async v => { v.dispatchEvent(new Event('error')); await new Promise(r => setTimeout(r, 100)); return [v.getAttribute('src'), v.error, v.getAttribute('poster')] }), [null, null, '/news.webp'], 'a clip that fails leaves the picture')
  await p.keyboard.press('Escape'); await until(async () => !await box.count()); await p.reload(); await p.waitForSelector('#who b', { state: 'attached' }); await p.waitForTimeout(500); assert.equal(await box.count(), 0)
  await f.stop(); await f.start(); await p.reload(); await p.waitForSelector('#who b', { state: 'attached' }); await p.waitForTimeout(500); assert.equal(await box.count(), 0)
})
test('from what is new straight to Askbot', async t => {
  const { p } = await flow(t, { count: 1, more: { EASELBOT_NEWS: '' } }); await p.locator('#news').getByRole('button', { name: 'Try Askbot' }).click(); await p.waitForSelector('body.asking'); assert.equal(await p.locator('#news').count(), 0)
})
test('whoever starts with the large new version is not told what changed', async t => {
  const { p, home } = await flow(t, { more: { EASELBOT_NEWS: '' } }); await p.waitForTimeout(500); assert.equal(await p.locator('#news').count(), 0); assert.equal(JSON.parse(readFileSync(join(home, 'setup.json'), 'utf8')).met, '1.0')
})
