#!/usr/bin/env node
// One click: starts Easelbot if it isn't running, then opens it in your browser, already signed in.
//   easelbot             open it
//   easelbot install     add it to your app menu (Linux)
//   easelbot uninstall   take it out again
//   easelbot network     a link for another device on your home network, works once
//   easelbot network off stop other devices
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), home = process.env.EASELBOT_HOME || (existsSync(join(root, 'installed')) ? join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'easelbot', 'data') : join(root, 'data')), port = Number(process.env.PORT || 4747)
const apps = join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'applications'), entry = join(apps, 'easelbot.desktop'), pathFile = join(home, 'path')
const wait = ms => new Promise(r => setTimeout(r, ms))
const fail = m => { console.error(m); if (!process.stdout.isTTY) spawnSync('notify-send', ['-a', 'Easelbot', 'Easelbot could not open', m]); process.exit(1) }

const ask = (path, body) => fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { authorization: 'Bearer ' + readFileSync(join(home, 'access-key'), 'utf8').trim(), 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) })
async function network(on) {
  const r = await ask('/api/network', { on }).catch(() => null), v = await r?.json().catch(() => null)
  if (!r) fail('Open Easelbot first, then try again.'); if (!r.ok) fail(v?.error || 'That did not work.')
  if (!on) return console.log('Other devices can no longer open Easelbot.')
  console.log(`Open this on the other device. It works once, for 30 minutes:\n${v.link}`)
  spawnSync('qrencode', ['-t', 'ANSIUTF8'], { input: v.link, stdio: ['pipe', 'inherit', 'ignore'] })
}
/** A code that signs one browser in, once. null when Easelbot isn't running. */
async function ticket() {
  let key; try { key = readFileSync(join(home, 'access-key'), 'utf8').trim() } catch { key = '' }
  let r; try { r = await fetch(`http://127.0.0.1:${port}/api/ticket`, { method: 'POST', headers: { authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(3000) }) } catch { return null }
  const t = r.ok && (await r.json().catch(() => null))?.ticket
  return t || fail(`Something else is already using port ${port}.`)
}
async function open() {
  let t = await ticket()
  if (!t) {
    mkdirSync(home, { recursive: true }); const logFile = join(home, 'easelbot.log'), log = openSync(logFile, 'w', 0o600)
    // App menus often start programs without your terminal's PATH, so remember where your AI programs were found.
    const PATH = [process.env.PATH, existsSync(pathFile) && readFileSync(pathFile, 'utf8').trim()].filter(Boolean).join(':')
    let ended = false; const child = spawn(process.execPath, [join(root, 'server/index.mjs')], { cwd: root, detached: true, stdio: ['ignore', log, log], env: { ...process.env, PATH, EASELBOT_APP: '1', EASELBOT_HOME: home } })
    child.on('exit', () => { ended = true }).on('error', () => { ended = true }); child.unref()
    for (const until = Date.now() + 30000; !t && !ended && Date.now() < until;) { await wait(150); t = await ticket() }
    if (!t) fail(readFileSync(logFile, 'utf8').trim().split('\n').pop() || 'It did not start in time.')
  }
  const url = `http://localhost:${port}/#t=${t}`
  if (process.env.EASELBOT_PRINT) return console.log(url)
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : ['xdg-open', [url]]
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).on('error', () => fail('No browser could be opened.')).unref()
}
const quote = s => '"' + s.replace(/[\\"`$]/g, '\\$&').replaceAll('\\', '\\\\').replaceAll('%', '%%') + '"'
function install() {
  if (process.platform !== 'linux') fail('Adding Easelbot to the app menu only works on Linux so far. Run "npm start" instead.')
  mkdirSync(apps, { recursive: true }); mkdirSync(home, { recursive: true }); writeFileSync(pathFile, process.env.PATH || '')
  writeFileSync(entry, ['[Desktop Entry]', 'Type=Application', 'Name=Easelbot', 'Comment=A visual canvas for the AI you already use', `Exec=${quote(process.execPath)} ${quote(join(root, 'bin/easelbot.mjs'))}`, `Icon=${join(root, 'public/icon.svg')}`, 'Terminal=false', 'Categories=Development;', 'Keywords=opencode;agent;canvas;ai;', ''].join('\n'))
  const old = join(apps, 'loupe.desktop'); if (existsSync(old) && readFileSync(old, 'utf8').includes(root)) rmSync(old) // its name before it was called Easelbot
  spawnSync('update-desktop-database', [apps]); console.log('Easelbot is in your app menu.')
}
const what = process.argv[2]
if (what === 'install') install()
else if (what === 'uninstall') { rmSync(entry, { force: true }); spawnSync('update-desktop-database', [apps]); console.log('Easelbot is out of your app menu. Your projects are untouched.') }
else if (what === 'network') await network(process.argv[3] !== 'off')
else await open()
