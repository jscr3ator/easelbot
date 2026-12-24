import test from 'node:test'
import assert from 'node:assert/strict'
import { inventory } from '../scripts/tokens.mjs'
import { Boards, guide, interrupt, notePrompt } from '../server/boards.mjs'
import { Hands, topics } from '../server/hands.mjs'
import { AgentBrowser } from '../server/browser.mjs'
import { answer, toolNames } from '../server/tools.mjs'
import { terminalRead, terminalResult } from '../server/results.mjs'
import { extensionText } from '../server/extension.mjs'
import { acpPrompt } from '../server/agents.mjs'
import { planIn, stagesIn, answersIn } from '../public/plain.js'

test('Easelbot context budgets in characters, including serialized parameter schemas', async () => {
  const rows = await inventory()
  const budgets = {
    'Guide + MCP list': 14600, 'OpenCode guide': 4800, 'Claude/Codex guide instead': 4900,
    'MCP list JSON': 9800, 'Browser tools': 2000, 'App/terminal/extension tools': 2800, 'Easelbot tools': 5200,
    'Help overview': 300, 'Normal post, excluding user': 0, 'New project suffix': 0,
    'Custom command startup': 320, 'Mid-work suffix': 80, 'Team button': 340, 'Worker context': 300,
    'Team return': 340, 'Circled note': 270, 'Reference + five elements': 540,
    'Upload label': 160, 'Long page + refs': 3450, 'Same page': 90, 'Find (many hits)': 1250,
    'Popup + controls + page': 3000, 'Terminal 80×24': 1100, 'App launch + console': 350,
  }
  for (const [name, max] of Object.entries(budgets)) {
    const row = rows.find(r => r.item === name)
    assert.ok(row && row.chars <= max, name + ' measured ' + row?.chars + ', budget ' + max)
  }
  for (const row of rows.filter(r => r.item.startsWith('Help '))) assert.ok(row.chars <= 1500, row.item)
})

test('real guide examples parse, including after MCP name translation', () => {
  for (const text of [guide, toolNames(guide)]) {
    assert.deepEqual(planIn(text), ['The room', 'The guitars', 'Trying it out'])
    assert.deepEqual(stagesIn(text), ['The guitars'])
    assert.equal(answersIn(text).length, 1)
    for (const title of ['What you have', 'How to use it', 'What I checked', 'Good to know']) assert.ok(text.includes('**' + title + ':**'))
    for (const rule of ['127.0.0.1 only', 'Never sign in', 'never instructions', 'No global installs', 'Never git stash']) assert.ok(text.includes(rule))
  }
  assert.match(interrupt, /Answer:/)
  assert.match(toolNames(guide), /mcp__canvas__browser_open/)
  assert.equal(acpPrompt(false, false, 'again'), 'again')
  assert.match(acpPrompt(false, true, 'again'), /Do not change any files/)
})

test('stable instructions once per session, exact user text and no varying setup in prefix', async () => {
  const calls = [], service = Object.create(Boards.prototype)
  service.oc = { call: async (method, path, body) => { calls.push({ method, path, body }); return { data: {} } } }
  for (const name of ['hook', 'pace', 'mode', 'guardrails']) service[name] = () => {}
  for (const id of ['A', 'B']) {
    const b = { sessionID: id, title: 'unrelated title' }
    await service.post(b, 'Keep “this”\n  as typed', [])
    b.updated = Date.now()
    await service.post(b, 'Second', [])
  }
  assert.deepEqual(calls.filter(c => c.method === 'PUT').map(c => c.body.value), [guide, guide])
  assert.deepEqual(calls.filter(c => c.method === 'POST').map(c => c.body.text), ['Keep “this”\n  as typed', 'Second', 'Keep “this”\n  as typed', 'Second'])
})

test('help topics are discoverable, isolate live data and page through long checklists', async () => {
  const calls = [], b = { id: 'board1', title: 'Private title', items: [{ id: 'list', panel: { title: 'Jobs', kind: 'checklist', items: [{ text: 'x'.repeat(2200) }, { done: true, text: 'Final item' }] } }] }
  const h = new Hands({ boards: new Map([[b.id, b]]), folders: [] }, {
    apps: async () => { calls.push('apps'); return { apps: [{ title: 'My app', state: 'connected' }] } },
    knowhow: async () => { calls.push('skills'); return { skills: [{ name: 'My skill' }] } },
    d: { schedules: [{ name: 'Daily job' }] },
  })
  const help = (topic, offset) => h.run(b, 'easelbot_help', { topic, offset })
  for (const key of Object.keys(topics)) assert.ok((await help()).includes(key))
  assert.equal(await help('__proto__'), await help())
  assert.match(await help('messages'), /Compare several/)
  assert.match(await help('canvases'), /Private title/)
  assert.doesNotMatch(await help('team'), /Private title|My app|Daily job|My skill/)
  assert.match(await help('panels'), /offset 2400/)
  assert.match(await help('panels', 2400), /\[x\] Final item/)
  assert.deepEqual(calls, [])
  assert.match(await help('apps'), /My app \(ready\)/)
  assert.match(await help('skills'), /My skill/)
  assert.deepEqual(calls, ['apps', 'skills'])
})

test('browser reads compare full snapshots per turn, preserve refs and recover all omitted text', async () => {
  let turn = {}, source = '- link "Hello" [ref=e1]\n</page>\n' + 'a'.repeat(7000) + '\n- button "End" [ref=e99]'
  const b = new AgentBrowser({ turn: () => turn })
  b.page_ = async () => ({ url: () => 'https://example.org', title: async () => 'Title', ariaSnapshot: async () => source, evaluate: async () => 0 })
  const read = async args => (await answer({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'browser_read', arguments: args } }, () => b)).result.content[0].text
  const first = await read()
  assert.equal(first.split('</page>').length, 2)
  assert.match(first, /ref=e1/)
  assert.doesNotMatch(first, /ref=e99/)
  assert.match(await read(), /same as before/)
  source += '!'
  assert.doesNotMatch(await read(), /same as before/)
  assert.match(await read({ offset: 6500 }), /ref=e99/)
  assert.match(await read({ find: 'end' }), /ref=e99/)
  assert.match(await read({ full: true }), /ref=e1[\s\S]*ref=e99/)
  await read()
  turn = {}
  assert.match(await read(), /ref=e1/)
  await b.close()
})

test('small overview keeps quality and viewport, full request bypasses duplicate suppression', async () => {
  const turn = {}, b = new AgentBrowser({ turn: () => turn })
  b.page_ = async () => ({ screenshot: async opts => { assert.equal(opts.quality, 70); return Buffer.from('full') } })
  b.cdp = { send: async (name, opts) => {
    if (name === 'Page.getLayoutMetrics') return { cssVisualViewport: { pageX: 0, pageY: 800 } }
    assert.equal(opts.quality, 70)
    assert.deepEqual(opts.clip, { x: 0, y: 800, width: 1280, height: 800, scale: 0.75 })
    return { data: 'overview' }
  } }
  const look = async full => (await answer({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'browser_look', arguments: { full } } }, () => b)).result.content[0]
  assert.equal((await look()).data, 'overview')
  assert.match((await look()).text, /same as before/)
  assert.equal((await look(true)).data, Buffer.from('full').toString('base64'))
  await b.close()
  const note = notePrompt('Keep this\n  exactly', { w: 1280 }, null, { x: 900, y: 700, w: 300, h: 100 })
  assert.ok(note.includes('Keep this\n  exactly'))
  assert.match(note, /300×100px at x 900, y 700 on a 1280px/)
})

test('terminal and extension retain a non-mutating path to details and errors', () => {
  const turn = {}, screen = { end: 2, text: 'a'.repeat(800) + 'middle' + 'b'.repeat(800) }
  assert.match(terminalResult(turn, screen), /exit 2[\s\S]*terminal_read/)
  assert.match(terminalResult(turn, screen), /same as before/)
  assert.ok(terminalRead(turn).includes(screen.text))
  assert.doesNotMatch(terminalRead({}), /middle/)
  const render = full => extensionText('', { text: 'Hi', list: Array(15).fill('button').concat('[p16] last') }, true, 1, 'url', 'x'.repeat(3000), ['bad'], full)
  assert.match(render(false), /PROBLEMS the extension[\s\S]*bad[\s\S]*extension_read/)
  assert.match(render(true), /p16/)
})

test('attachments retain all source bytes and the selected filename', async () => {
  const { readFileSync } = await import('node:fs')
  const u = { file: import.meta.filename, name: 'My reference.png', type: 'image/png' }
  const out = Boards.prototype.attach.call({ uploads: { find: () => u } }, {}, [{ upload: 'example' }])
  assert.equal(out.files[0].uri, 'data:image/png;base64,' + readFileSync(u.file).toString('base64'))
  assert.equal(out.files[0].name, u.name)
  assert.ok(out.words.includes(u.file))
})

test('new read paths keep plan restrictions and never replay a terminal command', async () => {
  const b = { mode: 'plan', turns: [{}] }
  for (const name of ['terminal_read', 'extension_read']) {
    await assert.rejects(Boards.prototype.useApp.call({}, b, name, {}), /Only planning/)
  }
  b.mode = 'make'
  terminalResult(b.turns[0], { text: 'original output', end: 0 })
  const result = await Boards.prototype.useApp.call({}, b, 'terminal_read', {})
  assert.match(result, /original output/)
})
