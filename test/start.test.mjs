import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { ask, behind, launch, runLine, stopTree, where } from '../server/start.mjs'
const windows = process.platform === 'win32'
const folder = t => { const d = mkdtempSync(join(tmpdir(), 'easelbot start ')), old = process.env.PATH; process.env.PATH = d + delimiter + old; t.after(() => { process.env.PATH = old; rmSync(d, { recursive: true, force: true, maxRetries: 5 }) }); return d }
const nasty = ['plain', 'two words', 'a"b', '%PATH%', 'x & echo no', '^caret', 'back\\', '$(id)', '!bang!', 'q"&calc&"', '']

test('the real program behind a Windows starter file is found', () => {
  assert.equal(behind('@ECHO off\r\n"%_prog%"  "%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js" %*', 'C:\\npm'), 'C:\\npm\\node_modules\\@openai\\codex\\bin\\codex.js')
  assert.equal(behind('@"%~dp0\\tool\\claude.exe" %*', 'C:\\npm').endsWith('claude.exe'), true); assert.equal(behind('echo hello', 'C:\\npm'), null)
})
test('a program gets exactly the words it was given, however it is installed', async t => {
  const d = folder(t); writeFileSync(join(d, 'say.mjs'), 'console.log(JSON.stringify(process.argv.slice(2)))')
  if (windows) { mkdirSync(join(d, 'node_modules')); writeFileSync(join(d, 'node_modules/say.mjs'), 'console.log(JSON.stringify(process.argv.slice(2)))'); writeFileSync(join(d, 'npmlike.cmd'), '@"node"  "%~dp0\\node_modules\\say.mjs" %*\r\n'); writeFileSync(join(d, 'npmlike'), '#!/bin/sh\n'); writeFileSync(join(d, 'plain.cmd'), '@echo off\r\nset HERE=%~dp0\r\nnode "%HERE%say.mjs" %*\r\n') }
  else for (const n of ['npmlike', 'plain']) { writeFileSync(join(d, n), `#!/bin/sh\nexec node "${d}/say.mjs" "$@"\n`); chmodSync(join(d, n), 0o755) }
  for (const n of ['npmlike', 'plain']) { assert.ok(where(n)?.startsWith(d), n); const out = await new Promise((ok, no) => ask(n, nasty, { cwd: d }, (e, o) => e ? no(e) : ok(o))); assert.deepEqual(JSON.parse(out), nasty, n) }
  assert.equal(where('no-such-program-here'), null)
})
test('a missing program is an error, not a crash', async () => { const e = await new Promise(r => launch('no-such-program-here').on('error', r)); assert.equal(e.code, 'ENOENT') })
test('a typed line runs in the shell, and stopping ends what it started', async () => {
  const out = await new Promise(r => { let o = ''; const c = runLine('echo one&& echo two', { stdio: ['ignore', 'pipe', 'pipe'] }); c.stdout.on('data', d => { o += d }); c.on('close', () => r(o)) }); assert.deepEqual(out.trim().split(/\s+/), ['one', 'two'])
  const c = launch('node', ['-e', 'const c=require("child_process").spawn(process.execPath,["-e","setInterval(()=>{},1e3)"]);console.log(c.pid);setInterval(()=>{},1e3)'], { detached: true, stdio: ['ignore', 'pipe', 'ignore'] }), kid = Number(await new Promise(r => c.stdout.once('data', r))), gone = new Promise(r => c.once('exit', r)); stopTree(c); await gone
  const lives = () => { try { process.kill(kid, 0); return !/^\S*Z/.test(windows ? '' : spawnSync('ps', ['-o', 'stat=', '-p', String(kid)], { encoding: 'utf8' }).stdout.trim() || 'Z') } catch { return false } }; for (let i = 0; i < 50 && lives(); i++) await new Promise(r => setTimeout(r, 100)); assert.equal(lives(), false)
})
