// Files the person drops in, kept until they are used. The server picks every name on disk, so an upload can never land anywhere else.
import { randomBytes } from 'node:crypto'
import { closeSync, createWriteStream, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { basename, join } from 'node:path'
import { pictureType } from './seen.mjs'
const bad = (m, status = 400) => Object.assign(new Error(m), { status })
export class Uploads {
  constructor(home) { this.dir = join(home, 'uploads'); this.shots = join(home, 'shots'); this.known = new Map() }
  add(name, data) {
    if (!data.length) throw bad('That file is empty.'); const u = this.note(name, pictureType(data)); writeFileSync(u.file, data, { mode: 0o600 }); return this.keep(u)
  }
  /** A file of any size, written down as it comes in. Only pictures have a limit, because they are sent whole. */
  async take(name, from, most = Infinity) {
    mkdirSync(this.dir, { recursive: true }); const tmp = join(this.dir, randomBytes(16).toString('hex') + '.part'); let n = 0
    try {
      await pipeline(from.iterator ? from.iterator({ destroyOnReturn: false }) : from, async function* (l) { for await (const c of l) { n += c.length; if (n > most) throw bad('That file is too large. The limit is 25 MB.', 413); yield c } }, createWriteStream(tmp, { mode: 0o600 })); if (!n) throw bad('That file is empty.')
      const head = Buffer.alloc(64), fd = openSync(tmp, 'r'); readSync(fd, head, 0, 64, 0); closeSync(fd); const type = pictureType(head); if (type && n > 25e6) throw bad('That picture is too large. The limit for pictures is 25 MB.', 413); const u = this.note(name, type); renameSync(tmp, u.file); return this.keep(u)
    } catch (e) { rmSync(tmp, { force: true }); throw e.code === 'ENOSPC' ? bad('There is no room left on this computer for that file.', 507) : e }
  }
  note(name, type) {
    const id = randomBytes(16).toString('hex'), ext = (String(name).match(/\.([a-z0-9]{1,8})$/i)?.[1] || (type ? type.slice(6) : 'bin')).toLowerCase()
    mkdirSync(this.dir, { recursive: true }); return { id, name: String(name || 'File').replace(/[\0-\x1f/\\]/g, ' ').trim().slice(0, 80) || 'File', type, file: join(this.dir, `${id}.${ext}`) }
  }
  keep(u) {
    const { id, type } = u; if (type) { u.shot = randomBytes(16).toString('hex'); writeFileSync(join(this.shots, u.shot + '.png'), readFileSync(u.file)) }
    writeFileSync(join(this.dir, id + '.json'), JSON.stringify({ ...u, file: basename(u.file) }), { mode: 0o600 }); this.known.set(id, u); return { id, name: u.name, shot: u.shot || null }
  }
  /** One that was added before Easelbot was started again. */
  read(id) { if (!/^[0-9a-f]{32}$/.test(id || '')) return; try { const u = JSON.parse(readFileSync(join(this.dir, id + '.json'), 'utf8')); if (!new RegExp(`^${id}\\.[a-z0-9]{1,8}$`).test(u.file)) return; u.file = join(this.dir, u.file); this.known.set(id, u); return u } catch {} }
  /** Removes a kept file. Takes the plain name on disk, nothing else fits. */
  drop(file) { if (/^[0-9a-f]{32}\.[a-z0-9]{1,8}$/.test(file || '')) for (const f of [file, file.slice(0, 32) + '.json']) rmSync(join(this.dir, f), { force: true }) }
  find(id) { const u = this.known.get(id) || this.read(id); if (!u || !existsSync(u.file)) throw bad('That file is no longer here. Add it again.', 404); return u }
}
