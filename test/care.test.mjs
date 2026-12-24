// Not losing work, and reports that give nothing away.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Boards } from '../server/boards.mjs'
import { note, report, scrub } from '../server/report.mjs'

const board = (...ids) => ({ id: 'b', dir: '/', sessionID: 's', status: 'done', frames: [], turns: ids.map(id => ({ id, text: id, message: 'm-' + id, safe: true })) })
const run = (b, name, ...a) => { const calls = []; return Boards.prototype[name].call({ get: () => b, touch() {}, oc: { call: async (m, p, d) => { calls.push([m, p.split('/').slice(4).join('/'), d?.messageID]); return {} } } }, 'b', ...a).then(() => calls) }

test('going back to a request takes away everything after it, and it can come back', async () => {
  const b = board('one', 'two', 'three', 'four'); assert.deepEqual(await run(b, 'undo', 'two'), [['POST', 'revert/stage', 'm-three']]); assert.deepEqual(b.turns.map(t => !!t.undone), [false, false, true, true]); assert.deepEqual(await run(b, 'undo', 'one'), [['POST', 'revert/stage', 'm-two']]); await run(b, 'redo'); assert.ok(b.turns.every(t => !t.undone))
  await run(b, 'undo'); assert.deepEqual(b.turns.map(t => !!t.undone), [false, false, false, true]); await assert.rejects(run(b, 'undo', 'nope'), /gone/); await assert.rejects(run(b, 'undo', 'three'), /nothing to undo/)
})
test('going back waits while it works, and needs a saved point', async () => { const b = board('one', 'two'); b.status = 'working'; await assert.rejects(run(b, 'undo', 'one'), /Stop it first/); b.status = 'done'; b.turns[1].safe = false; await assert.rejects(run(b, 'undo', 'one'), /undo/i); assert.ok(!b.turns[1].undone) })
test('a report leaves out names, folders, keys and addresses', () => {
  const t = scrub('ENOENT /home/ada/secret-plan/x.js for ada at ada@site.com with sk-abc123def456ghi789 Bearer qwertyuiop, https://api.site.com/v1?key=hello#frag /tmp/ada-things/notes.txt', '/home/ada', 'ada')
  for (const no of ['ada', 'sk-abc', 'qwerty', 'hello', 'frag', 'things']) assert.ok(!t.includes(no), no + ' in ' + t); assert.match(t, /ENOENT/)
  note('It broke:', new Error('token=abcdef123456')); const r = report({ version: '1', boards: [{ title: 'My private idea', turns: [{ text: 'secret wish' }], error: 'Usage limit reached', updated: 1, model: { providerID: 'opencode', id: 'm' } }], programs: [{ name: 'Codex', installed: true, signedIn: true }] })
  assert.match(r, /Usage limit reached/); assert.match(r, /Codex \(ready\)/); for (const no of ['private idea', 'secret wish', 'abcdef123456']) assert.ok(!r.includes(no), no)
})
test('moving your unsaved work out of the way is asked about', async () => { const { needsAsking } = await import('../server/safe.mjs'); for (const c of ['git stash', 'git stash push -u -q && npm test; git stash pop', 'git stash drop', 'git -C . stash', 'git reset --hard']) assert.ok(needsAsking(c, '/p'), c); for (const c of ['git stash list', 'git stash pop', 'git status']) assert.ok(!needsAsking(c, '/p'), c) })
test('without OpenCode, Easelbot still opens and says what is missing', async () => { const { startOpenCode, withoutOpenCode } = await import('../server/opencode.mjs'); await assert.rejects(startOpenCode({ cwd: '/', bin: 'no-such-program-here' }), e => e.missing === true); const o = withoutOpenCode(); assert.deepEqual((await o.call('GET', '/api/model')).data, []); assert.deepEqual((await o.call('GET', '/api/session/active')).data, {}); await assert.rejects(o.call('POST', '/api/session'), /not on this computer/)
  const { Setup } = await import('../server/setup.mjs'), look = oc => Setup.prototype.accounts.call({ oc, q: () => '', dir: () => '/' }, {}); assert.equal((await look(o)).lacking, true); assert.equal((await look({ call: async () => ({ data: [] }) })).lacking, false) })
