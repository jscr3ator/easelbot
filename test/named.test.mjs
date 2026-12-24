// Asking for an AI by name gets exactly that AI, or an honest no.
import test from 'node:test'; import { sweep } from './sweep.mjs'
import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { claudeNamed, delegates, findModel, wordsOf } from '../server/named.mjs'; import { Claude } from '../server/claude.mjs'; import { Boards } from '../server/boards.mjs'; import { Hands } from '../server/hands.mjs'; import { Setup } from '../server/setup.mjs'; import { Team } from '../server/team.mjs'
const m = (providerID, id, name) => ({ providerID, id, name })
const models = [m('opencode-go', 'deepseek-v4.1-flash-fast', 'DeepSeek V4.1 Flash Fast'), m('opencode-go', 'deepseek-v4.1-flash', 'DeepSeek V4.1 Flash'), m('opencode', 'claude-opus-5-5', 'Claude Opus 5.5'), m('claude-code', 'opus', 'Claude Opus 5.5'), m('claude-code', 'sonnet', 'Claude Sonnet 5.5'), m('claude-code', 'haiku', 'Claude Haiku 5.5'), m('codex-cli', 'gpt-6.3-astra', 'GPT-6.3 Astra'), m('codex-cli', 'gpt-6.3-mini', 'GPT-6.3 Mini'), m('acp-hermes', 'anthropic:claude-opus-5-6', 'Hermes Anthropic · claude-opus-5-6'), m('acp-hermes', 'anthropic:claude-haiku-4-5-20251001', 'Hermes Anthropic · claude-haiku-4-5-20251001')]
const at = name => { const r = findModel(name, models); return r.hit ? r.hit.providerID + '/' + r.hit.id : r.near.map(x => x.name) }

test('names, ids and versions all lead to the right AI', () => {
  assert.deepEqual(wordsOf('claude-haiku-4-5-20251001'), ['claude', 'haiku', '4.5'])
  for (const [said, want] of [['opus', 'claude-code/opus'], ['Claude Opus 5.5', 'claude-code/opus'], ['claude-opus-5-5', 'claude-code/opus'], ['haiku', 'claude-code/haiku'], ['claude code', 'claude-code/opus'], ['Astra 6.3 fast', 'codex-cli/gpt-6.3-astra'], ['codex', 'codex-cli/gpt-6.3-astra'], ['DeepSeek Flash', 'opencode-go/deepseek-v4.1-flash'], ['deepseek flash fast', 'opencode-go/deepseek-v4.1-flash-fast'], ['Claude Opus 5.6', 'acp-hermes/anthropic:claude-opus-5-6'], ['Hermes opus 5.6', 'acp-hermes/anthropic:claude-opus-5-6'], ['haiku 4.5', 'acp-hermes/anthropic:claude-haiku-4-5-20251001']]) assert.equal(at(said), want, said)
  assert.ok(at('Claude Opus 9.9').includes('Claude Opus 5.5')); assert.ok(Array.isArray(at('opus 5'))); assert.deepEqual(at('Zork'), []); assert.deepEqual(at('the model'), [])
})
test('only a plain Claude name with a version is looked for on the Claude plan', () => {
  assert.deepEqual(claudeNamed('claude opus 5.6'), { family: 'opus', id: 'claude-opus-5-6', name: 'Claude Opus 5.6' }); assert.equal(claudeNamed("Claude Code's Opus 5.6").id, 'claude-opus-5-6'); assert.equal(claudeNamed('opus'), null); assert.equal(claudeNamed('Hermes opus 5.6'), null); assert.equal(claudeNamed('opus --yolo 5.6'), null); assert.equal(claudeNamed('gpt 6.3'), null)
  for (const x of ['i ask it to delegeate to claude opus 5.6', 'Delegate this', 'use a subagent', 'hand it to codex']) assert.ok(delegates(x), x); for (const x of ['a page for a delicatessen', 'by hand', 'make a site']) assert.ok(!delegates(x), x)
})
/** A stand-in for the claude program: it lists 5.5, and also answers as 5.6 when asked for it. 5.7 is quietly answered by another version. */
function fake(dir) {
  const f = join(dir, 'claude-program'); writeFileSync(f, `#!${process.execPath}
const a = process.argv.slice(2), fs = require('fs'), say = x => console.log(JSON.stringify(x)), want = a[a.indexOf('--model') + 1]
if (a[0] === 'auth') say({ loggedIn: true, subscriptionType: 'max' })
else if (a.includes('json')) { fs.appendFileSync(${JSON.stringify(join(dir, 'asked'))}, want + '\\n'); want === 'claude-opus-5-6' ? say({ result: 'ok', is_error: false, modelUsage: { 'claude-opus-5-6': {} } }) : want === 'claude-opus-5-7' ? say({ result: 'ok', is_error: false, modelUsage: { 'claude-opus-5-5': {} } }) : say({ result: 'no such model', is_error: true }) }
else process.stdin.on('data', () => say({ type: 'control_response', response: { response: { models: [{ value: 'opus', displayName: 'Opus 5.5', supportsEffort: true }] } } }))
`); chmodSync(f, 0o755); if (process.platform !== 'win32') return f
  writeFileSync(f + '.js', readFileSync(f, 'utf8').replace(/^#!.*/, '')); writeFileSync(f + '.cmd', '@"node"  "%~dp0\\claude-program.js" %*\r\n'); return f + '.cmd'
}
const temp = t => { const d = mkdtempSync(join(tmpdir(), 'easelbot-')); t.after(() => sweep(d)); return d }
test('a version Claude Code does not list joins the list once it really answered, and stays', async t => {
  const home = temp(t), bin = fake(home), c = new Claude({ home, bin, emit() {} }); assert.deepEqual((await c.state()).models.map(x => x.name), ['Claude Opus 5.5'])
  const got = await c.other(claudeNamed('opus 5.6')); assert.equal(got.id, 'claude-opus-5-6'); assert.deepEqual(got.variants.map(v => v.id), ['low', 'medium', 'high']); assert.deepEqual((await c.state()).models.map(x => x.id), ['opus', 'claude-opus-5-6']); await c.other(claudeNamed('opus 5.6')); assert.equal(readFileSync(join(home, 'asked'), 'utf8'), 'claude-opus-5-6\n')
  assert.equal(await c.other(claudeNamed('opus 5.7')), null, 'another version answered'); assert.equal(await c.other(claudeNamed('opus 5.9')), null); assert.deepEqual((await new Claude({ home, bin, emit() {} }).state()).models.map(x => x.id), ['opus', 'claude-opus-5-6'])
})
test('one part can go to the AI that was named, everyone can see which one, and a missing one is never swapped', async t => {
  const home = temp(t), prompts = []; let n = 0; const oc = { call: async (w, p, b) => { if (p.endsWith('/prompt')) prompts.push(b); return p === '/api/session' ? { data: { id: 'ses' + ++n } } : p.endsWith('/prompt') ? { data: { id: 'msg' + ++n } } : { data: [] } } }
  const boards = new Boards({ home, oc, emit() {} }), hands = new Hands(boards, new Setup({ home, oc, boards })); t.after(() => { clearTimeout(boards.saver); for (const x of boards.timers.values()) clearTimeout(x) }); boards.team = new Team(boards); boards.models = [...models]; boards.levels = new Map()
  let asked = 0; boards.programs = { of: () => undefined, list: [], claude: { other: async w => { asked++; return w.id === 'claude-opus-5-6' ? m('claude-code', w.id, w.name) : null } } }; boards.loadModels = async () => { boards.models = [...models, m('claude-code', 'claude-opus-5-6', 'Claude Opus 5.6')] }
  const dir = join(home, 'p'); execFileSync('git', ['init', '-q', dir]); writeFileSync(join(dir, 'a.txt'), 'a'); const b = await boards.create({ text: 'delegeate the title to claude opus 5.6', dir, model: { providerID: 'opencode-go', id: 'deepseek-v4.1-flash' } }); assert.match(JSON.stringify(prompts[0]), /easelbot_team/); assert.equal(b.turns[0].ai, 'DeepSeek V4.1 Flash')
  await assert.rejects(hands.run(b, 'easelbot_team', { parts: [{ name: 'Alone', task: 'x' }] }), /not a team/); await assert.rejects(hands.run(b, 'easelbot_team', { parts: [{ name: 'Title', task: 'x', ai: 'Claude Opus 9.9' }] }), /9\.9.*Closest: .*Opus 5\.5.*choose/); assert.equal(b.team, undefined)
  const said = await hands.run(b, 'easelbot_team', { parts: [{ name: 'Title', task: 'Write a title', ai: 'Claude Opus 5.6' }] }); assert.match(said, /Title \(Claude Opus 5\.6\)/); const h = b.team[0]; assert.deepEqual([h.model, h.ai], [{ id: 'claude-opus-5-6', providerID: 'claude-code' }, 'Claude Opus 5.6']); assert.equal(boards.get(h.board).model.id, 'claude-opus-5-6'); assert.equal(asked, 2)
  await boards.team.act(b, h.id, 'stop').catch(() => {}); await boards.remove(b.id)
})
