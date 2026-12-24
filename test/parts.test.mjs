// The newer parts: live connection, setup, checkpoints, running programs, and how things are laid out and worded.
import test from 'node:test'; import { sweep } from './sweep.mjs'
import assert from 'node:assert/strict'; import { createServer } from 'node:http'; import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { accept } from '../server/socket.mjs'; import { calls, nextRun, words } from '../server/setup.mjs'; import { runner } from '../server/terminal.mjs'
import * as git from '../server/changes.mjs'; import { Screen } from '../public/term.js'; import { runs, sizeOf } from '../public/layout.js'; import { jobOf } from '../public/plain.js'
const temp = t => { const d = mkdtempSync(join(tmpdir(), 'easelbot-')); t.after(() => sweep(d)); return d }

test('the live connection lets in the right key only, and carries long messages whole', async t => {
  const s = createServer(); s.on('upgrade', (q, sock) => accept(q, sock, (m, me) => { if (m.key !== 'right') return false; me.hear = x => me.send({ back: x.text, long: 'é'.repeat(50000) }); me.send({ hello: 1 }); return true })); await new Promise(r => s.listen(0, '127.0.0.1', r)); t.after(() => { s.closeAllConnections(); s.close() })
  const at = `ws://127.0.0.1:${s.address().port}/`, dial = first => new Promise(done => { const w = new WebSocket(at), got = []; w.onopen = () => w.send(first); w.onmessage = e => { const m = JSON.parse(e.data); got.push(m); if (m.hello) w.send(JSON.stringify({ text: 'hé' })); if (m.back) w.close() }; w.onclose = () => done(got) })
  assert.deepEqual(await dial('{"key":"wrong"}'), []); assert.deepEqual(await dial('not json'), []); assert.deepEqual(await dial('{"key":"' + 'x'.repeat(20000) + '"}'), [])
  const got = await dial('{"key":"right"}'); assert.equal(got[1].back, 'hé'); assert.equal(got[1].long.length, 50000)
})
test('schedules land on the right day and time', () => {
  const fri = new Date(2026, 11, 18, 10, 0).getTime(), day = x => { const d = new Date(x); return [d.getDate(), d.getHours(), d.getMinutes()] }
  assert.deepEqual(day(nextRun({ type: 'daily', time: '09:30' }, fri)), [19, 9, 30]); assert.deepEqual(day(nextRun({ type: 'daily', time: '10:30' }, fri)), [18, 10, 30]); assert.deepEqual(day(nextRun({ type: 'weekdays', time: '09:00' }, fri)), [21, 9, 0])
  assert.deepEqual(day(nextRun({ type: 'weekly', day: 5, time: '10:00' }, fri)), [25, 10, 0]); assert.equal(nextRun({ type: 'hours', every: 2 }, fri), fri + 72e5); assert.equal(nextRun({ type: 'once', at: new Date(fri - 1).toISOString() }, fri), null)
})
test('another device can look at the setup but not change it', () => { for (const [name, open] of Object.entries(calls)) if (/^(add|drop|turn|save|sign|set|make|from|delete|forget)/i.test(name)) assert.equal(open, 0, name); assert.equal(calls.runNow, 1, 'starting a saved schedule is the same as sending a request') })
test('a command line is split into words, never run by a shell', () => assert.deepEqual(words(`npx -y "my app" 'a b' $(rm) ;x`), ['npx', '-y', 'my app', 'a b', '$(rm)', ';x']))
test('programs run directly, and only ones inside the project', t => {
  const d = temp(t); writeFileSync(join(d, 'a; rm -rf x.py'), ''); writeFileSync(join(d, 'n.txt'), ''); assert.deepEqual(runner(d, 'a; rm -rf x.py'), { command: process.platform === 'win32' ? 'python' : 'python3', args: ['./a; rm -rf x.py'] })
  for (const p of ['../x.py', '/etc/passwd', 'n.txt', 'missing.py']) assert.throws(() => runner(d, p), undefined, p)
})
test('checkpoints save only what was picked, and names can not become options', async t => {
  const d = temp(t), g = (...a) => execFileSync('git', ['-C', d, ...a], { encoding: 'utf8', stdio: 'pipe' }); g('init', '-q', '-b', 'main'); g('config', 'user.name', 'Test'); g('config', 'user.email', 'test@example.com'); g('config', 'commit.gpgsign', 'false')
  writeFileSync(join(d, 'one.txt'), 'one\n'); writeFileSync(join(d, 'two words.txt'), 'two\n'); assert.deepEqual((await git.changes(d)).files.map(f => [f.path, f.how]), [['one.txt', 'new'], ['two words.txt', 'new']])
  await git.commit(d, { files: ['two words.txt'], message: '--amend' }); const c = await git.changes(d); assert.deepEqual(c.files.map(f => f.path), ['one.txt']); assert.equal(c.log[0].text, '--amend'); assert.match((await git.diff(d, { path: 'one.txt' })).text, /^\+one/)
  await assert.rejects(git.commit(d, { files: ['../x'], message: 'x' })); await assert.rejects(git.branch(d, { name: '--force', make: true })); await assert.rejects(git.diff(d, { path: '../x' })); await assert.rejects(git.push(d), /not kept online/)
  await git.branch(d, { name: 'a new idea', make: true }); assert.equal((await git.changes(d)).branch, 'a-new-idea')
})
test('a copy of a project keeps the original untouched until it is brought back', async t => {
  const d = temp(t), to = join(temp(t), 'copy'), g = (...a) => execFileSync('git', ['-C', d, ...a], { stdio: 'pipe' }); g('init', '-q', '-b', 'main'); g('config', 'user.name', 'Test'); g('config', 'user.email', 'test@example.com'); g('config', 'commit.gpgsign', 'false'); g('config', 'core.autocrlf', 'false'); writeFileSync(join(d, 'a.txt'), 'old\n'); g('add', '-A'); g('commit', '-qm', 'x')
  const made = await git.copy(d, to, false, 'easelbot/test'); writeFileSync(join(to, 'a.txt'), 'new\n'); assert.equal(readFileSync(join(d, 'a.txt'), 'utf8'), 'old\n'); await git.bringBack(to, d, made?.base ?? made); assert.equal(readFileSync(join(d, 'a.txt'), 'utf8'), 'new\n'); await git.dropCopy(to, d, 'easelbot/test'); assert.equal(existsSync(to), false)
})
test('the terminal shows what a program draws, and a story keeps its words whole', () => {
  const s = new Screen(12, 4); s.write('one\r\ntwo\x1b[31m red\x1b[0m\r\n'); assert.match(s.text(), /^one\ntwo red/); s.write('\x1b[2J\x1b[Hnew'); assert.match(s.text(), /^new/); assert.doesNotMatch(s.text(), /one/)
  const a = new Screen(12, 6); a.soft = true; a.write('the fog is rolling in fast'); assert.equal(a.text().trim(), 'the fog is\nrolling in\nfast'); const b = new Screen(6, 4); b.write('abcdefgh'); assert.match(b.text(), /^abcdef\n?gh/)
})
test('very long pages are shortened on the canvas, normal ones are not', () => { const long = sizeOf({ view: 'phone', w: 390, h: 6000 }), whole = sizeOf({ view: 'phone', w: 390, h: 6000 }, true), usual = sizeOf({ view: 'desktop', w: 1280, h: 800 }); assert.ok(long.h < whole.h / 2); assert.ok(long.long); assert.ok(!usual.long) })
test('knows what can be played, and what a tool does whatever it is called', () => { for (const p of ['game.py', 'a/b.mjs', 'x.sh']) assert.ok(runs(p), p); for (const p of ['page.html', 'notes.md', '', undefined]) assert.ok(!runs(p)); assert.equal(jobOf('write_file'), 'write'); assert.equal(jobOf('multiedit'), 'edit') })
