// Picking the folder to work in, by clicking: in a browser, and through the window of the downloaded app.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { flow, until } from './flow.mjs'
test('in a browser the folder is picked from a list, or typed, and nothing changes when it is closed', async t => {
  const { p, home, base, key, send, board, shot, errors } = await flow(t, { reducedMotion: 'reduce' }); mkdirSync(join(home, 'Desktop/Tea shop/pages'), { recursive: true }); mkdirSync(join(home, 'Desktop/Another'))
  const tag = p.locator('#opts [data-key=folder]'), use = p.getByRole('button', { name: 'Use this folder' }), row = n => p.locator('.fo-l .mi', { hasText: n })
  await p.click('#in-folder'); await row('Desktop').waitFor(); assert.ok(await use.isDisabled(), 'not the whole home folder'); await shot('folders-home'); await p.keyboard.press('Escape'); assert.equal(await tag.count(), 0)
  await p.click('#in-folder'); await p.locator('.fo-p').getByText('Desktop').click(); await row('Tea shop').waitFor(); await shot('folders'); await row('Tea shop').click(); await row('pages').waitFor(); await row('Up one folder').click(); await row('Another').waitFor(); await row('Tea shop').click(); await row('pages').waitFor(); await use.click()
  assert.equal(await tag.innerText(), 'Tea shop'); await shot('folders-picked'); await p.click('#in-folder'); await row('pages').waitFor(); await p.locator('.fo input').fill(home + '/nothing'); await use.click(); await p.locator('.fo-w').getByText('does not exist').waitFor(); await p.keyboard.press('Escape'); assert.equal(await tag.innerText(), 'Tea shop')
  await send('Brew one'); const b = await board(b => b.turns[0]?.reply); assert.equal(b.dir, join(home, 'Desktop/Tea shop')); assert.ok(await p.locator('#in-folder').isHidden()); assert.ok(await p.locator('#attach').isVisible())
  const ask = (data, who = key) => p.request.post(base + '/api/disk', { data, headers: { authorization: 'Bearer ' + who } }).then(r => r.status()); assert.equal(await ask({}, 'wrong'), 401); assert.equal(await ask({ native: true }), 409); assert.ok(errors.every(e => /status of [45]\d\d .*\/api\/disk$/.test(e)), errors.join()); errors.length = 0
})
test('the app opens the window of the computer, one at a time, and closing it changes nothing', async t => {
  const heard = []; let child; const { p, home, shot, errors } = await flow(t, { reducedMotion: 'reduce', userAgent: 'Mozilla/5.0 Chrome/140 Electron/45.8.2 Safari/537.36', more: { EASELBOT_DESKTOP: '1' }, line: { hear(m) { child = this; if (m.pick) heard.push(m) } } }), tag = p.locator('#opts [data-key=folder]'), answer = picked => child.send({ picked }); mkdirSync(join(home, 'Tea shop'))
  await p.click('#in-folder'); await until(() => heard.length === 1); await p.click('#in-folder'); await p.waitForTimeout(150); assert.equal(heard.length, 1); answer(null); await until(() => p.locator('#in-folder:not([aria-busy])').count()); assert.equal(await tag.count(), 0)
  await p.click('#in-folder'); await until(() => heard.length === 2); answer(join(home, 'Tea shop')); await until(async () => await tag.count() === 1); assert.equal(await tag.innerText(), 'Tea shop')
  await p.click('#in-folder'); await until(() => heard.length === 3); assert.equal(heard[2].at, join(home, 'Tea shop')); answer(home); await p.locator('#toast.on').getByText('not your whole home folder').waitFor(); assert.equal(await tag.innerText(), 'Tea shop')
  await p.click('#plus'); await p.locator('#pop .mi').filter({ hasText: 'Use an existing folder' }).click(); await p.locator('.fo-n').waitFor(); await shot('folders-app'); await p.locator('.fo-n').click(); await until(() => heard.length === 4); child.send({ picked: null, wrong: 'no portal' }); await p.locator('#toast.on').getByText('Paste the path').waitFor()
  await p.locator('.fo input').fill(''); await p.keyboard.press('Enter'); await until(async () => await tag.count() === 0); assert.ok(errors.every(e => /status of [45]\d\d .*\/api\/disk$/.test(e)), errors.join()); errors.length = 0
})
test('files come through the paperclip, and a dropped folder is not taken for a file', async t => {
  const { p, home, shot } = await flow(t, { reducedMotion: 'reduce' }); const chooser = p.waitForEvent('filechooser'); await p.click('#attach'); await (await chooser).setFiles([{ name: 'tea.txt', mimeType: 'text/plain', buffer: Buffer.from('Tea') }]); await p.locator('#gave').getByText('tea.txt').waitFor(); await shot('folders-files')
  const c = await p.context().newCDPSession(p); mkdirSync(join(home, 'Dropped')); const data = { items: [], files: [join(home, 'Dropped')], dragOperationsMask: 1 }; for (const type of ['dragEnter', 'dragOver', 'drop']) await c.send('Input.dispatchDragEvent', { type, x: 500, y: 300, data })
  await p.locator('.fo-l').waitFor(); assert.equal(await p.locator('.gift').count(), 1); assert.deepEqual(readdirSync(join(home, 'Dropped')), []); await p.keyboard.press('Escape'); await p.click('#gave [aria-label*="tea"]'); assert.ok(await p.locator('#gave').isHidden())
})
