// Runs a desktop app without opening it on anyone's screen: GTK can draw a window into a page, and Easelbot's own browser looks at that page.
import { spawn } from 'node:child_process'
import { accessSync, constants, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { getBrowser } from './shots.mjs'
import { cleanEnv } from './claude.mjs'
import { words } from './setup.mjs'

const wait = ms => new Promise(r => setTimeout(r, ms)), W = 1280, H = 860
const has = n => { for (const d of (process.env.PATH || '/usr/bin').split(delimiter).concat('/usr/bin')) { const f = join(d, n); try { accessSync(f, constants.X_OK); return f } catch {} } return null }
const freePort = () => new Promise((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)) }) })
/** Can this computer show a desktop app on the canvas at all? */
export const canShow = () => process.platform === 'linux' && !!(has('gtk4-broadwayd') || has('broadwayd'))
const old = dir => { try { return readdirSync(dir).some(f => /\.(py|js|c|rs|vala)$/.test(f) && statSync(join(dir, f)).size < 5e5 && /require_version\(\s*['"]Gtk['"]\s*,\s*['"]3|gtk\/gtk\.h.*3|imports\.gi\.versions\.Gtk\s*=\s*['"]3/.test(readFileSync(join(dir, f), 'utf8'))) } catch { return false } }
/** The last thing a program said before it gave up, without the noise around it. */
export const lastWords = t => String(t).split('\n').map(l => l.trim()).filter(l => l && !/Gdk-|Gtk-(WARNING|Message)|GLib-|Adwaita-WARNING|^Listening on|dconf|^\(/.test(l)).slice(-1)[0]?.slice(0, 240) || ''

export class AppWindow {
  constructor({ dir, command }) { Object.assign(this, { dir, command, said: '' }) }
  async open() {
    const [bin, ...args] = words(this.command); if (!bin) throw new Error('Say which command starts the app.')
    if (!canShow()) throw new Error('This computer can not show app windows on the canvas. Tell the person to press Run it, which opens the app on their screen.')
    const daemon = old(this.dir) ? has('broadwayd') : has('gtk4-broadwayd'); if (!daemon) throw new Error('Only GTK 4 windows can be shown here.')
    const port = await freePort(), n = 100 + Math.floor(Math.random() * 9000); this.tmp = mkdtempSync(join(tmpdir(), 'easelbot-app-')) // its own private corner, away from the desktop session
    const { WAYLAND_DISPLAY, DISPLAY, DBUS_SESSION_BUS_ADDRESS, XAUTHORITY, ...base } = cleanEnv(), env = { ...base, XDG_RUNTIME_DIR: this.tmp, GDK_BACKEND: 'broadway', BROADWAY_DISPLAY: ':' + n, GTK_A11Y: 'none', NO_AT_BRIDGE: '1', PYTHONUNBUFFERED: '1' }
    this.daemon = spawn(daemon, ['-a', '127.0.0.1', '-p', String(port), ':' + n], { env, stdio: 'ignore' }); this.daemon.on('error', () => {}); await wait(350)
    this.app = spawn(bin, args, { cwd: this.dir, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true }); this.app.on('error', e => { this.said += e.code === 'ENOENT' ? `“${bin}” is not installed on this computer.` : e.message; this.gone = true }); this.app.on('exit', () => { this.gone = true })
    for (const s of [this.app.stdout, this.app.stderr]) s.on('data', d => { this.said = (this.said + d).slice(-6000) })
    this.ctx = await (await getBrowser()).newContext({ viewport: { width: W, height: H }, acceptDownloads: false, serviceWorkers: 'block' }); this.page = await this.ctx.newPage(); this.page.setDefaultTimeout(5000); await this.page.goto(`http://127.0.0.1:${port}/`, { timeout: 8000 }); await this.page.addStyleTag({ content: 'html,body{background:transparent!important}' })
    for (let i = 0; i < 60 && !(await this.box()); i++) { if (this.gone) break; await wait(150) }
    if (!(await this.box())) { const why = lastWords(this.said); throw new Error(this.gone ? `The app closed before its window opened. ${why}` : `No window appeared. ${why || 'Is this a GTK app that opens a window?'}`) }
    await wait(450); this.rest(); return this
  }
  rest() { clearTimeout(this.idle); this.idle = setTimeout(() => this.close(), 5 * 60000); this.idle.unref?.() }
  /** Where the app's windows are, all together. */
  async box() {
    return this.page.evaluate(() => { const r = [...document.body.children].map(e => e.getBoundingClientRect()).filter(r => r.width > 20 && r.height > 20); if (!r.length) return null; const x = Math.max(0, Math.min(...r.map(a => a.left))), y = Math.max(0, Math.min(...r.map(a => a.top))); return { x, y, width: Math.min(innerWidth, Math.max(...r.map(a => a.right))) - x, height: Math.min(innerHeight, Math.max(...r.map(a => a.bottom))) - y } }).catch(() => null)
  }
  async picture() { const clip = await this.box(); if (!clip) throw new Error(`The app has no window open any more. ${lastWords(this.said)}`); this.at = clip; this.rest(); return { png: await this.page.screenshot({ clip, omitBackground: true }), width: Math.round(clip.width), height: Math.round(clip.height), elements: [], errors: [] } }
  async click(x, y) { if (![x, y].every(Number.isFinite)) throw new Error('Say where to click, as x and y in the picture.'); const b = await this.box(); if (!b) throw new Error('The app has no window open.'); await this.page.mouse.move(b.x + x, b.y + y, { steps: 6 }); await this.page.mouse.click(b.x + x, b.y + y); await wait(450) }
  async type(text, enter) { text = String(text ?? ''); if (text.length > 1000) throw new Error('That is too much text at once.'); await this.page.keyboard.type(text, { delay: 12 }); if (enter) await this.page.keyboard.press('Enter'); await wait(450) }
  async key(k) { if (!/^(Enter|Tab|Escape|Backspace|Delete|Space|Arrow(Up|Down|Left|Right)|Home|End|Page(Up|Down)|(Control|Shift|Alt)\+[A-Za-z]+)$/.test(k)) throw new Error('Use a key such as Enter, Tab, Escape, ArrowDown or Control+s.'); await this.page.keyboard.press(k); await wait(450) }
  async close() {
    clearTimeout(this.idle); const { ctx, app, daemon, tmp } = this; this.closed = true; this.ctx = this.page = null; await ctx?.close().catch(() => {})
    if (app?.pid && app.exitCode === null) { try { process.kill(-app.pid, 'SIGTERM') } catch {} setTimeout(() => { if (app.exitCode === null && !app.signalCode) try { process.kill(-app.pid, 'SIGKILL') } catch {} }, 1500).unref() } daemon?.kill(); if (tmp) rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 100 })
  }
}

export const appSize = [W, H]
