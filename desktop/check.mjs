// Opens the finished app the way a person would, gives it one request with a pretend AI, and looks at what happened.
// Usage: node check.mjs <the app's program file>. Pictures go to desktop/out/check.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from '../node_modules/playwright-core/index.mjs'
const here = dirname(fileURLToPath(import.meta.url)), exe = resolve(process.argv[2]), shots = join(here, 'out/check'), tmp = mkdtempSync(join(tmpdir(), 'easelbot check ')), bin = join(tmp, 'bin'), user = join(tmp, 'user'), win = process.platform === 'win32'
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, what, ms = 40000) => { for (const end = Date.now() + ms; Date.now() < end;) { const r = await f(); if (r) return r; await wait(200) } throw new Error('Waited too long for ' + what) }, open = port => new Promise(ok => { const s = connect(port, '127.0.0.1', () => { s.destroy(); ok(true) }); s.on('error', () => ok(false)) })
mkdirSync(shots, { recursive: true }); mkdirSync(join(bin, 'node_modules/codex'), { recursive: true }); mkdirSync(user)
// The pretend AI, installed exactly like npm does it on each system.
const agent = join(bin, 'node_modules/codex/codex.mjs'); writeFileSync(agent, '#!/usr/bin/env node\n' + readFileSync(join(here, '../test/flow-agent.mjs'), 'utf8')); chmodSync(agent, 0o755)
if (win) { writeFileSync(join(bin, 'codex.cmd'), '@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\nSET "_prog=node"\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\codex\\codex.mjs" %*\r\n'); writeFileSync(join(bin, 'codex'), '#!/bin/sh\n') }
else { writeFileSync(join(bin, 'codex'), `#!/bin/sh\nexec node "${agent}" "$@"\n`); chmodSync(join(bin, 'codex'), 0o755) }
// Loose files may not use the sandbox on the build computer. The installed package has to work with it, as on anyone's Ubuntu.
const loose = process.platform === 'linux' && process.env.CI && !process.env.INSTALLED
const app = await _electron.launch({ executablePath: exe, args: ['--user-data-dir=' + user, ...(loose ? ['--no-sandbox'] : [])], env: { ...process.env, PATH: bin + delimiter + process.env.PATH, EASELBOT_TEST: '1', EASELBOT_BROWSER: 'own', EASELBOT_NO_GPU: '1', EASELBOT_NO_SANDBOX: loose ? '1' : '' }, timeout: 60000 })
let p; try {
  p = await app.firstWindow(); p.setDefaultTimeout(30000); const errors = []; p.on('pageerror', e => errors.push(e.message))
  await p.waitForURL(/^http:\/\/localhost:\d+\//, { timeout: 60000 }); const port = Number(new URL(p.url()).port)
  await p.waitForSelector('#who b', { state: 'attached' }); await until(() => p.locator('#who').textContent().then(t => /Codex/.test(t)), 'the AI to be found'); await wait(1200); await p.screenshot({ path: join(shots, 'home.png') }); console.log('opens, and finds the AI')
  assert.equal(await p.evaluate(() => typeof require + typeof process), 'undefinedundefined'); console.log('a page has no way into the computer')
  await app.evaluate(({ shell }) => { globalThis.went = []; shell.openExternal = async u => { globalThis.went.push(u) } }); const went = () => app.evaluate(() => globalThis.went)
  await p.evaluate(() => { window.open('https://example.com/a', '_blank', 'noopener'); window.open('file:///etc/hosts') }); await p.evaluate(() => { const w = window.open('about:blank'); setTimeout(() => { w.location = 'https://example.com/b' }, 400) })
  await until(async () => (await went()).length >= 2, 'links to open outside'); assert.deepEqual((await went()).sort(), ['https://example.com/a', 'https://example.com/b']); console.log('links open in the normal browser')
  // Picking the folder to work in. The window itself belongs to the system and can't be clicked from here, so its answer is pretended. Everything around it is real.
  const folder = join(tmp, 'My tea shop'), tag = p.locator('#opts [data-key=folder]'); mkdirSync(folder); await app.evaluate(({ dialog, BrowserWindow }, folder) => { globalThis.asked = []; dialog.showOpenDialog = async (w, o) => { globalThis.asked.push([w === BrowserWindow.getAllWindows()[0], ...o.properties]); return globalThis.asked.length === 1 ? { canceled: true, filePaths: [] } : { canceled: false, filePaths: [folder] } } }, folder)
  const asked = () => app.evaluate(() => globalThis.asked), idle = () => until(() => p.locator('#in-folder:not([aria-busy])').count(), 'the window to be done'); await p.click('#in-folder'); await until(async () => (await asked()).length === 1, 'the window for folders'); await idle(); assert.equal(await tag.count(), 0); await p.click('#in-folder'); await tag.waitFor(); assert.equal(await tag.innerText(), 'My tea shop'); assert.deepEqual((await asked())[1], [true, 'openDirectory', 'createDirectory']); await p.screenshot({ path: join(shots, 'folder.png') }); await tag.locator('button').click(); await until(async () => !await tag.count(), 'no folder'); console.log('asks the computer for a folder, and takes no for an answer')
  { const c = await p.context().newCDPSession(p); for (const type of ['dragEnter', 'dragOver', 'drop']) await c.send('Input.dispatchDragEvent', { type, x: 300, y: 300, data: { items: [], files: [folder], dragOperationsMask: 1 } }); await tag.waitFor(); assert.equal(await tag.innerText(), 'My tea shop'); await tag.locator('button').click(); await until(async () => !await tag.count(), 'no folder'); console.log('a dropped folder is the one to work in') }
  await p.fill('#text', 'Tea shop'); await p.click('#send'); await p.waitForSelector('#title:visible'); const key = readFileSync(join(user, 'easelbot/access-key'), 'utf8').trim()
  const state = () => fetch(`http://127.0.0.1:${port}/api/state`, { headers: { authorization: 'Bearer ' + key } }).then(r => r.json()), b = await until(async () => (await state()).boards.find(b => b.status !== 'working' && b.turns[0]?.reply), 'an answer'); console.log('the AI answers:', b.status, JSON.stringify(b.turns[0].reply).slice(0, 80))
  assert.ok(existsSync(join(b.dir, '.git')), 'a project starts with its history'); writeFileSync(join(b.dir, 'index.html'), '<h1 style="font:90px sans-serif;color:#ff4b33">Tea shop</h1>')
  await p.fill('#text', 'Again'); await p.click('#send'); const frames = await until(async () => (await state()).boards.find(x => x.id === b.id && x.status !== 'working' && x.frames?.length)?.frames, 'a picture', 120000); console.log('gets its own browser and takes pictures of the work:', frames.length)
  await wait(1500); await p.screenshot({ path: join(shots, 'canvas.png') }); assert.deepEqual(errors, [])
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()).catch(() => {}); await until(async () => !await open(port), 'everything to stop', 15000); console.log('closing it leaves nothing running')
} catch (e) { await p?.screenshot({ path: join(shots, 'problem.png') }).catch(() => {}); console.error(e); await app.close().catch(() => {}); process.exit(1) }
process.exit(0)
