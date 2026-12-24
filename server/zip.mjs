// The project as one ZIP file to take along. Rebuildable folders and files with keys in them stay out.
import { crc32, deflateRawSync } from 'node:zlib'
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { secretName as secret } from './people.mjs'
const skip = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.DS_Store', '.cache', 'target', '.next', '.opencode'])
/** Every file worth taking, never through a link. */
export function packing(root, max = 5000) {
  const out = [], left = [], go = (dir, rel) => { for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { if (skip.has(e.name)) continue; const r = rel ? rel + '/' + e.name : e.name; if (e.isDirectory() && secret.test(e.name)) left.push(r); else if (e.isDirectory()) go(join(dir, e.name), r); else if (e.isFile()) { if (secret.test(e.name) && !/\.(example|sample|template)$/i.test(e.name)) left.push(r); else if (out.push(r) > max) throw Object.assign(new Error('This project has too many files for one ZIP. Open its folder instead.'), { status: 413 }) } } }; go(realpathSync(root), ''); return { files: out, left }
}
export function zip(root, name, limit = 2e8) {
  const { files, left } = packing(root), parts = [], index = []; let at = 0, total = 0; const base = realpathSync(root)
  for (const rel of files) {
    const f = join(base, rel), st = lstatSync(f); total += st.size; if (total > limit) throw Object.assign(new Error('This project is too large for one ZIP. Open its folder instead.'), { status: 413 }); const raw = readFileSync(f), small = deflateRawSync(raw), use = small.length < raw.length, data = use ? small : raw, path = Buffer.from(`${name}/${rel}`), d = st.mtime, h = Buffer.alloc(30)
    const meta = Buffer.alloc(26); meta.writeUInt16LE(20, 0); meta.writeUInt16LE(0x800, 2); meta.writeUInt16LE(use ? 8 : 0, 4); meta.writeUInt16LE(d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, 6); meta.writeUInt16LE(Math.max(0, d.getFullYear() - 1980) << 9 | d.getMonth() + 1 << 5 | d.getDate(), 8); meta.writeUInt32LE(crc32(raw), 10); meta.writeUInt32LE(data.length, 14); meta.writeUInt32LE(raw.length, 18); meta.writeUInt16LE(path.length, 22)
    h.writeUInt32LE(0x04034b50); meta.copy(h, 4); parts.push(h, path, data); const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(0x314, 4); meta.copy(c, 6); c.writeUInt32LE((st.mode & 0xffff) * 0x10000, 38); c.writeUInt32LE(at, 42); index.push(c, path); at += 30 + path.length + data.length
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16); return { data: Buffer.concat([...parts, dir, end]), count: files.length, left }
}
