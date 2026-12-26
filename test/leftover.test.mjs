import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { clearLeftover, listener } from '../server/opencode.mjs'

const dir = mkdtempSync(join(tmpdir(), 'easelbot-left-')), note = join(dir, 'note.json')
const program = (...args) => { const c = spawn(process.execPath, ['-e', 'require("http").createServer().listen(+process.argv.at(-1), "127.0.0.1", () => console.log("up"))', '--', ...args], { stdio: ['ignore', 'pipe', 'ignore'] }); kids.add(c); return c }
const gone = c => new Promise(ok => c.exitCode !== null || c.signalCode ? ok(true) : (c.once('exit', () => ok(true)), setTimeout(() => ok(false), 1500)))
const deadPid = async () => { const c = spawn(process.execPath, ['-e', '']); await new Promise(r => c.once('exit', r)); return c.pid }

// Below 32768: Linux gives the numbers above it to any connection for a while, and then nothing can listen there.
const kids = new Set(); after(() => { for (const c of kids) c.kill() })

test('an OpenCode left by a killed Easelbot is ended at the next start', async () => {
  const c = program('serve', '--port', '25991'); await new Promise(r => c.stdout.once('data', r))
  writeFileSync(note, JSON.stringify({ pid: c.pid, port: 25991, by: await deadPid() })); assert.equal(clearLeftover(note), true); assert.equal(await gone(c), true)
})
test('nothing else is ever ended', async () => {
  const by = await deadPid(), c = program('serve', '--port', '25992'); await new Promise(r => c.stdout.once('data', r))
  for (const n of [{ pid: c.pid, port: 25992, by: process.pid }, { pid: c.pid, port: 2599, by }, { pid: c.pid, port: 25993, by }, { pid: 1, port: 25992, by }, { pid: -1, port: 25992, by }, {}]) { writeFileSync(note, JSON.stringify(n)); assert.equal(clearLeftover(note), false, JSON.stringify(n)) }
  writeFileSync(note, 'broken'); assert.equal(clearLeftover(note), false)
})
test('who holds a port is read from the numbers, in any language', () => {
  const said = '\r\nAktive Verbindungen\r\n\r\n  Proto  Lokale Adresse  Remoteadresse  Status  PID\r\n  TCP    0.0.0.0:135            0.0.0.0:0              ABH\u00d6REN       1100\r\n  TCP    127.0.0.1:45991        127.0.0.1:50000        HERGESTELLT     7\r\n  TCP    127.0.0.1:45991        0.0.0.0:0              ABH\u00d6REN       4242\r\n'
  assert.equal(listener(said, 45991), 4242); assert.equal(listener(said, 4599), 0); assert.equal(listener(said, 135), 0); assert.equal(listener('', 1), 0)
})
