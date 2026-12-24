// What a person sees when a new version is ready, and when there is no browser for the pictures yet.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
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
test('without a browser for the pictures it gets one, and says so when that fails', async t => {
  let asked = 0; const s = createServer((q, r) => { asked++; r.writeHead(404).end() }); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); t.after(() => s.close())
  const { p } = await flow(t, { more: { EASELBOT_BROWSER: 'own', PLAYWRIGHT_DOWNLOAD_HOST: 'http://127.0.0.1:' + s.address().port } }), box = p.locator('#first .need')
  await box.getByText('No browser yet').waitFor({ timeout: 20000 }); assert.ok(asked); if (process.env.FLOW_SHOTS) await p.screenshot({ path: process.env.FLOW_SHOTS + '/update-browser.png' }); const n = asked; await box.getByRole('button', { name: 'Try again' }).click(); await until(() => asked > n, 'another try')
})
