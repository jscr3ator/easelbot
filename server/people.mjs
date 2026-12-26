// The people you invite: who they are, which canvases they see, and what they may do. Whatever is not on the list here is refused.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { saved } from './saved.mjs'
import { renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeTickets } from './tickets.mjs'
const bad = (m, status = 400) => Object.assign(new Error(m), { status }), hash = s => createHash('sha256').update(String(s)).digest('hex')
const matches = (p, h) => typeof p?.hash === 'string' && /^[0-9a-f]{64}$/.test(p.hash) && timingSafeEqual(Buffer.from(p.hash, 'hex'), h)
export const colors = ['#e4572e', '#2e86ab', '#7a5195', '#3a9d5d', '#c98a00', '#d1477a', '#0f8b8d', '#5b6ee1']
// bring: asks for changes with an AI of their own only, on their own computer; the owner's AI and plan stay out of it
const roles = ['watch', 'comment', 'bring', 'ask'], clean = n => String(n || '').replace(/[\0-\x1f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30)
export const secretName = /^\.env(\..+)?$|^\.dev\.vars(\..+)?$|\.(pem|key|p12|pfx|jks|keystore|kdbx)$|^id_(rsa|dsa|ed25519|ecdsa)$|^\.(npmrc|netrc|pypirc|pgpass|htpasswd|git-credentials)$|^(credentials|secrets|service[-_]account)(\.json)?$|^\.(ssh|aws|gnupg|kube)$/i
export const secretFile = p => String(p).split(/[\\/]/).some(x => /^\.git$/i.test(x) || secretName.test(x))

export class People {
  constructor(home) {
    this.file = join(home, 'people.json'); this.tickets = new Map()
    const d = saved(this.file, {}, d => [d.list, d.devices].every(l => l === undefined || Array.isArray(l) && l.every(p => p && typeof p === 'object'))); this.owner = d.owner || ''; this.list = d.list || []; this.devices = d.devices || []
  }
  save(list = this.list) { writeFileSync(this.file + '.tmp', JSON.stringify({ owner: this.owner, list, devices: this.devices }), { mode: 0o600 }); renameSync(this.file + '.tmp', this.file) }
  /** What others may know about someone. Never the key. */
  card(p) { return { id: p.id, name: p.name, color: p.color, role: p.role } }
  all() { return this.list.map(p => ({ ...this.card(p), boards: p.boards, own: !!p.own, joined: !!p.hash })) }
  setOwner(name) { this.owner = clean(name); this.save() }
  invite({ name, role, boards }) {
    name = clean(name); if (!name) throw bad('Type a name first.'); if (this.list.length >= 20) throw bad('That is a lot of people. Remove someone first.'); if (this.list.some(p => p.name.toLowerCase() === name.toLowerCase())) throw bad(`${name} is already invited. Use another name, or make a new link for them.`)
    const p = { id: randomBytes(6).toString('hex'), name, role: roles.includes(role) ? role : 'watch', boards: Array.isArray(boards) ? boards.map(String).slice(0, 200) : null, color: colors.find(c => !this.list.some(p => p.color === c)) || colors[this.list.length % colors.length], at: Date.now() }
    this.list.push(p); this.save(); return p
  }
  /** Your own other devices, reached through the relay. Each has a key of its own that can be taken back. */
  addDevice(name, old) {
    const key = randomBytes(24).toString('hex'), h = old && Buffer.from(hash(String(old).replace(/^Bearer /, '')), 'hex'); name = String(name || '').replace(/[\0-\x1f<>]/g, '').trim().slice(0, 80) || 'Another device'
    const account = name.startsWith('Account '), rest = this.devices.filter(d => !(h && matches(d, h)) && !(account && d.name === name)), first = name; for (let n = 2; rest.some(d => d.name === name); n++) name = first + ' ' + n // two phones of the same kind are two devices
    this.devices = [...rest, { id: randomBytes(6).toString('hex'), name, hash: hash(key), at: Date.now() }].slice(-10); this.save(); return key
  }
  device(auth) { const h = Buffer.from(hash(String(auth || '').replace(/^Bearer /, '')), 'hex'); return this.devices.some(d => matches(d, h)) }
  dropDevice(id) { this.devices = this.devices.filter(d => d.id !== id); this.save() }
  get(id) { const p = this.list.find(p => p.id === id); if (!p) throw bad('That person is not invited any more.', 404); return p }
  change(id, { role, boards, own }) { const current = this.get(id), p = { ...current }; if (typeof own === 'boolean') p.own = own; if (roles.includes(role)) p.role = role; if (boards === null || Array.isArray(boards)) p.boards = boards && boards.map(String).slice(0, 200); this.save(this.list.map(x => x === current ? p : x)); return Object.assign(current, p) }
  remove(id) { this.get(id); this.list = this.list.filter(p => p.id !== id); for (const [t, x] of this.tickets) if (x.id === id) this.tickets.delete(t); this.save() }
  /** A link code that works once, for a day. A new one for the same person replaces the old. */
  ticket(id) { this.get(id); for (const [t, x] of this.tickets) if (x.id === id) this.tickets.delete(t); const t = randomBytes(24).toString('hex'); this.tickets.set(hash(t), { id, until: Date.now() + 864e5 }); return t }
  /** Swaps the code for a key of their own. Only its fingerprint is kept, and an older key of theirs stops working. */
  enter(t) { const h = hash(t), x = this.tickets.get(h); if (!x) return null; this.tickets.delete(h); if (x.until < Date.now()) return null; const p = this.list.find(p => p.id === x.id); if (!p) return null; const key = randomBytes(24).toString('hex'); p.hash = hash(key); this.save(); return key }
  who(auth) { const h = Buffer.from(hash(String(auth || '').replace(/^Bearer /, '')), 'hex'); return this.list.find(p => matches(p, h)) || null }
  /** Only the parts of a request a guest may send along. */
  static trim(what, b, role) { return what === 'prompt' ? { text: b.text, attached: b.attached, ...(b.later === true && { later: true }) } : what === 'items' && role === 'comment' ? { x: b.x, y: b.y, turn: b.turn, talk: b.talk, say: b.say, done: b.done } : b }
}
export const sees = (p, board) => !p || !p.boards || p.boards.includes(board)
const no = 'Only the person whose Easelbot this is can do that.'
/** Nothing when it is fine, otherwise the reason. `b` is the canvas it is about. */
export function refuse(p, m, path, { text, board, at, talk = true } = {}) {
  const [, , top, i, what, sub, more] = path.split('/'); if (top === 'boards' && what === 'own' && m === 'POST') return !board || !sees(p, i) ? 'That canvas is not shared with you.' : p.role === 'ask' || p.role === 'bring' ? '' : 'You need the role that can ask the AI for this.'; if (more !== undefined) return no
  if (m === 'GET' && !i && (top === 'state' || top === 'models')) return ''
  if (top === 'upload' && m === 'POST' && !i) return p.role === 'ask' || p.role === 'bring' ? '' : 'You can watch here. Ask for a new link if you want to join in.'
  if (top !== 'boards' || !i) return no; if (!board || !sees(p, i)) return 'That canvas is not shared with you.'
  if (m === 'GET' && !sub && (what === 'files' || what === 'file')) return secretFile(at) ? 'That file holds keys, so it stays private.' : ''
  if (m === 'GET' && !sub && what === 'find') return ''
  const joins = (m === 'POST' && !sub && ['prompt', 'notes', 'stop', 'items'].includes(what)) || (m === 'PATCH' && what === 'items' && sub); if (!joins) return no
  if (p.role === 'comment' && what === 'items') return (m === 'POST' ? talk : board.items?.some(it => it.id === sub && it.talk)) ? '' : 'You can comment here, not change the canvas.'
  if (p.role === 'bring') return what === 'items' ? '' : what === 'stop' ? 'Only the person whose AI this is can stop it.' : 'Here you can use your own AI only. Open the link in your own Easelbot and pick one of your models.'
  if (p.role !== 'ask') return p.role === 'comment' ? 'You can comment here. Ask for a new role if you want to send requests to the AI.' : 'You can watch here. Ask for a new link if you want to join in.'
  if ((what === 'prompt' || what === 'notes') && board.trust === 'free') return 'The AI may do anything without asking on this canvas, so only its owner can send requests here.'
  if (what === 'prompt' && /^\s*[!/]/.test(text || '')) return 'Commands can only be used by the person whose Easelbot this is. Write it as a normal request.'
  return ''
}
