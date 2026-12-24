// Keeps the downloaded app up to date: looks for a newer release, downloads it quietly, checks it, and puts it in place once the app has closed.
import { createHash } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { accessSync, chmodSync, constants, copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
const RELEASES = 'https://github.com/jscr3ator/easelbot/releases', plain = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/
export const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false }
const writable = p => { try { accessSync(p, constants.W_OK); return true } catch { return false } }
/** How this copy can be replaced. Null when only the person can do it, such as a .deb, which needs their password. */
export function wayOf({ platform, arch, env, exe }) {
  if (platform === 'win32') return existsSync(join(dirname(exe), 'Uninstall Easelbot.exe')) ? { file: 'Easelbot-Windows.exe', how: 'installer' } : null
  if (platform === 'darwin') { const at = exe.match(/^(.*?\.app)\//)?.[1]; return at && !/\/AppTranslocation\/|^\/Volumes\//.test(at) && writable(at) && writable(dirname(at)) ? { file: `Easelbot-Mac-${arch === 'arm64' ? 'arm64' : 'x64'}.dmg`, how: 'bundle', at } : null }
  const at = env.APPIMAGE; return at && existsSync(at) && writable(at) && writable(dirname(at)) ? { file: 'Easelbot-Linux.AppImage', how: 'file', at } : null
}
const sum = async f => { const h = createHash('sha256'); for await (const c of createReadStream(f)) h.update(c); return h.digest('hex') }
const run = (cmd, args) => new Promise((ok, no) => execFile(cmd, args, { timeout: 180000 }, (e, out, err) => e ? no(new Error(String(err || e.message).trim().split('\n').at(-1))) : ok(out)))
/** Waits for this app to be gone, then does the rest. A plain shell, because our own program is what gets replaced. */
const after = (script, ...args) => spawn('/bin/sh', ['-c', 'while kill -0 "$1" 2>/dev/null; do sleep .2; done; shift; ' + script, 'easelbot-update', String(process.pid), ...args], { detached: true, stdio: 'ignore', cwd: homedir() }).unref()

export class Updater {
  /** `tell` hears { state: 'getting' | 'ready' | 'page' | 'none' | 'failed', version, percent }. */
  constructor({ version, dir, tell, from = process, base = '' }) { Object.assign(this, { version, dir, tell, base, way: wayOf({ platform: from.platform, arch: from.arch, env: from.env, exe: from.execPath }), ready: null, busy: null, restart: false }) }
  check() { return this.busy ??= this.look().catch(e => { this.tell({ state: 'failed', why: e.message }) }).finally(() => { this.busy = null }) }
  async look() {
    if (this.ready) return this.tell({ state: 'ready', version: this.ready.version })
    const r = await fetch((this.base || RELEASES + '/latest/download') + '/latest.json', { signal: AbortSignal.timeout(20000), cache: 'no-store' }); if (!r.ok) throw new Error('The newest version could not be looked up.')
    const now = await r.json(), v = now.version; if (typeof v !== 'string' || !plain.test(v)) throw new Error('The newest version could not be read.')
    if (!newer(v, this.version)) { rmSync(this.dir, { recursive: true, force: true }); return this.tell({ state: 'none' }) }
    // Tried once and still the old version: something on this computer is in the way, so leave it to the person.
    const note = join(this.dir, 'tried'), tried = existsSync(note) && readFileSync(note, 'utf8') === v, want = this.way && now.files?.[this.way.file]
    if (tried || !want || !/^[0-9a-f]{64}$/.test(want.sha256) || !(want.size > 0 && want.size < 1e9)) return this.tell({ state: 'page', version: v })
    mkdirSync(this.dir, { recursive: true }); for (const f of readdirSync(this.dir)) if (f !== v && f !== 'tried') rmSync(join(this.dir, f), { recursive: true, force: true })
    const into = join(this.dir, v), file = join(into, this.way.file); mkdirSync(into, { recursive: true })
    if (!existsSync(file) || await sum(file) !== want.sha256) await this.get(v, want, file)
    if (this.way.how === 'bundle') await this.unpack(into, file)
    this.ready = { version: v, file, into }; this.tell({ state: 'ready', version: v })
  }
  async get(v, want, file) {
    this.tell({ state: 'getting', version: v, percent: 0 })
    const r = await fetch((this.base || `${RELEASES}/download/v${v}`) + '/' + this.way.file, { signal: AbortSignal.timeout(30 * 60000) }); if (!r.ok) throw new Error('The new version could not be downloaded.')
    const h = createHash('sha256'); let n = 0, last = 0; const count = new Transform({ transform: (c, _, done) => { n += c.length; h.update(c); const p = Math.floor(n / want.size * 100); if (p > last) { last = p; this.tell({ state: 'getting', version: v, percent: Math.min(99, p) }) } done(n > want.size ? new Error('The download is not what it should be.') : null, c) } })
    await pipeline(r.body, count, createWriteStream(file + '.part')); if (n !== want.size || h.digest('hex') !== want.sha256) { rmSync(file + '.part', { force: true }); throw new Error('The download is not what it should be.') }
    renameSync(file + '.part', file)
  }
  /** Mac: the new app is taken out of its disk image and checked while the old one is still running. */
  async unpack(into, file) {
    const at = join(into, 'disk'), out = join(into, 'Easelbot.app'); rmSync(out, { recursive: true, force: true }); await run('/usr/bin/hdiutil', ['attach', '-nobrowse', '-readonly', '-mountpoint', at, file])
    try { await run('/usr/bin/ditto', [join(at, 'Easelbot.app'), out]) } finally { await run('/usr/bin/hdiutil', ['detach', '-force', at]).catch(() => {}) } await run('/usr/bin/codesign', ['--verify', '--deep', out])
  }
  /** Called at the very end, when nothing of the old version is running any more except this process. */
  finish() {
    const r = this.ready; if (!r) return; writeFileSync(join(this.dir, 'tried'), r.version); const { how, at } = this.way
    if (how === 'installer') return spawn(r.file, ['--updated', '/S', ...(this.restart ? ['--force-run'] : [])], { detached: true, stdio: 'ignore', cwd: homedir() }).unref()
    if (how === 'file') { copyFileSync(r.file, at + '.new'); chmodSync(at + '.new', 0o755); renameSync(at + '.new', at); if (this.restart) after('exec "$1"', at); return }
    after('mv "$1" "$1.old" && { ditto "$2" "$1" && rm -rf "$1.old" || { rm -rf "$1"; mv "$1.old" "$1"; }; }; [ "$3" = 1 ] && open "$1"', at, join(r.into, 'Easelbot.app'), this.restart ? '1' : '0')
  }
}
