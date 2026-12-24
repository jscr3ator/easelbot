// Deterministic examples. No user files, setup, network, browser or CLI needed.
import { pathToFileURL } from 'node:url'
import { Boards, guide, progress, interrupt, creationText, teamRequest, checkpoint, notePrompt, recap, changedFiles, attachmentText, uploadLabel, shotLabel, appOpened } from '../server/boards.mjs'
import { Hands, topics, tools as own } from '../server/hands.mjs'
import { tools, appTools, answer, toolNames } from '../server/tools.mjs'
import { AgentBrowser, W, H, scale } from '../server/browser.mjs'
import { extensionSize, extensionText } from '../server/extension.mjs'
import { appSize } from '../server/window.mjs'
import { terminalResult, terminalRead } from '../server/results.mjs'
import { screenSize } from '../server/tryout.mjs'
import { agentChanges, reports, patchText, assignment, gatherRequest, mergeRequest, teamReport } from '../server/team.mjs'
import { sharedHistory } from '../server/joined.mjs'
import { cliReplies, cliHints, tools as builtins, shellNote, undoNote } from '../server/claude.mjs'
import { acpPrompt, goalPrompt, commandHistory } from '../server/agents.mjs'
import { buildRequest, continueRequest, fixRequest, issueRequest, checkRequest } from '../public/plain.js'

export async function inventory() {
  const rows = [], demand = 'on demand', step = 'every step in context'
  function add(item, value, when = demand) {
    const chars = typeof value === 'string' ? value.length : JSON.stringify(value).length
    rows.push({ item, when, chars, tokens: Math.ceil(chars / 4) })
  }
  function image(item, [w, h]) {
    rows.push({ item: item + ' ' + w + '×' + h, when: demand, chars: '—', tokens: Math.ceil(w * h / 750) })
  }
  const all = (await answer({ jsonrpc: '2.0', method: 'tools/list', id: 1 })).result.tools
  const standing = guide + JSON.stringify(all)
  add('Guide + MCP list', standing, step)
  rows.push({ item: '40 steps incl. retained prefix', when: 'scenario total', chars: standing.length * 40, tokens: standing.length * 10 })
  add('OpenCode guide', guide, step)
  add('  of which Plan/Now/Answer', progress, step)
  add('Claude/Codex guide instead', toolNames(guide), step)
  add('ACP first incl. guide', acpPrompt(guide, false, ''), 'once per guide/session')
  add('ACP plan-only reminder', acpPrompt('', true, ''), 'every plan message')
  add('MCP list JSON', all, step)
  for (const [kind, list] of [['Browser', tools], ['App/terminal/extension', appTools], ['Easelbot', own]]) {
    add(kind + ' tools', list, step)
    for (const t of list) add('  ' + t.name, t, step)
  }
  const b = { id: 'abc', title: 'Demo', turns: [], items: [] }
  const hands = new Hands({ boards: new Map([[b.id, b]]), folders: [], touch() {} },
    { apps: async () => ({ apps: [] }), knowhow: async () => ({}), d: { schedules: [] } })
  for (const topic of ['', ...Object.keys(topics)]) add('Help ' + (topic || 'overview'), await hands.run(b, 'easelbot_help', { topic }))
  add('Panel result', await hands.run(b, 'easelbot_panel', { title: 'List', kind: 'checklist', items: ['One', 'Two'] }))
  add('Help panels with list', await hands.run(b, 'easelbot_help', { topic: 'panels' }))
  // Run real actions against in-memory doubles, never connect or start a job.
  Object.assign(hands.boards, {
    live: new Map(), dropItem() {}, patch: async () => {}, create: async () => ({ title: 'Demo' }),
    team: { add: async (_, list) => list },
  })
  const parts = [{ name: 'Header', task: 'Make header' }, { name: 'Footer', task: 'Make footer' }]
  for (const [name, args] of Object.entries({
    easelbot_remove_panel: { id: b.items[0].id }, easelbot_new_canvas: { request: 'Demo' },
    easelbot_team: { parts }, easelbot_organize: { title: 'Demo' }, easelbot_offer_app: { name: 'Linear' },
    easelbot_offer_skill: { name: 'Demo', kind: 'skill', instructions: 'Example' },
    easelbot_offer_schedule: { name: 'Demo', request: 'Example', every: 'day' },
    easelbot_offer_button: { name: 'Demo', command: 'example' }, easelbot_show: { place: 'apps' },
  })) add('Result ' + name, await hands.run(b, name, args))
  const calls = [], service = { oc: { call: async (m, path, body) => { calls.push(body); return { data: {} } } } }
  for (const method of ['teach', 'hook', 'pace', 'mode', 'guardrails']) service[method] = () => {}
  await Boards.prototype.post.call(service, b, '', [])
  add('Normal post, excluding user', calls.at(-1).text, 'every message')
  add('New project suffix', creationText(true), 'once')
  add('Custom command startup', creationText(true, { providerID: 'own-example' }), 'once')
  add('Mid-work suffix', interrupt, 'each interruption')
  add('Team button', teamRequest('Designer (How it looks and moves), Builder (Makes things work), Researcher (Finds things out), Checker (Tries to break it)'))
  add('Worker context', assignment('Header', ['Footer'], 'Make a site'))
  const done = parts.map(h => ({ ...h, state: 'in', files: [h.name + '.html'], said: 'Done' }))
  add('Team return', gatherRequest + teamReport(reports(done)))
  add('Merge excluding patches', mergeRequest('', []))
  add('Conflict + patch example', patchText(done[0], '-old\n+new', false))
  add('Shared copy history', sharedHistory('Sam', [{ text: 'Make a site' }]))
  add('Changed files', changedFiles([agentChanges(['index.html'], 'Make header')]))
  add('Model handoff, one exchange', recap({ turns: [{ text: 'Make a site', reply: 'Done' }, {}] }), 'on model handoff')
  add('Checkpoint suggestion', checkpoint)
  for (const [name, value] of Object.entries({ buildRequest, continueRequest, fixRequest: fixRequest(['Error']), issueRequest: issueRequest({ n: 1, title: 'Bug', text: 'Fix', url: 'https://example.org/' }), checkRequest: checkRequest({ n: 1, bad: ['test'], url: 'https://example.org/' }) })) add('Button ' + name, value)
  add('Upload label', attachmentText([uploadLabel({ name: 'a.png', file: 'uploads/' + 'a'.repeat(32) + '.png' })]))
  add('Canvas shot label', attachmentText([shotLabel('Demo', { note: 'https://example.org/' })]))
  add('Project file label', Boards.prototype.attach.call({}, { dir: import.meta.dirname }, [{ path: 'tokens.mjs' }]).words)
  const box = { x: 1, y: 2, w: 30, h: 40 }, el = { sel: '.card', text: 'Soup', x: 1, y: 2, w: 3, h: 4 }
  for (const busy of [false, true]) add('Circled note' + (busy ? ' mid-work' : ''), notePrompt('Move this', { w: W }, el, box, busy))
  add('Reference + five elements', notePrompt('Move this', { kind: 'page', title: 'Demo', url: 'https://example.org/', w: W }, Array(5).fill({ tag: 'p', text: 'Soup', look: 'Georgia, 24px' }), box))
  const turn = {}, browser = new AgentBrowser({ turn: () => turn })
  browser.page_ = async () => ({ url: () => 'https://example.org/', title: async () => 'Demo', ariaSnapshot: async () => '- link "Docs" [ref=e12]\n'.repeat(1000), evaluate: async () => 0 })
  add('Long page + refs', await browser.read())
  add('Same page', await browser.read())
  add('Find (many hits)', await browser.read('', 'Docs'))
  add('Full page example', await browser.read('', '', { full: true }))
  const popup = { w: 300, h: 400, text: 'x'.repeat(5000), list: Array.from({ length: 80 }, (_, i) => `[p${i + 1}] button "Select"`) }
  for (const full of [false, true]) add('Popup + controls + page' + (full ? ' full' : ''), extensionText('', popup, true, 2, 'https://example.org/', 'a'.repeat(5000), ['Example error'], full))
  const [cols, lines] = screenSize
  add('Terminal ' + screenSize.join('×'), terminalResult(turn, { end: 0, text: Array(lines).fill('x'.repeat(cols)).join('\n') }))
  add('Terminal full', terminalRead(turn))
  add('App launch + console', appOpened({ width: 800, height: 600 }, { said: 'x'.repeat(500) }))
  image('Browser overview', [W * scale, H * scale])
  image('Browser full', [W, H])
  image('Extension', extensionSize)
  image('Window upper bound', appSize)
  add('Claude built-in names', builtins, 'CLI config, not prompt')
  add('CLI skill + helper', cliHints([{ id: 'demo' }], [{ name: 'test' }]))
  add('CLI shell output (max tail)', shellNote('demo', 'x'.repeat(4000)), 'next message after run')
  add('CLI undo note', undoNote, 'after undo commit')
  for (const [key, text] of Object.entries(cliReplies)) add('Claude reply ' + key, text)
  add('CLI goal wrapper', goalPrompt(''))
  add('Custom command history (max)', commandHistory(Array(6).fill(['x'.repeat(1500), 'y'.repeat(1500)])), 'each follow-up')
  return rows
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Estimates: chars/4 rounded up, images pixels/750 (provider-dependent). No base64 text charge assumed.')
  console.log('Rows overlap. Dynamic data uses examples. On-demand messages/results may persist each subsequent step.')
  console.table(await inventory())
  console.log('Browser JPEG quality 70. App and extension PNG. Circled notes use original coordinates and element descriptions, no automatic image. Attachments preserve supplied bytes.')
  console.log('Variable: user text, command/skill expansions, attachments at original size, patches, app schemas/results and CLI-native instructions/tools. Canvas captures alone send zero tokens.')
}
