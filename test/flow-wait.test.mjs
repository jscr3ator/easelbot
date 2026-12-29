import test from 'node:test'
import assert from 'node:assert/strict'
import { flow, until } from './flow.mjs'
import { route } from '../public/cursors.js'

test('a line leaves from the side that faces the other window', () => {
  const at = (x, y) => ({ x, y, w: 100, h: 100 })
  assert.deepEqual(route(at(0, 0), at(200, 0)).end, [200, 50]); assert.deepEqual(route(at(200, 0), at(0, 0)).end, [100, 50])
  assert.deepEqual(route(at(0, 0), at(0, 200)).end, [0, 250]); assert.match(route(at(0, 0), at(0, 200)).d, /C-/, 'around the outside, not through the windows')
})

test('the canvas shows who waits for whom, and the question leads to who owns the answer', async t => {
  const { p, send, board, calls, shot } = await flow(t, { viewport: { width: 1440, height: 900 } })
  await send('Side by side'); const main = await board(b => b.team?.length === 3 && b.team.every(h => h.state === 'run'))
  const of = async name => { const h = main.team.find(h => h.name === name), b = await board(x => x.id === h.board); return { b, url: (await until(() => calls().find(c => ['thread/start', 'thread/resume'].includes(c.method) && b.dir && c.dir === b.dir), name)).params.config.mcp_servers.canvas.url } }
  const pages = await of('Pages'), api = await of('Orders API'), call = async (url, method, params) => (await (await fetch(url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json()).result, tool = (url, name, args) => call(url, 'tools/call', { name, arguments: args })
  const names = async url => (await call(url, 'tools/list')).tools.map(x => x.name); assert.ok((await names(pages.url)).includes('easelbot_ask_agent')); const alone = calls().find(c => c.method === 'thread/start').params.config.mcp_servers.canvas.url; assert.ok(!(await names(alone)).includes('easelbot_ask_agent'), 'nobody else pays for it')
  await p.locator('.part').nth(2).waitFor(); assert.equal(await p.locator('.stuck-on').count(), 0)
  const question = 'Is the field called total or amount? <b>x</b>', reply = tool(pages.url, 'easelbot_ask_agent', { agent: 'Orders API', question })
  await p.locator('.stuck-on').waitFor(); assert.equal(await p.locator('.stuck-on span').textContent(), question); assert.equal(await p.locator('.stuck-on b').textContent(), 'Asked Orders API'); assert.equal(await p.locator('.stuck-lines .line').count(), 1)
  assert.match(await p.locator('.part').filter({ hasText: 'Waiting for Orders API' }).textContent(), /^Pages/); await until(() => calls().some(c => c.method === 'turn/steer' && c.params.input[0].text.includes('Pages asks: ' + question)), 'the question to arrive')
  await p.waitForTimeout(700); await shot('waits'); const inside = await p.evaluate(() => { const a = document.querySelector('.stuck-on').getBoundingClientRect(), b = [...document.querySelectorAll('.part')].find(n => n.textContent.includes('Waiting for')).getBoundingClientRect(); return a.left >= b.left && a.right <= b.right && a.bottom <= b.bottom }); assert.ok(inside, 'the question stands on the window that waits')
  await p.locator('.stuck-on').click(); await p.waitForFunction(() => document.querySelector('#title').textContent === 'Orders API'); await p.click('#back'); await p.locator('.stuck-on').waitFor()
  await tool(api.url, 'easelbot_answer_agent', { answer: 'total, in cents' }); assert.match((await reply).content[0].text, /total, in cents/); await p.waitForFunction(() => !document.querySelector('.stuck-on,.stuck-lines'))
})
