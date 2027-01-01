// The downloaded app: its own window around the same Easelbot that "npm start" opens in a browser.
import { app, BrowserWindow, Menu, dialog, nativeTheme, net, powerMonitor, screen, session, shell } from 'electron'
import { execFile, fork } from 'node:child_process'
import { connect } from 'node:net'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { addToMenu } from './menu.mjs'
import { Updater } from './update.mjs'

const root = dirname(fileURLToPath(import.meta.url)), mac = process.platform === 'darwin', data = () => join(app.getPath('userData'), 'easelbot'), memory = () => join(app.getPath('userData'), 'window.json')
let win, server, base, key, leaving = false, said = '', updater, auto = true
if (!app.requestSingleInstanceLock()) app.quit()
else { app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } }); app.whenReady().then(open) }

/** Apps started by a click get a very short PATH on Mac and Linux, so ask the person's own shell where their programs are. */
const findPath = () => new Promise(ok => {
  if (process.platform === 'win32') return ok(process.env.PATH)
  execFile(process.env.SHELL || (mac ? '/bin/zsh' : '/bin/bash'), ['-ilc', 'printf "<<%s>>" "$PATH"'], { timeout: 5000, env: { ...process.env, TERM: 'dumb' } }, (e, out) => ok([...new Set([...(String(out).match(/<<(.*)>>/)?.[1] || '').split(':'), ...(process.env.PATH || '').split(':')].filter(Boolean))].join(':'))).stdin?.end()
})
const busy = port => new Promise(ok => { const s = connect(port, '127.0.0.1', () => { s.destroy(); ok(true) }); s.on('error', () => ok(false)) })
/** The same port whenever possible, because the page keeps small choices per address. */
async function freePort() { for (let p = 4747; p < 4760; p++) if (!await busy(p)) return p; return 0 }

async function start() {
  const env = { ...process.env, PATH: await findPath(), EASELBOT_HOME: data(), PORT: String(await freePort()), ELECTRON_RUN_AS_NODE: '1', EASELBOT_DESKTOP: '1' }; mkdirSync(data(), { recursive: true })
  server = fork(join(root, 'server/index.mjs'), [], { cwd: data(), env, execPath: process.execPath, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true })
  server.on('message', heard)
  await new Promise((ok, no) => {
    const late = setTimeout(() => no(new Error('It did not start in time.')), 45000); let out = ''
    server.stdout.on('data', d => { if (base) return; out += d; const m = out.match(/(http:\/\/localhost:\d+)\/#(\w+)/); if (m) { [, base, key] = m; out = ''; clearTimeout(late); ok() } })
    server.stderr.on('data', d => { said = (said + d).slice(-1500) }); server.on('error', no); server.on('exit', () => { clearTimeout(late); no(new Error('It stopped.')); if (base && !leaving) trouble() })
  })
}
/** New versions. The page shows how far it is, and says when to restart. */
const test = process.env.EASELBOT_TEST && /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.EASELBOT_UPDATES || '') ? process.env.EASELBOT_UPDATES : ''
/** Looks a moment after the start and then every six hours. Without internet it tries again soon, and after the computer slept as well. */
function watch() {
  updater = new Updater({ version: app.getVersion(), dir: join(app.getPath('userData'), 'updates'), base: test, fetch: (u, o) => net.fetch(u, o), tell: update => { if (server?.connected) server.send({ update }) } }); if (process.env.EASELBOT_TEST && !test) return
  let next, missed = 0; const look = async () => { clearTimeout(next); if (auto) missed = await updater.check() ? 0 : missed + 1; soon(missed ? Math.min(6 * 3600e3, 60e3 * 4 ** (missed - 1)) : 6 * 3600e3) }, soon = ms => { clearTimeout(next); next = setTimeout(look, ms); next.unref() }
  soon(test ? 500 : 5000); powerMonitor.on('resume', () => { if (missed) soon(20000) })
}
function heard(m) {
  if (m?.auto !== undefined) { auto = !!m.auto; if (!updater) watch() }
  if (m?.front && win) { if (win.isMinimized()) win.restore(); win.show(); win.focus() }
  if (m?.pick) pickFolder(m.at)
  if (m?.check) updater?.check(); if (m?.page) outside('https://easelbot.com/#get'); if (m?.install && updater?.ready) { updater.restart = true; win?.close() }
}
/** The computer's own window for picking the folder to work in. Always answers, also when it is closed without picking. */
async function pickFolder(at) {
  let picked = null, wrong; try { const r = await dialog.showOpenDialog(win, { title: 'Choose a project folder', buttonLabel: 'Use this folder', ...(at && { defaultPath: at }), properties: ['openDirectory', 'createDirectory'] }); if (!r.canceled) picked = r.filePaths[0] || null } catch (e) { wrong = e.message; console.error(e.message) }
  if (server?.connected) server.send({ picked, wrong })
}
/** The last thing that happens: a waiting new version takes the place of this one, unless the person switched that off. */
const over = () => { try { if (auto || updater?.restart) updater?.finish() } catch (e) { console.error(e.message) } app.exit(0) }
async function trouble() { leaving = true; await dialog.showMessageBox({ type: 'error', message: 'Easelbot stopped', detail: (said.trim().split('\n').slice(-4).join('\n') || 'It closed by itself.') + '\n\nYour projects are safe. Open Easelbot again to go on.' }); app.exit(1) }

const web = u => { try { return /^https?:$/.test(new URL(u).protocol) } catch { return false } }, outside = u => { if (web(u)) shell.openExternal(u) }
function place() {
  let b; try { b = JSON.parse(readFileSync(memory(), 'utf8')) } catch {} const { workArea: a } = screen.getPrimaryDisplay(), seen = b && screen.getAllDisplays().some(({ workArea: w }) => b.x < w.x + w.width - 80 && b.x + b.width > w.x + 80 && b.y >= w.y - 10 && b.y < w.y + w.height - 80)
  return seen ? b : { width: Math.min(1440, a.width), height: Math.min(920, a.height) }
}
async function open() {
  if (process.platform === 'linux' && process.env.APPIMAGE && (!process.env.EASELBOT_TEST || process.env.XDG_DATA_HOME)) try { addToMenu({ image: process.env.APPIMAGE, icon: join(root, 'icon.png'), note: join(app.getPath('userData'), 'menu') }) } catch (e) { console.error(e.message) }
  Menu.setApplicationMenu(mac ? Menu.buildFromTemplate([{ role: 'appMenu' }, { label: 'Edit', submenu: ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].map(role => ({ role })) }, { role: 'windowMenu' }]) : null)
  win = new BrowserWindow({ ...place(), minWidth: 360, minHeight: 480, title: 'Easelbot', icon: join(root, 'icon.png'), backgroundColor: nativeTheme.shouldUseDarkColors ? '#111314' : '#eceeed', webPreferences: { preload: join(root, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true } })
  win.loadFile(join(root, 'opening.html')); win.on('close', closing); win.on('closed', () => { win = null; app.quit() })
  const mine = u => { try { return new URL(u).origin === base } catch { return false } }, may = new Set(['notifications', 'clipboard-sanitized-write', 'fullscreen', 'pointerLock'])
  // Talk may use the microphone, on Easelbot's own page and nowhere else. The camera stays off.
  session.defaultSession.setPermissionRequestHandler((w, what, done, { requestingUrl, mediaTypes, isMainFrame }) => done(what === 'media' ? mine(requestingUrl) && isMainFrame && mediaTypes?.length === 1 && mediaTypes[0] === 'audio' : may.has(what) && (mine(requestingUrl) || what === 'fullscreen' || what === 'pointerLock')))
  session.defaultSession.setPermissionCheckHandler((w, what, origin, d) => what === 'media' ? mine(origin) && d?.mediaType === 'audio' && d.isMainFrame !== false : may.has(what) && mine(origin))
  win.webContents.on('will-navigate', (e, u) => { if (!mine(u)) { e.preventDefault(); outside(u) } })
  // Pages open in the person's own browser. A sign-in first opens an empty window and fills in the address a moment later.
  win.webContents.setWindowOpenHandler(({ url }) => { if (url === 'about:blank') return { action: 'allow', overrideBrowserWindowOptions: { show: false, webPreferences: { sandbox: true, nodeIntegration: false } } }; outside(url); return { action: 'deny' } })
  win.webContents.on('did-create-window', w => { w.webContents.on('will-navigate', (e, u) => { e.preventDefault(); outside(u); w.destroy() }); setTimeout(() => { if (!w.isDestroyed()) w.destroy() }, 120000).unref() })
  try { await start(); await win?.loadURL(`${base}/#${key}`) } catch (e) { if (leaving) return; said ||= e.message; await trouble() }
}
/** Closing the window ends the work, so say so while an agent is busy. */
async function closing(e) {
  if (leaving) return; e.preventDefault(); const b = win.getNormalBounds(); try { writeFileSync(memory(), JSON.stringify(b)) } catch {}
  const now = base ? await fetch(base + '/api/state', { headers: { authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(2000) }).then(r => r.json()).catch(() => null) : null, n = now?.boards?.filter(b => b.status === 'working').length || 0
  if (n && !process.env.EASELBOT_TEST) { const { response } = await dialog.showMessageBox(win, { type: 'question', message: n > 1 ? `${n} projects are still being worked on` : 'An agent is still working', detail: 'Closing Easelbot stops the work. What is done so far is kept.', buttons: ['Keep working', 'Stop and close'], defaultId: 0, cancelId: 0 }); if (response === 0) { if (updater) updater.restart = false; return } }
  leaving = true; win?.close()
}
/** The server ends its own programs once this line is cut. It gets a moment for that. */
app.on('will-quit', e => { e.preventDefault(); if (!server || server.exitCode !== null || server.signalCode) return over(); leaving = true; const end = setTimeout(() => { server.kill('SIGKILL') }, 6000); server.once('exit', () => { clearTimeout(end); over() }); if (server.connected) server.disconnect() })
