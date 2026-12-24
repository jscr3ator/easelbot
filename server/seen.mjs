// Finds out which pictures an action opened, and what they are called, so the canvas can show them instead of saying "pictures".
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'

const ext = /\.(png|jpe?g|webp|gif|avif)$/i, line = (s, n) => typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : ''
/** What kind of picture these bytes are, or null. */
export const pictureType = d => { const h = d.subarray(0, 12).toString('latin1'); return h.startsWith('\x89PNG') ? 'image/png' : h.startsWith('\xff\xd8\xff') ? 'image/jpeg' : h.startsWith('GIF8') ? 'image/gif' : /^RIFF....WEBP/s.test(h) ? 'image/webp' : /^....ftypavi/s.test(h) ? 'image/avif' : null }
/** The bytes of a real picture, or null. The name alone is not trusted. */
export function pictureAt(file, max = 12e6) {
  try {
    const st = statSync(file); if (!ext.test(file) || !st.isFile() || st.size > max) return null
    const data = readFileSync(file); return pictureType(data) ? data : null
  } catch { return null }
}
const json = f => { try { return statSync(f).size < 2e6 ? JSON.parse(readFileSync(f, 'utf8')) : null } catch { return null } }

/** The name of the collection a file belongs to: the closest folder that introduces itself. */
function home(file) {
  const top = homedir(), up = []; for (let d = dirname(file); up.length < 8 && d !== top && d !== dirname(d); d = dirname(d)) up.push(d)
  const d = up.find(d => existsSync(join(d, '.git'))) || up.findLast(d => ['README.md', 'AGENTS.md', 'package.json'].some(x => existsSync(join(d, x)))); if (d) return basename(d)
  return /^\/(private\/)?tmp\//.test(file) ? '' : basename(dirname(file))
}
/** What a picture is called. Libraries often keep a meta.json next to their pictures; otherwise the file name has to do. */
export function about(file, dir, shots) {
  const key = createHash('sha1').update(file).digest('hex').slice(0, 10); if (file.startsWith(shots + sep)) return { name: 'Your page', own: true, key }
  const m = json(join(dirname(file), 'meta.json')), base = basename(file), own = file.startsWith(dir + sep)
  const item = Array.isArray(m?.screens) ? m.screens.find(s => typeof s?.file === 'string' && basename(s.file) === base) : null
  const plain = base.replace(ext, '').replace(/[-_.]+/g, ' ').trim(), readable = plain.length > 2 && !/[0-9a-f]{8}|\d{4}|^(postermd|image|img|refs?\d*|out|tmp|untitled)\b/i.test(plain)
  const url = [m?.source_url, m?.url].find(u => /^https?:\/\//.test(u || ''))
  return { key, name: line(m?.title || m?.name, 80) || (readable ? plain[0].toUpperCase() + plain.slice(1, 60) : ''), ...(line(item?.caption || m?.description, 260) && { note: line(item?.caption || m?.description, 260) }), ...(own ? { own: true } : { from: home(file).slice(0, 60) }), ...(url && { url: url.slice(0, 500) }) }
}

const placeOf = (c, dir) => { const cd = c.match(/\bcd\s+("[^"]+"|'[^']+'|[^\s;&|]+)/)?.[1]?.replace(/["']/g, '').replace(/^~(?=\/|$)/, homedir()); return cd ? resolve(dir, cd) : dir }
/** The side by side pictures a command puts together itself. */
export function collages(command, dir) { const c = String(command || '').replace(/\\\n/g, ' '), at = placeOf(c, dir); return new Set([...c.matchAll(/\bmontage\b[^;&|\n]*\s([^\s;&|]+\.(?:png|jpe?g|webp))\b/gi)].map(m => resolve(at, m[1]))) }
/** Every existing picture a command names, plus the picture that belongs to each meta.json it reads. */
export function filesIn(command, dir) {
  let c = String(command || '').slice(0, 20000).replace(/\\\n/g, ' ')
  const at = placeOf(c, dir)
  for (const [, v, list] of c.matchAll(/\bfor\s+(\w+)\s+in\s+([^;\n$*`]+)/g)) { // for id in A B; do … path/$id/meta.json
    const words = list.trim().split(/\s+/).slice(0, 24), use = new RegExp(`[\\w./~-]*\\$(?:\\{${v}\\}|${v}\\b)[\\w./-]*`, 'g')
    c = c.replace(use, m => words.map(w => m.replace(/\$\{?\w+\}?/, () => w)).join(' '))
  }
  // Montage writes its last file, so that one is not something it looked at.
  const made = collages(c, dir)
  const out = new Set(); for (const [p] of c.matchAll(/[\w./~@+-]+\.(?:png|jpe?g|webp|gif|avif)\b|[\w./~-]+\/meta\.json\b/gi)) {
    let f = resolve(at, p.replace(/^~(?=\/)/, homedir())); if (f.endsWith('/meta.json')) { const m = json(f), pic = [m?.media?.poster, m?.media?.file, m?.screens?.[0]?.file].find(x => typeof x === 'string' && ext.test(x)); if (!pic) continue; f = join(dirname(f), basename(pic)) }
    if (!made.has(f) && existsSync(f)) out.add(f); if (out.size === 24) break
  }
  return [...out]
}
