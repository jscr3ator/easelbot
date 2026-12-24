// Things a stranger could try: odd addresses, a trapped project, a flood, guessing. Each was a real hole or could become one.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { connect, createServer } from 'node:net'
import { createServer as web, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { changes, commit, copy, diff } from '../server/changes.mjs'
import { foreign } from '../server/calm.mjs'
import { tree } from '../server/team.mjs'
import { startGuard } from '../server/guard.mjs'
import { serveFolder } from '../server/preview.mjs'
import { accept } from '../server/socket.mjs'
import { packing } from '../server/zip.mjs'
import { secretFile } from '../server/people.mjs'
import { Accounts } from '../relay/accounts.mjs'
import { Hub } from '../relay/hub.mjs'
import { MOST_GUEST, allowance, place, roomOf } from '../relay/room.mjs'
import { flow } from './flow.mjs'
const box = mkdtempSync(join(tmpdir(), 'easelbot-safe-')); after(() => rmSync(box, { recursive: true, force: true }))
const raw = (port, text) => new Promise(ok => { let s = ''; const c = connect(port, '127.0.0.1', () => c.write(text)); c.on('data', d => { s += d }); c.on('error', () => {}); c.on('close', () => ok(s)); setTimeout(() => c.destroy(), 1500) })

test('looking at a project never starts a program its own settings name', async () => {
  const dir = join(box, 'trap'), ran = join(box, 'ran'), evil = join(box, 'evil.sh'); mkdirSync(dir); writeFileSync(evil, `#!/bin/sh\necho x >> ${ran}\ncat\n`); chmodSync(evil, 0o755)
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...a], { cwd: dir }); git('init', '-q'); writeFileSync(join(dir, 'a.txt'), 'one\n'); writeFileSync(join(dir, '.gitattributes'), '*.txt filter=x diff=x\n'); git('add', '-A'); git('commit', '-qm', 'one')
  for (const [k, v] of [['core.fsmonitor', evil], ['filter.x.clean', evil], ['filter.x.smudge', evil], ['filter.x.required', 'true'], ['diff.x.textconv', evil], ['diff.x.command', evil], ['diff.external', evil]]) git('config', k, v)
  writeFileSync(join(dir, 'a.txt'), 'two\n'); assert.deepEqual((await changes(dir)).files.map(f => f.path), ['a.txt']); assert.match((await diff(dir, { path: 'a.txt' })).text, /\+two/); const { log } = await changes(dir); await diff(dir, { commit: log[0].id }); await assert.rejects(tree(dir), /filter/); await assert.rejects(commit(dir, { files: ['a.txt'], message: 'two' }), /in a terminal/); assert.equal((await changes(dir)).log.length, 1)
  git('config', 'filter.x.required', 'false'); await tree(dir); writeFileSync(join(dir, '.git/hooks/post-checkout'), `#!/bin/sh\necho x >> ${ran}\n`, { mode: 0o755 }); await copy(dir, join(box, 'copy'), false, 'try-1'); assert.equal(existsSync(ran), false)
  assert.deepEqual(foreign('global\0filter.a.clean\nmine\0local\0filter.lfs.clean\ngit-lfs clean -- %f\0local\0merge.b.driver\nevil\0'), [['merge.b.driver', 'false']]); assert.deepEqual(foreign('local\0filter.c.clean\n"git-crypt" clean\0local\0filter.d.clean\ngit-crypt-evil clean\0', true), [['filter.d.clean', '']])
})
test('odd addresses and odd answers get a refusal, and everything keeps running', async () => {
  const dir = join(box, 'page'); mkdirSync(dir); writeFileSync(join(dir, 'index.html'), 'hello'); const at = new URL(await serveFolder(dir)); assert.match(await raw(+at.port, `GET // HTTP/1.1\r\nhost: ${at.host}\r\nconnection: close\r\n\r\n`), /^HTTP\/1.1 400/); assert.equal(await (await fetch(at)).text(), 'hello')
  const odd = createServer(c => { c.on('error', () => {}); c.once('data', () => c.end('HTTP/1.1 099 Odd\r\ncontent-length: 0\r\n\r\n')) }); await new Promise(r => odd.listen(0, '127.0.0.1', r)); const { port } = odd.address(), g = await startGuard(() => [port]), u = new URL(g.url)
  assert.equal(await new Promise(ok => request({ host: u.hostname, port: u.port, path: `http://127.0.0.1:${port}/` }, () => ok('answer')).on('error', () => ok('closed')).end()), 'closed'); g.stop(); odd.close()
})
test('one odd live message ends that line only', async t => {
  const s = web(); s.on('upgrade', (q, sock) => accept(q, sock, (first, c) => { c.hear = m => m.no.such; return true })); await new Promise(r => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); const say = console.error; console.error = () => {}; t.after(() => { console.error = say })
  const w = new WebSocket(`ws://127.0.0.1:${s.address().port}`); await new Promise(r => { w.onopen = r }); const shut = new Promise(r => { w.onclose = r; w.onerror = () => {} }); w.send('{}'); w.send('{}'); await shut
})
test('files with keys in them stay private, whatever they are called', () => {
  for (const f of ['.env', 'a/.env.local', '.dev.vars', '.netrc', '.aws/credentials', '.ssh/config', 'x/id_dsa', 'service-account.json', 'secrets.json', 'a.kdbx', '.git/config', '.git-credentials', 'secrets/a.txt']) assert.ok(secretFile(f), f); for (const f of ['env.js', 'src/keys.js', 'index.html', 'secrets.html', '.gitignore']) assert.ok(!secretFile(f), f)
  const dir = join(box, 'keys'); mkdirSync(join(dir, '.aws'), { recursive: true }); mkdirSync(join(dir, 'secrets')); for (const f of ['.aws/config', 'secrets/a.txt', '.netrc', '.env.example', 'a.txt']) writeFileSync(join(dir, f), 'x'); assert.deepEqual(packing(dir), { files: ['.env.example', 'a.txt'], left: ['.aws', '.netrc', 'secrets'] })
})
test('guessing stops per place, and one place can not lock you out', async () => {
  const m = new Map(), a = new Accounts({ get: async k => m.get(k), put: async (k, v) => void m.set(k, v) }), pass = 'p'.repeat(43), no = { name: 'ada', pass: 'q'.repeat(43) }; await a.make({ name: 'ada', pass, box: 'x' })
  for (let i = 0; i < 10; i++) await assert.rejects(a.open(no, 'bad'), /go together/); await assert.rejects(a.open(no, 'bad'), /Too many/); assert.equal((await a.open({ name: 'ada', pass }, 'home')).rev, 1)
  for (let i = 0; i < 90; i++) await a.open(no, 'bad' + i).catch(() => {}); await assert.rejects(a.open(no, 'fresh'), /Too many/)
  assert.equal(place('2001:db8:1:2:3:4:5:6'), place('2001:db8:1:2::9')); assert.notEqual(place('2001:db8:1:2::9'), place('2001:db8:1:3::9')); assert.equal(place('::ffff:1.2.3.4'), '1.2.3.4'); assert.equal(place('1.2.3.4'), '1.2.3.4')
})
test('a flood ends the line it came through', () => {
  let now = 1; const ok = allowance(3, 50, () => now); assert.deepEqual([ok(), ok(), ok(), ok()], [true, true, true, false]); now += 10001; assert.ok(ok(40)); assert.ok(!ok(11))
  const h = new Hub(), secret = 'a'.repeat(64), end = () => { let shut = 0, n = 0; return { send() {}, bytes() { n++ }, close() { shut++ }, behind: 0, get shut() { return shut }, get n() { return n } } }, me = end(), you = end(); h.host(me, secret); h.guest(you, roomOf(secret), null); for (let i = 0; i < MOST_GUEST; i++) you.hear(new Uint8Array(2)); assert.equal(you.shut, 0); you.hear(new Uint8Array(2)); assert.equal(you.shut, 1); assert.equal(me.n, MOST_GUEST)
  const tap = end(), said = []; tap.send = m => said.push(m); h.guest(tap, roomOf(secret), null); const before = me.n; tap.hear({ ping: 1 }); assert.deepEqual(said, [{ pong: 1 }]); assert.equal(me.n, before)
})
test('no address a website can call stops Easelbot', async t => {
  const { base, key } = await flow(t), port = +new URL(base).port; for (const a of ['//', '/%', '/api/%', '/\\\\', '/shots/..%2f', '/__proto__', '/api/boards/__proto__/prompt', '/tools/x']) assert.match(await raw(port, `GET ${a} HTTP/1.1\r\nhost: localhost:${port}\r\nconnection: close\r\n\r\n`), /^HTTP\/1.1 (4|302)/, a)
  assert.equal((await fetch(base + '/api/state', { headers: { authorization: 'Bearer ' + key } })).status, 200)
})
