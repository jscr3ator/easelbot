// Read-only look into a project folder. Links that lead outside are refused.
import { sheets } from './sheet.mjs'
import { closeSync, openSync, readFileSync, readSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { extname, isAbsolute, join, relative, sep } from 'node:path'
const bad = m => Object.assign(new Error(m), { status: 404 }), hidden = new Set(['.git', 'node_modules', '.DS_Store'])
/** Where something is, seen from a folder. Always written with /, also on Windows, because everything that reads it expects that. */
export const near = (dir, path) => relative(dir, path).split(sep).join('/')
export function inside(root, path) {
  if (typeof path !== 'string' || path.includes('\0') || path.length > 1000) throw bad('That file could not be found.')
  try { const base = realpathSync(root), f = realpathSync(isAbsolute(path) ? path : join(base, path)); if (f !== base && !f.startsWith(base + sep)) throw 0; return { f, rel: relative(base, f).split(sep).join('/') } } catch { throw bad('That file could not be found.') }
}
export function list(root, path = '') {
  const { f, rel } = inside(root, path); if (!statSync(f).isDirectory()) throw bad('That is not a folder.')
  return readdirSync(f, { withFileTypes: true }).filter(e => !hidden.has(e.name) && (e.isFile() || e.isDirectory())).slice(0, 500).map(e => ({ name: e.name, path: rel ? `${rel}/${e.name}` : e.name, dir: e.isDirectory() })).sort((a, b) => b.dir - a.dir || a.name.localeCompare(b.name))
}
const images = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.ico': 'image/x-icon' }
export function read(root, path) {
  const { f, rel } = inside(root, path), st = statSync(f); if (!st.isFile()) throw bad('That is not a file.')
  const type = images[extname(f).toLowerCase()], out = { path: rel, size: st.size }
  if (type && st.size < 4e6) { out.image = `data:${type};base64,${readFileSync(f).toString('base64')}`; if (type !== 'image/svg+xml') return out }
  const n = Math.min(st.size, 300000), buf = Buffer.alloc(n), fd = openSync(f, 'r'); try { readSync(fd, buf, 0, n, 0) } finally { closeSync(fd) }
  if (buf.subarray(0, 8000).includes(0)) { if (/\.xls[xm]$/i.test(f) && st.size < 2e7) try { return { ...out, binary: true, sheets: sheets(readFileSync(f)) } } catch {} return { ...out, binary: true, program: !!(st.mode & 0o111) && /^(\x7fELF|MZ|\xcf\xfa\xed\xfe|\xca\xfe\xba\xbe)/.test(buf.subarray(0, 4).toString('latin1')) } }
  return { ...out, text: buf.toString('utf8'), cut: st.size > n }
}
