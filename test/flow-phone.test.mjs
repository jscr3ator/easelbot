// A phone scans the code on the computer and is in, without an account.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cloud } from './cloud-stand-in.mjs'
import { flow, until } from './flow.mjs'
import { gather } from '../scripts/site.mjs'
import { squares } from '../public/qr.js'
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1'
test('a phone scans a code, works once, and can be signed out', async t => {
  const dir = gather(mkdtempSync(join(tmpdir(), 'easelbot-site-'))), c = await cloud(dir); t.after(() => { c.close(); rmSync(dir, { recursive: true, force: true }) }); const site = 'http://127.0.0.1:' + c.port
  const { p, base, key, send, board } = await flow(t), api = (method, path, data) => p.request.fetch(base + path, { method, data, headers: { authorization: 'Bearer ' + key } }).then(r => r.json()), devices = async () => (await api('GET', '/api/people')).devices.map(d => d.name)
  const send2 = () => one.reload().catch(() => {}); await send('Tea shop'); await board(b => b.turns[0]?.reply); await api('PUT', '/api/far', { url: site, on: false })
  const phone = async () => { const x = await p.context().browser().newContext({ viewport: { width: 390, height: 844 }, userAgent: iphone, hasTouch: true, isMobile: true }); x.setDefaultTimeout(8000); return x.newPage() }
  const code = async (words = 'Connect a phone') => { const got = p.waitForResponse(r => r.url().endsWith('/api/far') && r.request().method() === 'POST'); await p.getByRole('button', { name: words, exact: true }).click(); const { link } = await (await got).json(); await p.waitForSelector('#sharebox .aw-q svg'); return link }
  await p.click('#share'); await p.getByRole('button', { name: 'My other devices' }).click(); const link = await code(); assert.ok(link.startsWith(site + '/r/'), link)
  // What is drawn really is that link.
  const file = join(dir, 'code.png'); await p.emulateMedia({ colorScheme: 'dark' }); await p.locator('#sharebox .aw-q svg').screenshot({ path: file }); if (process.env.FLOW_SHOTS) await p.screenshot({ path: process.env.FLOW_SHOTS + '/qr-computer.png' })
  if (existsSync('/usr/bin/zbarimg')) assert.equal(execFileSync('/usr/bin/zbarimg', ['-q', '--raw', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(), link)
  const one = await phone(); await one.goto(link); await one.waitForSelector('#tiles .cover'); assert.ok(!one.url().includes('#')); if (process.env.FLOW_SHOTS) await one.screenshot({ path: process.env.FLOW_SHOTS + '/qr-phone.png' })
  await p.getByRole('heading', { name: 'Your other devices' }).waitFor(); assert.deepEqual(await devices(), ['iPhone']); if (process.env.FLOW_SHOTS) await p.screenshot({ path: process.env.FLOW_SHOTS + '/qr-list.png' })
  const thief = await phone(); await thief.goto(link); await thief.getByText('That link was already used').waitFor()
  await one.goto(site + '/open'); await one.waitForSelector('#tiles .cover') // back later, without a code
  // The same phone again stays one device; another iPhone is a second one.
  const again = await code('Connect another phone'); await one.goto('about:blank'); await one.goto(again); await one.waitForSelector('#tiles .cover'); assert.deepEqual(await devices(), ['iPhone'])
  await p.getByRole('heading', { name: 'Your other devices' }).waitFor(); const two = await phone(); await two.goto(await code('Connect another phone')); await two.waitForSelector('#tiles .cover'); await until(async () => (await devices()).join() === 'iPhone,iPhone 2', 'two phones')
  await p.getByRole('heading', { name: 'Your other devices' }).waitFor(); await p.locator('#sharebox li').filter({ hasText: 'iPhone 2' }).getByRole('button', { name: 'Sign out' }).click(); await until(async () => (await devices()).join() === 'iPhone', 'one phone left')
  await two.reload(); await two.getByText('You no longer have access').waitFor(); await one.reload(); await one.waitForSelector('#tiles .cover')
  // The website reached its limit for the day: the phone says so once and stops asking, and Easelbot itself keeps working.
  c.env.PER_DAY = '1'; let asks = 0; await send2(); await one.getByText('That’s it for today').waitFor(); if (process.env.FLOW_SHOTS) await one.screenshot({ path: process.env.FLOW_SHOTS + '/limit.png' }); one.on('websocket', () => asks++); await p.keyboard.press('Escape'); await p.waitForTimeout(3000); assert.equal(asks, 0)
  assert.equal((await api('GET', '/api/people')).far.state, 'full'); const r = await api('POST', '/api/far', { phone: true }); assert.match(r.error, /limit for today/); await send('Still here'); await board(b => b.turns.at(-1)?.reply)
})
test('codes grow with the link, and refuse what does not fit', () => { assert.equal(squares('hi').length, 21); assert.equal(squares('x'.repeat(170)).length, 53); assert.throws(() => squares('x'.repeat(500)), /too long/) })
