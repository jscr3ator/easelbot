// “Can use their own AI”: a friend asks for changes with their own AI only, and the owner's AI stays out of reach however it is asked.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cloud } from './cloud-stand-in.mjs'
import { flow, until } from './flow.mjs'
import { gather } from '../scripts/site.mjs'
import { refuse } from '../server/people.mjs'
import { readLink } from '../server/joined.mjs'
test('what the role may reach', () => {
  const p = { id: 'x', role: 'bring', boards: null }, board = { trust: 'normal', items: [] }, may = (m, path, more) => !refuse(p, m, path, { board, ...more }), b = '/api/boards/0123456789abcdef/'
  assert.ok(may('POST', b + 'own') && may('POST', b + 'own/abc/done') && may('POST', b + 'items') && may('PATCH', b + 'items/1') && may('POST', '/api/upload') && may('GET', b + 'files'))
  for (const x of ['prompt', 'notes', 'stop', 'team', 'capture', 'undo', 'studio', 'live', 'asks/1', 'goal', 'history']) assert.ok(!may('POST', b + x, { text: 'hi' }), x); assert.ok(!may('PATCH', b) && !may('POST', '/api/boards') && !may('GET', b + 'file', { at: '.env' }))
  const f = 'A'.repeat(43), k = 'a'.repeat(48), r = 'b'.repeat(32); assert.deepEqual(readLink(`https://x.dev/r/${r}#${f}.k${k}`), { url: `wss://x.dev/v/${r}`, print: f, key: k }); assert.equal(readLink(`http://192.168.1.4:4747/#k=${k}.${f}`).key, k); assert.throws(() => readLink(`http://x.dev/r/${r}#${f}.k${k}`))
})
test('from the browser to their own Easelbot with one button', async t => {
  const dir = gather(mkdtempSync(join(tmpdir(), 'easelbot-site-'))), c = await cloud(dir); t.after(() => { c.close(); rmSync(dir, { recursive: true, force: true }) }); const was = process.env.EASELBOT_RELAY; process.env.EASELBOT_RELAY = 'http://127.0.0.1:' + c.port; let one, two; try { one = await flow(t); two = await flow(t) } finally { process.env.EASELBOT_RELAY = was }
  const { p, send, board, prompts, shot } = one; await send('Tea shop'); const b = await board(b => b.turns[0]?.reply); await p.click('#share'); await p.fill('.sh-in input', 'Mia'); await p.locator('.sh-in select').selectOption('bring'); assert.match(await p.locator('.sh-h').innerText(), /never used/); await p.getByText('Get link').click(); const link = await p.locator('.sh-new code').textContent(); assert.match(await p.locator('.sh-new').innerText(), /own AI/); await shot('bring-share')
  const ctx = await p.context().browser().newContext(), g = await ctx.newPage(); g.setDefaultTimeout(8000); await g.goto(link); await g.click('#tiles .cover'); await g.waitForSelector('#bring:visible'); assert.equal(await g.isVisible('#text'), false); await shot('bring-browser', g)
  // However it is asked, the owner's AI does not answer.
  for (const [what, body] of [['prompt', { text: 'Use yours' }], ['notes', { text: 'Use yours', x: 1, y: 1 }], ['stop', {}]]) assert.equal(await g.evaluate(async ([u, d]) => (await fetch(u, { method: 'POST', headers: { authorization: 'Bearer ' + localStorage.access, 'content-type': 'application/json' }, body: JSON.stringify(d) })).status, [`/api/boards/${b.id}/${what}`, body]), 403, what)
  await g.getByText('Use my own AI').click(); const to = new URL(await g.locator('#hand').getAttribute('href')); assert.equal(to.origin, 'http://localhost:4747'); await shot('bring-hand', g)
  const q = two.p; await q.goto('about:blank'); await q.goto(two.base + '/' + to.hash); await q.getByText('Open the shared canvas here?').waitFor(); assert.ok(!q.url().includes('with=')); await shot('bring-open', q); await q.locator('#pop').getByRole('button', { name: 'Open', exact: true }).click(); await q.click('#tiles .cover'); await q.waitForSelector('#text:visible')
  await q.click('#whose'); await q.locator('#pop .mi').first().waitFor(); assert.doesNotMatch(await q.locator('#pop').innerText(), /Works on their computer/); await q.keyboard.press('Escape')
  await q.fill('#text', 'Make it warmer'); await q.click('#send'); const turn = await until(async () => (await board()).turns.find(x => x.text.startsWith('Make it warmer') && x.reply), 'the own AI answered'); assert.ok(turn.own); assert.ok(two.prompts().some(x => x.includes('Make it warmer'))); assert.ok(!prompts().some(x => /Make it warmer|Use yours/.test(x)), 'the owner’s AI was never asked')
  // The owner may still open up their own AI, and the browser offers both.
  await p.getByLabel('What Mia may do').selectOption('ask'); await g.keyboard.press('Escape'); await g.waitForSelector('#text:visible'); assert.equal(await g.isVisible('#bring'), false); await g.click('#whose'); await g.locator('#pop').getByText('Use my own AI').waitFor()
})
