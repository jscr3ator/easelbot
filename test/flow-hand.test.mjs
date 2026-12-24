// Handing a shared canvas from a normal browser to the open Easelbot, a link that is kept when the first try fails, and a quick start.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cloud } from './cloud-stand-in.mjs'
import { flow, until } from './flow.mjs'
import { gather } from '../scripts/site.mjs'

test('“Use my own AI” in a normal browser reaches the Easelbot that is open, and everything else is refused', async t => {
  const f = await flow(t), { p } = f, link = 'https://easelbot.com/r/' + 'a'.repeat(32) + '#' + 'b'.repeat(43) + '.k' + 'c'.repeat(48), other = await p.context().browser().newContext(), q = await other.newPage(), at = f.base.replace('127.0.0.1', 'localhost')
  await q.goto(at + '/#with=' + encodeURIComponent(link)); await q.getByText('It’s waiting in your Easelbot').waitFor(); await p.getByText('Open the shared canvas here?').waitFor(); await p.getByText('It comes from easelbot.com').waitFor(); assert.equal(await p.locator('.join input').inputValue(), link); assert.equal(await q.locator('#composer').isVisible(), false)
  const hand = (body, origin) => fetch(f.base + '/hand', { method: 'POST', headers: { 'content-type': 'application/json', ...(origin && { origin }) }, body: JSON.stringify(body) }).then(r => r.status); assert.equal(await hand({ link }), 403); assert.equal(await hand({ link }, 'https://evil.example'), 403); assert.equal(await hand({ link: 'javascript:alert(1)' }, f.base), 400); assert.equal(await hand({ link: 'https://x/' + 'a'.repeat(500) }, f.base), 400)
  await p.close(); await until(async () => await hand({ link }, f.base) === 200, 'an answer'); await q.goto('about:blank'); await q.goto(at + '/#with=' + encodeURIComponent(link)); await q.getByText('Open Easelbot from your app menu').waitFor(); await other.close()
})
test('everything is asked for once when it opens, and again after the connection was lost', async t => {
  const f = await flow(t, { count: 3 }), { p } = f, asked = []; p.on('request', r => { if (r.url().endsWith('/api/state')) asked.push(r.url()) }); const live = p.waitForEvent('websocket').then(w => w.waitForEvent('framereceived')); await p.reload(); await live; await p.waitForSelector('#tiles .cover'); await p.waitForTimeout(500); assert.equal(asked.length, 1)
  await f.stop(); await f.start(); await until(() => asked.length > 1, 'a fresh look after the restart', 15000)
})
test('a link still works when the computer could not be reached the first time', async t => {
  const dir = gather(mkdtempSync(join(tmpdir(), 'easelbot-site-'))), c = await cloud(dir); t.after(() => { c.close(); rmSync(dir, { recursive: true, force: true }) })
  const f = await flow(t), api = async (m, u, d) => (await f.p.request.fetch(f.base + '/api' + u, { method: m, headers: { authorization: 'Bearer ' + f.key }, data: d })).json(); await f.send('Tea shop'); const b = await f.board(b => b.turns[0]?.reply); await api('PUT', '/far', { url: 'http://127.0.0.1:' + c.port, on: true }); const { link } = await api('POST', '/people', { name: 'Ana', role: 'comment', boards: [b.id] }); assert.match(link, /\/r\//)
  await api('PUT', '/far', { on: false }); const x = await f.p.context().browser().newContext(), q = await x.newPage(); await q.goto(link); await q.getByText('That computer is not reachable').waitFor({ timeout: 15000 }); assert.equal(new URL(q.url()).hash, '', 'the key does not stay in the address')
  await api('PUT', '/far', { on: true }); await q.waitForSelector('#tiles .cover, #title:visible', { timeout: 25000 }); assert.equal(await q.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('link:')).length), 0); await x.close()
})
test('without any AI the first request leads to the list of them, and keeps its words', async t => {
  const f = await flow(t, { more: { PATH: '/nowhere' } }), { p } = f; await p.waitForSelector('#first h2'); await p.fill('#text', 'Tea shop'); await p.click('#send'); await p.getByText('None found yet').waitFor(); assert.equal(await p.inputValue('#text'), 'Tea shop'); assert.equal((await f.state()).boards.length, 0)
})
