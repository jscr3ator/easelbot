// A project can come from anyone, and its own Git settings can name programs that Git starts by itself, even just to look.
// These answers go along with every Git call here, so opening or looking at a project never starts any of them.
import { execFile } from 'node:child_process'
const always = [['core.fsmonitor', 'false'], ['log.showSignature', 'false'], ['protocol.ext.allow', 'never']], known = new Map()
/** The answers as environment variables. They win over every settings file, also in the programs Git starts itself. */
export const settings = (more = []) => { const l = [...always, ...more], o = { GIT_CONFIG_COUNT: String(l.length) }; l.forEach(([k, v], i) => { o['GIT_CONFIG_KEY_' + i] = k; o['GIT_CONFIG_VALUE_' + i] = v }); return o }
/** Reads what the project's own settings would start. The person's own settings, Git LFS and git-crypt keep working.
 *  When something is saved, a program the project insists on still counts as needed: then Git refuses, so nothing is ever saved unlocked by accident. */
export function foreign(list, saves = false) {
  const p = list.split('\0'), out = []; for (let i = 0; i + 1 < p.length; i += 2) {
    if (p[i] !== 'local' && p[i] !== 'worktree') continue; const at = p[i + 1].indexOf('\n'), k = at < 0 ? p[i + 1] : p[i + 1].slice(0, at), v = at < 0 ? '' : p[i + 1].slice(at + 1)
    const f = k.match(/^(filter\..*)\.(clean|smudge|process)$/s); if (f && !/^git-lfs (clean|smudge|filter-process)( --skip)?( -- %f)?$|^"?(\/usr(\/local)?\/bin\/)?git-crypt"? (clean|smudge)( --key-name=[\w-]+)?$/.test(v)) out.push([k, ''], ...(saves ? [] : [[f[1] + '.required', 'false']]))
    if (/^merge\..*\.driver$/s.test(k)) out.push([k, 'false'])
  } return out
}
export async function calm(dir, saves = false) {
  let l = known.get(dir); if (!l) { l = new Promise((ok, no) => execFile('git', ['config', '--list', '-z', '--show-scope', '--includes'], { cwd: dir, timeout: 10000, maxBuffer: 5e6 }, (e, out) => e && e.code !== 'ENOENT' ? no(new Error('The Git settings of this project could not be read.')) : ok(e ? '' : out))).finally(() => known.delete(dir)); known.set(dir, l) }
  return settings(foreign(await l, saves))
}
