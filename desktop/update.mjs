// Keeps the downloaded app up to date: looks for a newer release, downloads it quietly, checks it, and puts it in place once the app has closed.
import { createHash } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import { accessSync, chmodSync, constants, copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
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

/** Starts the new file without the files the old version had open. Holding on to those would keep the old version mounted, and on the disk, until the next closing. A plain sh can't let go of all of them, bash can. */
export const clean = `command -v bash >/dev/null && exec bash -c 'for f in /proc/$$/fd/*; do n=\${f##*/}; [ "$n" -gt 2 ] && eval "exec $n>&-"; done 2>/dev/null; exec "$0"' "$1"; exec "$1"`

export class Updater {
  /** `fetch` is the app's own, which knows the proxy a school or office asks for. `patience` is how long a download may stand still. `tell` hears { state: 'getting' | 'ready' | 'page' | 'none' | 'failed', version, percent }. */
  constructor({ version, dir, tell, from = process, base = '', fetch = globalThis.fetch, patience = 60000 }) { Object.assign(this, { version, dir, tell, base, fetch, patience, way: wayOf({ platform: from.platform, arch: from.arch, env: from.env, exe: from.execPath }), ready: null, busy: null, restart: false }) }
  /** True when it could be looked up and, if there was something, fetched. */
  check() { return this.busy ??= this.look().then(() => true, e => { this.tell({ state: 'failed', why: e.message }); return false }).finally(() => { this.busy = null }) }
  /** How often a version was already put in place without this app becoming it. */
  tried(v) { try { const [was, n] = readFileSync(join(this.dir, 'tried'), 'utf8').split(' '); return was === v ? Number(n) || 1 : 0 } catch { return 0 } }
  async look() {
    if (this.ready) return this.tell({ state: 'ready', version: this.ready.version })
    const r = await this.fetch((this.base || RELEASES + '/latest/download') + '/latest.json', { signal: AbortSignal.timeout(20000), cache: 'no-store' }); if (!r.ok) throw new Error('The newest version could not be looked up.')
    const now = await r.json(), v = now.version; if (typeof v !== 'string' || !plain.test(v)) throw new Error('The newest version could not be read.')
    if (!newer(v, this.version)) { rmSync(this.dir, { recursive: true, force: true }); return this.tell({ state: 'none' }) }
    // Tried twice and still the old version: something on this computer is in the way, so leave it to the person.
    const want = this.way && now.files?.[this.way.file]
    if (this.tried(v) > 1 || !want || !/^[0-9a-f]{64}$/.test(want.sha256) || !(want.size > 0 && want.size < 1e9)) return this.tell({ state: 'page', version: v })
    mkdirSync(this.dir, { recursive: true }); for (const f of readdirSync(this.dir)) if (f !== v && f !== 'tried') rmSync(join(this.dir, f), { recursive: true, force: true })
    const into = join(this.dir, v), file = join(into, this.way.file); mkdirSync(into, { recursive: true })
    if (!existsSync(file) || await sum(file) !== want.sha256) await this.get(v, want, file)
    if (this.way.how === 'bundle') await this.unpack(into, file)
    this.ready = { version: v, file, into }; this.tell({ state: 'ready', version: v })
  }
  /** Goes on where an earlier download stopped, also after a restart. */
  async get(v, want, file) {
    const part = file + '.part', had = existsSync(part) ? statSync(part).size : 0, from = had < want.size ? had : 0, stop = new AbortController(), wrong = () => { rmSync(part, { force: true }); return new Error('The download is not what it should be.') }
    let late; const alive = () => { clearTimeout(late); late = setTimeout(() => stop.abort(new Error('The download stood still.')), this.patience) }; alive(); this.tell({ state: 'getting', version: v, percent: Math.floor(from / want.size * 100) })
    try {
      const r = await this.fetch((this.base || `${RELEASES}/download/v${v}`) + '/' + this.way.file, { signal: stop.signal, cache: 'no-store', ...(from && { headers: { range: `bytes=${from}-` } }) }); if (r.status === 416) throw wrong(); if (!r.ok) throw new Error('The new version could not be downloaded.')
      const on = from && r.status === 206 && r.headers.get('content-range')?.startsWith(`bytes ${from}-`); if (r.status === 206 && !on) throw wrong(); let n = on ? from : 0, last = Math.floor(n / want.size * 100)
      const count = new Transform({ transform: (c, _, done) => { alive(); n += c.length; const p = Math.floor(n / want.size * 100); if (p > last) { last = p; this.tell({ state: 'getting', version: v, percent: Math.min(99, p) }) } done(n > want.size ? wrong() : null, c) } })
      await pipeline(r.body, count, createWriteStream(part, { flags: on ? 'a' : 'w' })); if (n !== want.size) throw new Error('The download stopped early.'); if (await sum(part) !== want.sha256) throw wrong()
    } finally { clearTimeout(late) }
    renameSync(part, file)
  }
  /** Mac: the new app is taken out of its disk image and checked while the old one is still running. */
  async unpack(into, file) {
    const at = join(into, 'disk'), out = join(into, 'Easelbot.app'); rmSync(out, { recursive: true, force: true }); await run('/usr/bin/hdiutil', ['attach', '-nobrowse', '-readonly', '-mountpoint', at, file])
    try { await run('/usr/bin/ditto', [join(at, 'Easelbot.app'), out]) } finally { await run('/usr/bin/hdiutil', ['detach', '-force', at]).catch(() => {}) } await run('/usr/bin/codesign', ['--verify', '--deep', out])
  }
  /** Called at the very end, when nothing of the old version is running any more except this process. Only a real try is counted. */
  finish() {
    const r = this.ready; if (!r) return; const { how, at } = this.way, note = join(this.dir, 'tried'), count = () => writeFileSync(note, `${r.version} ${this.tried(r.version) + 1}`)
    if (how === 'installer') { const c = spawn(r.file, ['--updated', '/S', ...(this.restart ? ['--force-run'] : [])], { detached: true, stdio: 'ignore', cwd: homedir() }); c.on('error', () => {}); c.unref(); if (c.pid) count(); return }
    if (how === 'file') { try { copyFileSync(r.file, at + '.new'); chmodSync(at + '.new', 0o755); renameSync(at + '.new', at) } catch (e) { rmSync(at + '.new', { force: true }); throw e } if (this.restart) after(clean, at); return count() }
    // The new one is copied next to the old one first, so there is a whole app in its place at every moment but the instant they change places.
    count(); after('n="$1.new"; o="$1.old"; rm -rf "$n" "$o"; if ditto "$2" "$n" && mv "$1" "$o"; then if mv "$n" "$1"; then rm -rf "$o"; else mv "$o" "$1"; fi; else rm -rf "$n"; fi; [ "$3" = 1 ] && open "$1"', at, join(r.into, 'Easelbot.app'), this.restart ? '1' : '0')
  }
}
