// Installs the finished app the way a person would, lets it find a newer version, presses Restart, and looks whether the new one came up with everything still there.
// Needs desktop/out (this version) and desktop/next (a pretend 9.9.9, with its latest.json). Meant for a throwaway computer: it installs for real.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, copyFileSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
if (!process.env.CI) throw new Error('This installs Easelbot for real. It only runs on the build computers.')
const here = dirname(fileURLToPath(import.meta.url)), wait = ms => new Promise(r => setTimeout(r, ms)), now = JSON.parse(readFileSync(join(here, '../package.json'), 'utf8')).version, sys = process.platform
const until = async (f, what, ms) => { for (const end = Date.now() + ms; Date.now() < end;) { const r = await f().catch(() => null); if (r) return r; await wait(400) } throw new Error('Waited too long for ' + what) }
let exe, data; const old = join(here, 'out'), menu = mkdtempSync(join(tmpdir(), 'menu-'))
if (sys === 'win32') { execFileSync(join(old, 'Easelbot-Windows.exe'), ['/S']); exe = ['easelbot', 'Easelbot', 'easelbot-desktop'].map(n => join(process.env.LOCALAPPDATA, 'Programs', n, 'Easelbot.exe')); exe = await until(async () => exe.find(existsSync), 'the installer', 60000); data = [process.env.APPDATA] }
else if (sys === 'darwin') { const disk = mkdtempSync(join(tmpdir(), 'disk-')); execFileSync('hdiutil', ['attach', '-nobrowse', '-readonly', '-mountpoint', disk, join(old, 'Easelbot-Mac-arm64.dmg')]); execFileSync('ditto', [join(disk, 'Easelbot.app'), '/Applications/Easelbot.app']); execFileSync('hdiutil', ['detach', '-force', disk]); exe = '/Applications/Easelbot.app/Contents/MacOS/Easelbot'; data = [join(homedir(), 'Library/Application Support')] }
else { const d = mkdtempSync(join(tmpdir(), 'my apps ')); exe = join(d, 'Easelbot.AppImage'); copyFileSync(join(old, 'Easelbot-Linux.AppImage'), exe); chmodSync(exe, 0o755); data = [process.env.XDG_CONFIG_HOME || join(homedir(), '.config')] }
const s = createServer((q, r) => { const f = join(here, 'next', basename(q.url)); console.log('asked for', q.url); existsSync(f) ? createReadStream(f).pipe(r) : r.writeHead(404).end() }); await new Promise(ok => s.listen(0, '127.0.0.1', ok))
let said = ''; const app = spawn(exe, [], { env: { ...process.env, EASELBOT_TEST: '1', EASELBOT_NO_GPU: '1', XDG_DATA_HOME: menu, EASELBOT_UPDATES: 'http://127.0.0.1:' + s.address().port }, stdio: ['ignore', 'pipe', 'pipe'], detached: true }); for (const o of [app.stdout, app.stderr]) o.on('data', d => { said = (said + d).slice(-3000) }); app.unref()
const key = () => { for (const d of data) for (const n of ['Easelbot', 'easelbot']) { const f = join(d, n, 'easelbot/access-key'); if (existsSync(f)) return [f, readFileSync(f, 'utf8').trim()] } }
const ask = async (path, body) => { const k = key(); if (!k) return null; for (let p = 4747; p < 4760; p++) { const r = await fetch(`http://127.0.0.1:${p}/api${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + k[1], 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(3000) }).catch(() => null); if (r?.ok) return r.json() } return null }
try {
  const first = await until(async () => (await ask('/state'))?.me, 'the app to open', 90000); assert.equal(first.app.version, now); assert.ok(first.app.desktop); console.log('open:', now)
  const ready = await until(async () => { const u = (await ask('/state'))?.me.app.update; return ['ready', 'page', 'failed'].includes(u?.state) && u }, 'the new version', 90000); assert.deepEqual(ready, { state: 'ready', version: '9.9.9' }); console.log('downloaded and checked')
  const [file, k] = key(), mark = join(dirname(file), 'projects/kept.txt'); mkdirSync(dirname(mark), { recursive: true }); writeFileSync(mark, 'still here'); const t = Date.now(); await ask('/app', { do: 'install' })
  const next = await until(async () => { const v = (await ask('/state'))?.me.app; return v?.version === '9.9.9' && v }, 'the new version to open', 120000); console.log('open again:', next.version, 'after', Math.round((Date.now() - t) / 1000), 's')
  assert.equal(key()[1], k); assert.equal(readFileSync(mark, 'utf8'), 'still here'); console.log('everything is still there')
  if (sys === 'linux') { const entry = readFileSync(join(menu, 'applications/easelbot.desktop'), 'utf8'); assert.ok(entry.includes(exe)); execFileSync('desktop-file-validate', [join(menu, 'applications/easelbot.desktop')], { stdio: 'inherit' }); console.log('it is in the app menu'); await until(async () => execFileSync('mount', { encoding: 'utf8' }).split('\n').filter(l => l.includes('/.mount_Easel')).length < 2, 'the old version to be let go', 15000); console.log('nothing of the old version is left') }
} catch (e) { console.error(e, '\nIt said:', said); process.exit(1) }
process.exit(0)
