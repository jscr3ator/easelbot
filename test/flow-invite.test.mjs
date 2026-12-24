// The first link someone is sent works from anywhere, and still works at home when the website is gone.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cloud } from './cloud-stand-in.mjs'
import { flow } from './flow.mjs'
import { gather } from '../scripts/site.mjs'
const start = async (t, url) => { const was = process.env.EASELBOT_RELAY; process.env.EASELBOT_RELAY = url; try { return await flow(t) } finally { process.env.EASELBOT_RELAY = was } }
const share = async (p, name) => { await p.click('#share'); const where = p.getByLabel('From where'), first = await where.inputValue(); await p.fill('.sh-in input', name); await p.getByText('Get link').click(); await p.locator('.sh-new code').waitFor({ timeout: 9000 }); return [first, await p.locator('.sh-new code').textContent(), await where.inputValue()] }
test('the first link works from anywhere, until the owner says otherwise', async t => {
  const dir = gather(mkdtempSync(join(tmpdir(), 'easelbot-site-'))), c = await cloud(dir); t.after(() => { c.close(); rmSync(dir, { recursive: true, force: true }) }); const site = 'http://127.0.0.1:' + c.port, { p, send, board } = await start(t, site); await send('Tea shop'); await board(b => b.turns[0]?.reply)
  const [before, link, after] = await share(p, 'Mia'); assert.deepEqual([before, after], ['far', 'far']); assert.ok(link.startsWith(site + '/r/'), link)
  const g = await (await p.context().browser().newContext()).newPage(); g.setDefaultTimeout(8000); await g.goto(link); await g.click('#tiles .cover'); await g.waitForSelector('body.watching #title:visible')
  await p.getByLabel('From where').selectOption('near'); await p.waitForFunction(() => document.querySelector('[aria-label="From where"]').value === 'near'); await p.keyboard.press('Escape'); const [near, home] = await share(p, 'Leo'); assert.equal(near, 'near'); assert.ok(!home.startsWith(site), 'the choice stays')
})
test('without the website, a link still works on the same network', async t => { const { p, send, board } = await start(t, 'http://127.0.0.1:9'); await send('Tea shop'); await board(b => b.turns[0]?.reply); const [, link, after] = await share(p, 'Mia'); assert.match(link, /\/#t=/); assert.equal(after, 'near') })
