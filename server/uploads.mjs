// Files the person drops in, kept until they are used. The server picks every name on disk, so an upload can never land anywhere else.
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pictureType } from './seen.mjs'
const bad = (m, status = 400) => Object.assign(new Error(m), { status })
export class Uploads {
  constructor(home) { this.dir = join(home, 'uploads'); this.shots = join(home, 'shots'); this.known = new Map() }
  add(name, data) {
    if (!data.length) throw bad('That file is empty.')
    const id = randomBytes(16).toString('hex'), type = pictureType(data), ext = (String(name).match(/\.([a-z0-9]{1,8})$/i)?.[1] || (type ? type.slice(6) : 'bin')).toLowerCase()
    mkdirSync(this.dir, { recursive: true }); const u = { id, name: String(name || 'File').replace(/[\0-\x1f/\\]/g, ' ').trim().slice(0, 80) || 'File', type, file: join(this.dir, `${id}.${ext}`) }
    writeFileSync(u.file, data, { mode: 0o600 }); if (type) { u.shot = randomBytes(16).toString('hex'); writeFileSync(join(this.shots, u.shot + '.png'), data) }
    writeFileSync(join(this.dir, id + '.json'), JSON.stringify({ ...u, file: `${id}.${ext}` }), { mode: 0o600 }); this.known.set(id, u); return { id, name: u.name, shot: u.shot || null }
  }
  /** One that was added before Easelbot was started again. */
  read(id) { if (!/^[0-9a-f]{32}$/.test(id || '')) return; try { const u = JSON.parse(readFileSync(join(this.dir, id + '.json'), 'utf8')); if (!new RegExp(`^${id}\\.[a-z0-9]{1,8}$`).test(u.file)) return; u.file = join(this.dir, u.file); this.known.set(id, u); return u } catch {} }
  /** Removes a kept file. Takes the plain name on disk, nothing else fits. */
  drop(file) { if (/^[0-9a-f]{32}\.[a-z0-9]{1,8}$/.test(file || '')) for (const f of [file, file.slice(0, 32) + '.json']) rmSync(join(this.dir, f), { force: true }) }
  find(id) { const u = this.known.get(id) || this.read(id); if (!u || !existsSync(u.file)) throw bad('That file is no longer here. Add it again.', 404); return u }
}
