// Accounts that hold one locked box: the list of canvases you can open. The password never leaves your browser and the box can only be opened with it.
import { createHash, timingSafeEqual } from 'node:crypto'
const hash = s => createHash('sha256').update(s).digest('hex'), bad = (m, status = 400) => Object.assign(new Error(m), { status }), same = (a, b) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)))
const nameOf = n => { n = String(n || '').trim().toLowerCase(); if (!/^[a-z0-9][a-z0-9._+@-]{2,59}$/.test(n)) throw bad('Use your email, or a name of at least 3 letters or numbers.'); return n }
/** `store` has async get(key) and put(key, value). */
export class Accounts {
  constructor(store, now = Date.now) { this.store = store; this.now = now; this.tries = new Map() }
  /** At most ten wrong passwords in a quarter of an hour from one place, and a hundred from everywhere together. So nobody can guess, and nobody can easily lock you out either. */
  slow(name, from) { for (const [k, most] of [[name + ' ' + from, 10], [name, 100]]) { const t = this.tries.get(k); if (t && t.until < this.now()) this.tries.delete(k); else if (t?.n >= most) throw bad('Too many tries. Wait a quarter of an hour.', 429) } }
  async check(name, pass, from = '') {
    name = nameOf(name); this.slow(name, from); const a = await this.store.get(name); if (a && typeof pass === 'string' && same(a.pass, hash(pass))) { this.tries.delete(name + ' ' + from); return a }
    for (const k of [name + ' ' + from, name]) { const t = this.tries.get(k) || { n: 0, until: this.now() + 9e5 }; t.n++; this.tries.set(k, t) } while (this.tries.size > 5000) this.tries.delete(this.tries.keys().next().value); throw bad('That name and password do not go together.', 401)
  }
  box(b) { if (typeof b !== 'string' || b.length > 60000 || !/^[\w-]+$/.test(b)) throw bad('That could not be saved.'); return b }
  async make({ name, pass, box }) { name = nameOf(name); if (!/^[\w-]{43}$/.test(pass || '')) throw bad('That password could not be used.'); box = this.box(box); if (await this.store.get(name)) throw bad('That name is taken.', 409); await this.store.put(name, { pass: hash(pass), box, rev: 1, at: this.now() }); return { rev: 1 } }
  async open({ name, pass }, from) { const a = await this.check(name, pass, from); return { box: a.box, rev: a.rev } }
  /** Two devices can save at the same time: the later one has to look at the newer box first. */
  async save({ name, pass, box, rev }, from) { const a = await this.check(name, pass, from); box = this.box(box); if (rev !== a.rev) throw bad('Changed on another device.', 409); a.box = box; a.rev++; await this.store.put(nameOf(name), a); return { rev: a.rev } }
}
