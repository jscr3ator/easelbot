// The Usage page: every AI counts, nothing counts twice, and only numbers are kept.
import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Used, nice } from '../server/used.mjs'
import { Setup } from '../server/setup.mjs'
import { flow, until } from './flow.mjs'
const ago = (days, more = 0) => new Date(Date.now() - days * 864e5 + more).toISOString(), lines = l => l.map(x => JSON.stringify(x)).join('\n') + '\n'
const ask = (text, at, more) => ({ type: 'user', message: { role: 'user', content: text }, timestamp: at, origin: { kind: 'human' }, ...more })
const answer = (id, at, model = 'claude-opus-5-6', more) => ({ type: 'assistant', message: { id, model, content: [{ type: 'text', text: 'secret words' }], usage: { input_tokens: 1, cache_creation_input_tokens: 20, cache_read_input_tokens: 300, output_tokens: 4000 } }, timestamp: at, ...more })
const event = (at, type, more = {}) => ({ timestamp: at, type: 'event_msg', payload: { type, ...more } }), tokens = (at, all, last) => event(at, 'token_count', { info: { total_token_usage: { total_tokens: all }, last_token_usage: { total_tokens: last } } })
/** Records like the real programs write them. */
function records(base) {
  const c = join(base, '.claude/projects/shop'), x = join(base, '.codex/sessions/2026/12/24'); for (const d of [join(c, 'one/subagents'), x]) mkdirSync(d, { recursive: true }); const t = ago(2), told = ask('Make a shop', t)
  writeFileSync(join(c, 'one.jsonl'), lines([told, answer('msg_a', t), answer('msg_a', t), { type: 'user', message: { content: [{ type: 'tool_result', content: 'x' }] }, timestamp: t }, ask('a note', ago(2, 5), { isMeta: true }), answer('msg_old', ago(45)), answer('msg_s', t, '<synthetic>'), ask('Again', ago(1), { origin: undefined }), ask('<task-notification>', ago(1, 9), { origin: undefined })]) + '{"type":"assistant","usage":{ broken\n')
  writeFileSync(join(c, 'two.jsonl'), lines([told, answer('msg_a', t), ask('Go on', ago(1, 50)), answer('msg_b', ago(1), 'claude-haiku-5-5')])) // went on in a new file, which starts with a copy
  writeFileSync(join(c, 'one/subagents/agent-1.jsonl'), lines([ask('Look around', t, { isSidechain: true }), answer('msg_c', t, undefined, { isSidechain: true })]))
  writeFileSync(join(x, 'rollout-1.jsonl'), lines([{ timestamp: t, type: 'session_meta', payload: { source: 'vscode' } }, { timestamp: t, type: 'turn_context', payload: { model: 'gpt-6.3-astra' } }, event(t, 'task_started'), tokens(t, 100, 100), tokens(t, 100, 100), tokens(t, 250, 150)]))
  writeFileSync(join(x, 'rollout-2.jsonl'), lines([{ timestamp: t, type: 'session_meta', payload: { source: { subagent: 'review' } } }, event(t, 'task_started'), tokens(t, 1250, 1000)])) // a helper goes on from someone else's 250
  return { c, x, t }
}
test('Claude Code and Codex are counted from their own records, each thing once', async t => {
  const base = mkdtempSync(join(tmpdir(), 'easelbot-used-')); t.after(() => rmSync(base, { recursive: true, force: true })); const { c, x, t: at } = records(base), mine = () => new Used(base, { env: {}, base }), u = mine(), one = 4321, get = async u => { const r = await u.look(20000); assert.equal(r.done, true); return Object.fromEntries(r.ais.map(a => [a.id, a])) }
  let r = await get(u); const cl = r['claude-code'], cx = r['codex-cli']; assert.deepEqual([cl.asks, cl.chats, cl.words], [3, 2, one * 3]); assert.deepEqual(cl.models.map(m => [m.name, m.words, m.steps]).sort(), [['Claude Haiku 5.5', one, 1], ['Claude Opus 5.6', one * 2, 2]]); assert.equal(Object.values(cl.days).reduce((a, b) => a + b), 3)
  assert.deepEqual([cx.asks, cx.chats, cx.words], [1, 1, 1250]); assert.equal(cx.models.find(m => m.id === 'gpt-6.3-astra').name, 'GPT-6.3 Astra')
  // More is written, half a line at first: only the new part is read, also by an Easelbot that starts anew.
  const next = JSON.stringify(answer('msg_d', ago(0))); appendFileSync(join(c, 'two.jsonl'), next.slice(0, 40)); assert.equal((await get(u))['claude-code'].words, one * 3); appendFileSync(join(c, 'two.jsonl'), next.slice(40) + '\n' + lines([answer('msg_a', at)])); appendFileSync(join(x, 'rollout-1.jsonl'), lines([tokens(at, 300, 50)]))
  r = await get(mine()); assert.equal(r['claude-code'].words, one * 4); assert.equal(r['codex-cli'].words, 1300); assert.deepEqual(await get(u), r)
  // Written anew from the start, or gone.
  writeFileSync(join(x, 'rollout-1.jsonl'), lines([event(at, 'task_started'), tokens(at, 7, 7)])); rmSync(join(x, 'rollout-2.jsonl')); assert.equal((await get(mine()))['codex-cli'].words, 7)
  const kept = readFileSync(join(base, 'used.json'), 'utf8'); for (const said of ['secret', 'Make a shop', 'Again', 'Look around']) assert.ok(!kept.includes(said), said)
  const none = mkdtempSync(join(tmpdir(), 'easelbot-used-')); t.after(() => rmSync(none, { recursive: true, force: true })); assert.deepEqual((await new Used(none, { env: {}, base: none }).look(20000)).ais, []); assert.equal(nice('gpt-6-luna'), 'GPT-6 Luna'); assert.equal(nice('deepseek-v4.1-flash'), 'deepseek-v4.1-flash')
})
test('OpenCode joins them, with the same model on one line, and its silence does not hide the others', async t => {
  const home = mkdtempSync(join(tmpdir(), 'easelbot-used-')); t.after(() => rmSync(home, { recursive: true, force: true })); const k = (input, read) => ({ input, output: 0, reasoning: 0, cache: { read, write: 0 } }), day = ago(0).slice(0, 10), stats = { sessions: 2, prompts: 5, cost: .5, tokens: k(10, 90), activity: [{ date: day, steps: 4 }], models: [['a', 30], ['b', 60]].map(([providerID, n]) => ({ model: { id: 'deepseek', providerID }, tokens: k(n, 5), cost: .25, steps: 2 })) }
  let down = false; const oc = { call: async () => { if (down) throw new Error('no'); return { data: stats } } }, used = { look: async () => ({ done: false, ais: [{ id: 'claude-code', name: 'Claude Code', asks: 1, chats: 1, words: 40, days: { [day]: 3 }, models: [{ id: 'x', by: 'claude-code', name: 'X', words: 40, steps: 3, cost: 0 }] }] }) }
  const turns = [{ at: Date.now() }, { at: Date.now(), shell: true }, { at: Date.now() - 50 * 864e5 }], programs = { list: [{ provider: 'claude-code', name: 'Claude' }, { provider: 'acp-gemini', name: 'Gemini' }, { provider: 'acp-goose', name: 'Goose' }], of: () => null, add() {} }, s = new Setup({ home, oc, used, programs, boards: { all: () => [{ model: { providerID: 'acp-gemini' }, turns }, { model: { providerID: 'claude-code' }, turns }, { turns }] } })
  let u = await s.usage(); assert.deepEqual([u.asks, u.chats, u.words, u.cost, u.counting], [7, 4, 140, .5, true]); assert.deepEqual(u.ais.map(a => [a.name, a.asks, a.words]), [['OpenCode', 5, 100], ['Claude Code', 1, 40], ['Gemini', 1, null]]); assert.deepEqual(u.models.map(m => [m.id, m.ai, m.words, m.cost]), [['deepseek', 'OpenCode', 100, .5], ['x', 'Claude Code', 40, 0]]); assert.deepEqual(u.days, [{ date: day, steps: 7 }])
  down = true; u = await s.usage(); assert.deepEqual(u.quiet, ['OpenCode']); assert.deepEqual(u.ais.map(a => a.name), ['Claude Code', 'Gemini']); oc.missing = true; u = await s.usage(); assert.deepEqual(u.quiet, []); assert.equal(u.unavailable, undefined)
})
test('the page shows every AI that did something, and says so when there is nothing yet', async t => {
  const { p, home } = await flow(t), open = async () => { await p.locator('#home-menu').focus(); for (const k of ['Enter', 'ArrowDown', 'Enter']) await p.keyboard.press(k); await p.click('[data-tab=usage]'); await p.locator('.set-h h2').getByText('Usage', { exact: true }).waitFor() }
  await open(); await p.getByText('Nothing in the last 30 days yet').waitFor(); await p.keyboard.press('Escape'); records(home); await open()
  await until(async () => await p.locator('.use-r').count() >= 4 && !await p.getByText('Still counting').count(), 'all counted'); const text = (await p.locator('.set-w').innerText()).replace(/\s+/g, ' '); assert.match(text, /4 requests 3 conversations 14K tokens/); assert.match(text, /By AI Claude Code 3 requests, 13K tokens Codex 1 request, 1K tokens By model Claude Opus 5\.6 Claude Code, 9K tokens/); assert.equal(await p.locator('.use-r .logo svg').count(), 2)
  // A computer with an older Easelbot only tells about OpenCode.
  await p.route('**/setup/usage', r => r.fulfill({ json: { asks: 9, chats: 1, words: 50, cost: 0, days: [], models: [{ id: 'old-model', by: 'z', words: 50, cost: 0 }] } })); await p.click('[data-tab=safety]'); await p.click('[data-tab=usage]'); await p.getByText('9 requests, 50 tokens').waitFor(); await p.getByText('old-model').waitFor()
})
