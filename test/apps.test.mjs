// Apps without OpenCode: what you added is listed, and says truthfully whether it works.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Setup } from '../server/setup.mjs'
import { withoutOpenCode } from '../server/opencode.mjs'

async function start(t) {
  const seen = [], web = createServer((q, r) => {
    seen.push(q.url); const json = (s, h = {}) => r.writeHead(s, { 'content-type': 'application/json', ...h }).end('{"jsonrpc":"2.0","id":1,"result":{}}')
    if (q.url === '/open') return json(200); if (q.url === '/login') return json(401); if (q.url === '/key') return json(q.headers.authorization === 'Bearer good' ? 200 : 401)
    if (q.url === '/page') return r.writeHead(200, { 'content-type': 'text/html' }).end('<html>'); if (q.url === '/slow') return setTimeout(() => json(200), 2200); json(503)
  }); await new Promise(r => web.listen(0, '127.0.0.1', r))
  const home = mkdtempSync(join(tmpdir(), 'easelbot-apps-')), setup = new Setup({ home, oc: withoutOpenCode(), boards: { boards: new Map() } }); t.after(() => { web.closeAllConnections(); web.close(); rmSync(home, { recursive: true, force: true }) })
  const add = (label, path, more) => setup.addApp({ label, url: `http://127.0.0.1:${web.address().port}/${path}`, ...more }), look = async () => Object.fromEntries((await setup.apps({})).apps.map(a => [a.name, a])); return { setup, add, look, seen }
}

test('without OpenCode, every saved app is listed with its real state', async t => {
  const { setup, add, look } = await start(t); await add('Open', 'open'); await add('Login', 'login'); await add('Good', 'key', { key: 'good' }); await add('Bad', 'key', { key: 'wrong' }); await add('Page', 'page'); await add('Down', 'down'); await setup.addApp({ label: 'Here', command: 'node x.js' }); await setup.addApp({ label: 'Gone', command: 'no-such-program-here' })
  const l = await look(); assert.deepEqual(Object.values(l).map(a => [a.name, a.state]), [['open', 'connected'], ['login', 'needs_auth'], ['good', 'connected'], ['bad', 'failed'], ['page', 'failed'], ['down', 'failed'], ['here', 'saved'], ['gone', 'failed']])
  assert.match(l.login.why, /OpenCode/); assert.match(l.bad.why, /key/); assert.ok(!JSON.stringify(l).includes('wrong'), 'a key is never sent to the page'); assert.equal((await setup.apps({})).lacking, true)
})
test('an app is asked once a minute, and again after it was turned off and on', async t => {
  const { setup, add, look, seen } = await start(t); await add('Open', 'open'); await look(); await look(); assert.equal(seen.length, 1)
  await setup.turnApp({ name: 'open', on: false }); assert.equal((await look()).open.state, 'disabled'); assert.equal(seen.length, 1); await setup.turnApp({ name: 'open', on: true }); assert.equal((await look()).open.state, 'connected'); assert.equal(seen.length, 2)
})
test('a slow app does not hold up the page, and is right the next time', async t => { const { add, look, seen } = await start(t); await add('Slow', 'slow'); assert.equal((await look()).slow.state, 'pending'); await new Promise(r => setTimeout(r, 1000)); assert.equal((await look()).slow.state, 'connected'); assert.equal(seen.length, 1) })
test('an app that was added can be removed and added again, and signing in says what it needs', async t => {
  const { setup, add, look } = await start(t); await add('Login', 'login'); await assert.rejects(add('Login', 'login'), /already/); await setup.dropApp({ name: 'login' }); assert.deepEqual(await look(), {}); await add('Login', 'login'); assert.equal((await look()).login.state, 'needs_auth')
  await assert.rejects(setup.signIn({ link: 'mcp_login' }), /needs OpenCode/)
})
