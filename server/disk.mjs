// The folders on this computer, for picking the one to work in. Only names of folders, never files or what is in them.
import { existsSync, readFileSync } from 'node:fs'
import { access, readdir, stat } from 'node:fs/promises'
import { homedir, platform } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'

const bad = (m, status = 400) => Object.assign(new Error(m), { status }), soon = (p, ms) => Promise.race([p, new Promise(ok => setTimeout(ok, ms, false).unref())])
/** Desktop, Documents and Downloads have other names in other languages on Linux. */
function known(home) {
  let said = ''; if (platform() === 'linux') try { said = readFileSync(join(process.env.XDG_CONFIG_HOME || join(home, '.config'), 'user-dirs.dirs'), 'utf8') } catch {}
  return ['Desktop', 'Documents', 'Downloads'].map(n => { const m = said.match(new RegExp(`^XDG_${n === 'Downloads' ? 'DOWNLOAD' : n.toUpperCase()}_DIR="(.+)"`, 'm')), path = m ? m[1].replace(/^\$HOME/, home) : join(home, n); return { name: n, path } }).filter(x => resolve(x.path) !== resolve(home) && existsSync(x.path))
}
/** The other drives. A drive that sleeps or a network place that is gone may not hold everything up. */
const drives = async () => platform() !== 'win32' ? [] : (await Promise.all([...'CDEFGHIJKLMNOPQRSTUVWXYZ'].map(async l => { const path = l + ':\\'; return await soon(access(path).then(() => true, () => false), 700) && { name: l + ':', path } }))).filter(Boolean)
/** What is in one folder. `may` throws when a project may not be there. */
export async function look(at, may) {
  const home = homedir(), path = resolve(String(at || '').trim().replace(/^~(?=[\\/]|$)/, home) || home); if (at && !isAbsolute(String(at).trim().replace(/^~(?=[\\/]|$)/, home))) throw bad('Start at the top, such as ' + home)
  if (!await stat(path).then(s => s.isDirectory(), () => false)) throw bad('That folder does not exist.')
  let all; try { all = await readdir(path, { withFileTypes: true }) } catch { throw bad('Easelbot may not look into that folder.', 403) }
  const names = (await Promise.all(all.filter(f => !/^[.$]/.test(f.name) && (f.isDirectory() || f.isSymbolicLink())).slice(0, 2000).map(async f => f.isDirectory() || await stat(join(path, f.name)).then(s => s.isDirectory(), () => false) ? f.name : null))).filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
  let ok = true; try { may(path) } catch { ok = false }
  return { path, name: basename(path) || path, up: dirname(path) === path ? null : dirname(path), ok, places: [{ name: 'Home', path: home }, ...known(home), ...await drives()], folders: names.slice(0, 500).map(name => ({ name, path: join(path, name) })), more: Math.max(0, names.length - 500) }
}
