// The whole way: make an account on the website, connect this computer, and open the canvas from another device. The website must not be able to open the box.
import test from 'node:test'
import assert from 'node:assert/strict'
import { cloud } from './cloud-stand-in.mjs'
import { flow, until } from './flow.mjs'
import { gather } from '../scripts/site.mjs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('an account reaches the canvases from another device, and the key to the box never leaves the browser', async t => {
  const dir = gather(mkdtempSync(join(tmpdir(), 'easelbot-site-'))), c = await cloud(dir); t.after(() => { c.close(); rmSync(dir, { recursive: true, force: true }) }); const site = 'http://127.0.0.1:' + c.port
  const { p, base, key, send, board } = await flow(t), api = (method, path, data) => p.request.fetch(base + path, { method, data, headers: { authorization: 'Bearer ' + key } }).then(r => r.json())
  await send('Tea shop'); await board(b => b.turns[0]?.reply); assert.equal((await api('PUT', '/api/far', { url: site, on: true })).state, 'on'); const { link } = await api('POST', '/api/far', { account: true }); assert.ok(link.startsWith(site + '/add#'), link)
  const browser = p.context().browser(), sent = [], device = async () => { const x = await browser.newContext({ viewport: { width: 1024, height: 768 } }); x.setDefaultTimeout(8000); const q = await x.newPage(); q.on('request', r => r.url().startsWith(site) && sent.push(r.url() + ' ' + (r.postData() || ''))); return q }
  const sign = async (q, button) => { await q.getByPlaceholder('Email or name').fill('ada@example.com'); await q.getByPlaceholder('Password').fill('a long test sentence'); await q.getByRole('button', { name: button, exact: true }).click() }
  const one = await device(); await one.goto(link); await sign(one, 'Create account'); await one.getByRole('button', { name: 'Connect', exact: true }).click(); await one.getByText('You’re connected').waitFor()
  const two = await device(); await two.goto(site + '/open'); if (await two.getByRole('button', { name: 'Sign in', exact: true }).count() > 1) await two.getByRole('button', { name: 'Sign in', exact: true }).last().click(); await sign(two, 'Sign in'); await two.waitForSelector('#tiles .cover'); assert.match(await two.locator('#tiles').textContent(), /Tea shop/)
  // “My computers” leads to the list, not to the front page of the website, and from there back in.
  await two.getByRole('button', { name: 'My computers', exact: true }).click(); await two.waitForURL(site + '/open?all'); await two.getByRole('heading', { name: 'Your canvases', exact: true }).waitFor(); await two.locator('.far-l li.on a').click(); await two.waitForSelector('#tiles .cover')
  const mine = await two.evaluate(() => JSON.parse(localStorage.account)), places = await two.evaluate(() => JSON.parse(localStorage.places)); assert.ok(mine.lock && places[0].key); assert.ok(sent.some(x => x.includes('/account/open')) && sent.some(x => x.includes('/account/save')))
  for (const x of sent) { assert.ok(!x.includes(mine.lock) && !/"lock"/.test(x), x.slice(0, 200)); assert.ok(!x.includes('a long test sentence')); assert.ok(!x.includes(places[0].key)); assert.ok(!x.includes(link.split('.').at(-2)), 'the ticket') }
  const [{ kept }] = c.env.ACCOUNTS.all.values(); assert.ok(!JSON.stringify([...kept]).includes(mine.lock)); await until(async () => (await api('GET', '/api/people')).devices.length === 2 || (await api('GET', '/api/people')).devices.length === 1)
  // Taken back on the computer: the other device is out at once.
  const { devices } = await api('GET', '/api/people'); for (const d of devices) await api('DELETE', '/api/far', { id: d.id }); await two.reload(); await two.getByText('You no longer have access').waitFor()
})
