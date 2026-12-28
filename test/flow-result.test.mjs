// Result is the real thing: a page you can use, a program you can type into. And every agent says which AI it runs on.
import test from 'node:test'; import assert from 'node:assert/strict'; import { flow, until } from './flow.mjs'
import { productOf } from '../public/views/result.js'
const look = async (p, name) => { await p.click('#look-one'); await p.locator('#pop [data-view=' + name + ']').click(); await p.waitForSelector('.vw-' + name) }

test('a website is live in Result, follows changes, and pictures stay one click away', async t => {
  const { p, send, board, shot } = await flow(t); await send('Write site'); await board(b => b.status === 'idle' && b.frames.length); await look(p, 'result')
  const f = p.frameLocator('.rs-w iframe'); await f.locator('h1').waitFor(); assert.equal(await f.locator('h1').innerText(), 'Green tea'); await shot('result-site')
  assert.equal(await p.locator('.rs-w iframe').getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads')
  const before = (await board()).frames.at(-1).shot; await send('Change site'); await board(b => b.status === 'idle' && b.turns.length === 2 && b.frames.at(-1).shot !== before); await f.getByText('Black tea').waitFor()
  await f.locator('input').fill('half typed'); await f.locator('input').click(); assert.equal(await f.locator('input').inputValue(), 'half typed')
  await p.getByRole('button', { name: 'As on a phone' }).click(); await until(async () => (await p.locator('.rs-w').boundingBox()).width <= 391); await shot('result-phone'); assert.equal(await f.locator('input').inputValue(), 'half typed')
  await p.getByRole('button', { name: 'Pictures', exact: true }).click(); await p.locator('.rs-p img').waitFor(); assert.equal(await p.locator('.rs-w').count(), 0); await p.getByRole('button', { name: 'Use it' }).click(); await f.locator('h1').waitFor()
})
test('a site with its own server waits for one press, then runs', async t => {
  const { p, send, board, shot } = await flow(t); await send('Make server'); await board(b => b.status === 'idle' && b.turns.length); await look(p, 'result'); const go = p.getByRole('button', { name: 'Start it' }); await go.waitFor(); await shot('result-server'); assert.equal(await p.locator('.rs-w iframe').count(), 0, 'no server starts by itself')
  await go.click(); await p.frameLocator('.rs-w iframe').getByText('Tea from a server').waitFor()
})
test('a program runs in Result and hears what you type', async t => {
  const { p, send, board, shot } = await flow(t, { terminal: true }); await send('Make program'); await board(b => b.status === 'idle' && b.turns.length); await look(p, 'result'); assert.equal(await p.locator('.rs-t').count(), 0, 'nothing starts by itself')
  await shot('result-offer'); await p.getByRole('button', { name: 'Run it' }).last().click(); await p.locator('.rs-t').waitFor(); await p.getByText('Start again').waitFor(); await shot('result-program')
  await p.getByRole('button', { name: 'Tell the agent about this' }).click(); assert.match(await p.inputValue('#text'), /^I ran tea\.mjs/)
  await p.click('#look-one'); await p.locator('#pop [data-view=canvas]').last().click(); await until(async () => !await p.locator('.rs-t').count())
})
test('work handed to a named AI goes to that AI, and it is written on everything', async t => {
  const { p, send, board, calls, shot } = await flow(t); await send('Hand over the title'); const b = await board(b => b.team?.length && b.team[0].state === 'run'); assert.equal(b.team[0].ai, 'Codex Large'); assert.match((await until(() => calls().find(c => c.team), 'the answer about the team')).team.result.content[0].text, /The title \(Codex Large\)/)
  await until(async () => (await p.locator('.crew-ai').count()) === 1); assert.equal((await p.locator('.crew-ai').innerText()).trim(), 'Codex Large'); await shot('team-ai'); assert.ok(b.turns[0].ai); assert.ok((await p.locator('.turn .ask-t small, .turn').first().innerText()).includes('with ' + b.turns[0].ai))
  assert.equal(await p.locator('.part').count(), 1, 'the helper has a tile on the canvas'); assert.ok(await p.locator('.agent-cur').count() >= 1, 'and a cursor with a name'); await p.locator('.part').click(); await p.getByRole('button', { name: 'All agents' }).click(); await p.locator('.part').waitFor()
  await p.click('#look-one'); await p.getByRole('menuitem', { name: 'More ways to look' }).click(); await p.locator('#pop [data-view=office]').click(); await until(async () => (await p.locator('.vw-office').innerText()).includes('Large'))
})
test('what kind of thing it is comes from what was made', () => {
  const b = (files, more = {}) => ({ title: '', frames: [], turns: [{ id: 't', text: '', files }], ...more }), kind = (...a) => productOf(b(...a)).kind
  assert.equal(kind(['index.html', 'app.js']), 'web'); assert.equal(kind(['game.py', '__pycache__/x.pyc']), 'run'); assert.equal(kind(['tool.mjs']), 'run'); assert.equal(kind(['notes.md']), 'none'); assert.equal(kind([]), 'none'); assert.equal(kind(['app.py'], { app: { command: 'python3 app.py' } }), 'app')
  assert.equal(kind(['manifest.json'], { frames: [{ id: 'f', turn: 't', ext: '.' }] }), 'ext'); assert.equal(kind(['server.py'], { frames: [{ id: 'f', turn: 't' }] }), 'web'); assert.equal(kind(['a.py'], { frames: [{ id: 'f', turn: 't', kind: 'page' }] }), 'run'); assert.equal(productOf(b(['main.py', 'test_main.py'])).file, 'main.py')
})
