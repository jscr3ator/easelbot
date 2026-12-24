// A phone that is left alone lets go of its line.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cloud } from './cloud-stand-in.mjs'
import { flow, until } from './flow.mjs'
import { gather } from '../scripts/site.mjs'
const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1'
test('a phone nobody touches lets go of its line, and one press brings it back with the news', async t => {
  const dir = gather(mkdtempSync(join(tmpdir(), 'easelbot-site-'))), c = await cloud(dir); t.after(() => { c.close(); rmSync(dir, { recursive: true, force: true }) }); const site = 'http://127.0.0.1:' + c.port, people = () => c.env.ROOMS.getByName('hall 0').count()
  const { p, base, key, send, board } = await flow(t), api = (method, path, data) => p.request.fetch(base + path, { method, data, headers: { authorization: 'Bearer ' + key } }).then(r => r.json())
  await send('Tea shop'); await board(b => b.turns[0]?.reply); await api('PUT', '/api/far', { url: site, on: true }); const { link } = await api('POST', '/api/far', { phone: true })
  const x = await p.context().browser().newContext({ viewport: { width: 390, height: 844 }, userAgent: iphone, hasTouch: true, isMobile: true }); x.setDefaultTimeout(8000); const q = await x.newPage(); await q.clock.install(); const pass = async minutes => { for (let i = 0; i < minutes * 4; i++) { await q.clock.runFor(15000); await new Promise(r => setTimeout(r, 25)) } }; await q.goto(link); await q.waitForSelector('#tiles .cover'); await until(() => people() === 1, 'the phone is there')
  await pass(8); assert.equal(people(), 1, 'eight minutes are fine'); await pass(3); await q.getByText('Frozen while you were away').waitFor(); await until(() => people() === 0, 'the place is free'); assert.notEqual(...await q.evaluate(() => { const c = getComputedStyle(document.querySelector('.veil .btn')); return [c.color, c.backgroundColor] }), 'the button can be read'); if (process.env.FLOW_SHOTS) await q.screenshot({ path: process.env.FLOW_SHOTS + '/still.png' })
  await p.click('#title'); await p.fill('#pop input', 'Renamed meanwhile'); await p.keyboard.press('Enter'); await pass(1); assert.equal(people(), 0, 'it does not come back by itself')
  await q.getByRole('button', { name: 'Continue' }).click(); const end = Date.now() + 8000; while (!await q.getByText('Renamed meanwhile').count() && Date.now() < end) await q.clock.runFor(500); assert.ok(await q.getByText('Renamed meanwhile').count()); assert.equal(people(), 1); assert.equal(await q.getByText('Frozen while you were away').count(), 0)
  // Put away: the line goes after a minute and comes back when the phone is taken out again.
  const hide = on => q.evaluate(on => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')) }, on)
  await hide(true); await pass(2); await until(() => people() === 0, 'put away'); assert.equal(await q.getByText('Frozen while you were away').count(), 0); await hide(false); const late = Date.now() + 8000; while (people() !== 1 && Date.now() < late) await q.clock.runFor(500); assert.equal(people(), 1)
})
test('when the computer goes to sleep, a friend is told soon and keeps their words, and it goes on when it wakes', async t => {
  const dir = gather(mkdtempSync(join(tmpdir(), 'easelbot-site-'))), c = await cloud(dir); t.after(() => { c.close(); rmSync(dir, { recursive: true, force: true }) })
  const f = await flow(t), { p, send, board } = f, api = async (m, u, d) => (await p.request.fetch(f.base + '/api' + u, { method: m, headers: { authorization: 'Bearer ' + f.key }, data: d })).json(); await send('Tea shop'); const b = await board(b => b.turns[0]?.reply); await api('PUT', '/far', { url: 'http://127.0.0.1:' + c.port, on: true }); const { link } = await api('POST', '/people', { name: 'Ana', role: 'ask', boards: [b.id] })
  const x = await p.context().browser().newContext(), q = await x.newPage(); x.setDefaultTimeout(8000); await q.clock.install(); await q.goto(link); await q.click('#tiles .cover'); await q.waitForSelector('#title:visible'); await q.fill('#text', 'Are you there?')
  process.kill(f.pid, 'SIGSTOP'); let past = 0; try { await q.click('#send'); while (past < 90 && !await q.locator('#toast.on', { hasText: 'Lost the connection' }).count()) { await q.clock.runFor(1000); past++; await new Promise(r => setTimeout(r, 40)) } } finally { process.kill(f.pid, 'SIGCONT') }
  assert.ok(past < 40, `told after ${past} seconds`); assert.equal(await q.inputValue('#text'), 'Are you there?'); await api('PATCH', '/boards/' + b.id, { title: 'Good morning' }); const end = Date.now() + 8000; while (!await q.getByText('Good morning').count() && Date.now() < end) { await q.clock.runFor(500); await new Promise(r => setTimeout(r, 40)) } assert.ok(await q.getByText('Good morning').count()); await x.close()
})
