import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { changes, commit, diff, git, tracked } from '../server/changes.mjs'
import { Joined } from '../server/joined.mjs'
import { Terminal } from '../server/terminal.mjs'
import { Simple } from '../server/agents.mjs'
import { clearLeftover } from '../server/opencode.mjs'
import { People } from '../server/people.mjs'

function temp(t) {
  const d = mkdtempSync(join(tmpdir(), 'hunt-'))
  t.after(() => rmSync(d, { recursive: true, force: true }))
  return d
}
async function repo(t) {
  const d = temp(t)
  await git(d, 'init', '-q', '-b', 'main')
  await git(d, 'config', 'user.name', 'Test')
  await git(d, 'config', 'user.email', 'test@example.com')
  await git(d, 'config', 'commit.gpgsign', 'false')
  return d
}
test('a diff only shows the selected file even with brackets', async t => {
  const d = await repo(t), files = ['[a].txt', 'a.txt']
  for (const f of files) writeFileSync(join(d, f), 'before\n')
  await commit(d, { files, message: 'start' })
  for (const f of files) writeFileSync(join(d, f), f + '\n')
  assert.doesNotMatch((await diff(d, { path: files[0] })).text, /^\+a\.txt$/m)
})
test('changes in a subfolder with a leading space have relative paths', async t => {
  const d = join(await repo(t), ' Bücher')
  mkdirSync(d); writeFileSync(join(d, 'one'), 'hi')
  assert.equal((await changes(d)).files[0].path, 'one')
})
test('a refused checkpoint during a merge leaves conflicts unresolved', async t => {
  const d = await repo(t), save = async message => {
    writeFileSync(join(d, 'one'), message)
    await commit(d, { files: ['one'], message })
  }
  await save('base'); await git(d, 'switch', '-c', 'side'); await save('side')
  await git(d, 'switch', 'main'); await save('main')
  await assert.rejects(git(d, 'merge', 'side'))
  const before = await git(d, 'ls-files', '-u'); assert.ok(before)
  await assert.rejects(commit(d, { files: ['one'], message: 'try' }), /partial commit during a merge/)
  assert.equal(await git(d, 'ls-files', '-u'), before)
})
test('a null leftover note is ignored', t => {
  const f = join(temp(t), 'note.json'); writeFileSync(f, 'null')
  assert.equal(clearLeftover(f), false)
})
test('damaged saved fingerprints deny access without blocking other keys', t => {
  const home = temp(t), p = new People(home), key = p.addDevice('good')
  p.devices.unshift({ hash: 'abc' }); p.list.push({ hash: 'abc' }); p.save()
  const loaded = new People(home)
  assert.equal(loaded.who('unknown'), null)
  assert.equal(loaded.device('unknown'), false)
  assert.ok(loaded.device(key))
})
test('closing during resize cancels the pending terminal connection', async t => {
  const original = globalThis.WebSocket, sockets = []
  globalThis.WebSocket = class { constructor() { sockets.push(this) } close() {} }
  t.after(() => { globalThis.WebSocket = original })
  const term = new Terminal({ async call(method) {
    if (method === 'PUT') term.close()
    return { data: { id: 'pty' } }
  } })
  await term.open(temp(t), {})
  assert.equal(sockets.length, 0)
})
test('two tabs opening a shared place use one local server', async t => {
  const j = new Joined({ home: temp(t) }), servers = []
  j.list = [{ id: 'p' }]; j.line = async () => ({})
  t.after(() => { for (const s of servers) s.close() })
  const open = async () => { const result = await j.open('p'); servers.push(j.doors.get('p').server); return result.url }
  const [one, two] = await Promise.all([open(), open()])
  assert.equal(one, two)
})
test('simultaneous requests start only one shared copy', async t => {
  const mine = { id: 'm', providerID: 'p' }, j = new Joined({ home: temp(t), models: async () => ({ models: [mine] }) })
  let calls = 0
  j.want = async () => { calls++; throw new Error('offline') }
  const ask = () => j.work({ id: 'p' }, 'b', { mine, text: 'hello' })
  await Promise.allSettled([ask(), ask()])
  assert.equal(calls, 1)
})
async function run(t, code) {
  const home = temp(t), events = [], end = Promise.withResolvers()
  const agent = new Simple({ home, emit(e) { events.push(e); if (e.type.startsWith('session.execution.')) end.resolve(e.type) } }, { id: 'test', name: 'Test', command: [process.execPath, '-e', code] })
  const r = agent.open('one', { dir: home, fine: true, trees: {} }); r.busy = true
  t.after(() => agent.close('one'))
  await agent.deliver(r, 'msg', 'hello')
  return { status: await end.promise, text: events.find(e => e.type === 'session.text.ended')?.data.text }
}
test('a command killed after partial output fails', async t => {
  const result = await run(t, "process.stdout.write('partial', () => process.kill(process.pid, 'SIGTERM'))")
  assert.equal(result.status, 'session.execution.failed')
})
test('a split UTF-8 character survives command output', async t => {
  const result = await run(t, 'process.stdout.write(Buffer.from([195])); setTimeout(() => process.stdout.write(Buffer.from([188])), 100)')
  assert.equal(result.text, 'ü')
})
test('failed permission saves leave the current guest unchanged', t => {
  const home = temp(t), people = new People(home)
  const p = people.invite({ name: 'Sam', boards: ['one'], role: 'watch' })
  const key = people.enter(people.ticket(p.id))
  mkdirSync(people.file + '.tmp')
  assert.throws(() => people.change(p.id, { role: 'ask', boards: null, own: true }))
  assert.equal(people.who(key).role, 'watch')
  assert.deepEqual(p.boards, ['one'])
  assert.ok(!p.own)
})
test('a folder beyond Git’s search boundary has no undo history', async t => {
  const root = await repo(t), boundary = join(root, 'scratch'), dir = join(boundary, 'project')
  mkdirSync(dir, { recursive: true })
  const old = process.env.GIT_CEILING_DIRECTORIES
  t.after(() => { if (old === undefined) delete process.env.GIT_CEILING_DIRECTORIES; else process.env.GIT_CEILING_DIRECTORIES = old })
  process.env.GIT_CEILING_DIRECTORIES = boundary
  await assert.rejects(git(dir, 'rev-parse', '--show-toplevel'))
  assert.equal(tracked(dir), false)
})
