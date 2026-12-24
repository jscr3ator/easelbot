// Starts and stops other programs the same way on Linux, Mac and Windows.
import { execFile, spawn, spawnSync } from 'node:child_process'
import { accessSync, constants, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, win32 } from 'node:path'

const windows = process.platform === 'win32'
if (windows) process.env.NoDefaultCurrentDirectoryInExePath = '1' // or a git.exe lying in a project would run instead of the real one
/** Inside the downloaded app, the program running this is Electron, which only acts as Node when told to. Nothing else may inherit that. */
export const inApp = !!process.versions.electron; delete process.env.ELECTRON_RUN_AS_NODE
export const nodeEnv = inApp ? { ELECTRON_RUN_AS_NODE: '1' } : {}

const extra = () => { const h = homedir(), a = process.env
  return windows ? [a.APPDATA && join(a.APPDATA, 'npm'), join(h, '.local/bin'), join(h, '.bun/bin'), join(h, '.cargo/bin'), join(h, 'scoop/shims'), a.LOCALAPPDATA && join(a.LOCALAPPDATA, 'Microsoft/WinGet/Links')].filter(Boolean)
    : ['.local/bin', '.claude/local', '.bun/bin', '.npm-global/bin', '.cargo/bin', 'go/bin'].map(x => join(h, x)).concat('/usr/local/bin', '/opt/homebrew/bin') }
/** Where a program is, or null. On Windows npm puts three files next to each other, and only the .cmd one can be started. */
export function where(bin, win = windows) {
  const names = win && !/\.(exe|cmd|bat|com)$/i.test(bin) ? ['.exe', '.cmd', '.bat'].map(x => bin + x) : [bin]
  for (const d of isAbsolute(bin) ? [''] : [...(process.env.PATH || '').split(delimiter), ...extra()]) for (const n of names) { const f = isAbsolute(bin) ? n : join(d || '.', n); try { accessSync(f, constants.X_OK); if (isAbsolute(f)) return f } catch {} }
  return null
}
/** What a .cmd file made by npm really starts, so no words ever pass through the Windows command line. */
export function behind(text, dir) { const m = String(text).match(/"%(?:~dp0|dp0%)\\([^"%]+)"\s+%\*/i); return m ? win32.join(dir, m[1]) : null }
const meta = /([()\][%!^"`<>&|;, *?])/g
/** One word for cmd.exe, twice protected because a .cmd file reads it a second time. */
export const quoted = a => ('"' + String(a).replace(/[\r\n]+/g, ' ').replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1') + '"').replace(meta, '^$1').replace(meta, '^$1')
function shape(bin, args, o) {
  if (bin === 'node' && !where('node')) return [process.execPath, args, { ...o, env: { ...(o.env || process.env), ...nodeEnv } }]
  if (!windows) return [bin, args, o]
  const f = where(bin) || bin, rest = { ...o, windowsHide: true, detached: false }; if (!/\.(cmd|bat)$/i.test(f)) return [f, args, rest]
  let real = null; try { real = behind(readFileSync(f, 'utf8'), dirname(f)) } catch {}
  if (real && /\.exe$/i.test(real)) return [real, args, rest]
  if (real && /\.[cm]?js$/i.test(real)) return shape('node', [real, ...args], o)
  return [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${[f.replace(meta, '^$1'), ...args.map(quoted)].join(' ')}"`], { ...rest, windowsVerbatimArguments: true }]
}
/** Like spawn and execFile, for any program the person may have. */
export const launch = (bin, args = [], o = {}) => spawn(...shape(bin, args, o))
export const ask = (bin, args, o, done) => { const [b, a, x] = shape(bin, args, o); return execFile(b, a, x, done) }
/** A command line the person or the agent wrote, run by the system's own shell. */
export const shell = line => windows ? { command: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', `"${line}"`] } : { command: '/bin/sh', args: ['-c', line] }
export const runLine = (line, o) => { const s = shell(line); return spawn(s.command, s.args, windows ? { ...o, detached: false, windowsHide: true, windowsVerbatimArguments: true } : o) }
/** Ends a program and everything it started. Off Windows it has to have been started with `detached`. */
export function stopTree(c, how = 'SIGTERM') { if (!c?.pid) return; if (windows) { spawnSync('taskkill', ['/pid', String(c.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true }); return } try { process.kill(-c.pid, how) } catch {} }
