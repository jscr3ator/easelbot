import { createHash } from 'node:crypto'
/** A room's name comes from a secret only that computer has, so nobody else can sit in it. */
export const roomOf = secret => createHash('sha256').update('loupe room ' + secret).digest('hex').slice(0, 32)
/** One home or phone line counts as one: with IPv6 every device there can have countless addresses. */
export const place = ip => { ip = String(ip || ''); const v4 = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i); if (v4) return v4[1]; if (!ip.includes(':')) return ip; const [a, b] = ip.split('::'), h = a ? a.split(':') : [], t = b ? b.split(':') : []; return [...h, ...(b === undefined ? [] : Array(Math.max(0, 8 - h.length - t.length)).fill('0')), ...t].slice(0, 4).join(':') }
/** How much one line may carry in ten seconds: far more than any canvas needs, far less than a flood. */
export const allowance = (messages, bytes = Infinity, now = Date.now) => { let since = 0, n = 0, size = 0; return (b = 0) => { const t = now(); if (t - since > 10000) { since = t; n = size = 0 } size += b; return ++n <= messages && size <= bytes } }
export const MOST_GUEST = 4000, MOST_HOST = 15000, BYTES_GUEST = 6e7, BYTES_HOST = 1.5e8
/** Which hall a room is in. Rooms are not stored, so the number of halls can change at any time: every computer simply comes back by itself. */
export const hallOf = (room, halls) => 'hall ' + parseInt(room.slice(0, 8), 16) % Math.max(1, Math.min(64, Math.floor(Number(halls)) || 1))
/** What the website may spend in a day (UTC), so the bill has a ceiling. Cloudflare counts 20 messages as one request, and a new line as one too. */
export const PER_DAY = 4e7, PER_ROOM = 5e5, LINE = 20, OVER = 4029
/** How many may be here at the same moment: people on their phones, people at one computer, and computers waiting. */
export const MAX_PEOPLE = 1000, MAX_EACH = 30, MAX_COMPUTERS = 10000, BUSY = 4030
/** How much of all that one address may take, so a single person can't fill the website or use up everyone's day. An office behind one address still has plenty. */
export const FROM = { people: 100, computers: 200 }, PER_FROM = 4e6
/** Someone who said nothing for this long while news keeps coming is not looking. The page freezes much sooner by itself, this is for pages that do not. */
export const ASLEEP = 65 * 60000, IDLE = 4031
export const untilTomorrow = (now = Date.now()) => 864e5 - now % 864e5
export class Budget {
  /** `store` has get, put, delete and list, all at once. It is written now and then, not each time: a nap may forget a few hundred messages, never more. */
  constructor(store, { day = PER_DAY, room = PER_ROOM, from = PER_FROM, now = Date.now } = {}) { Object.assign(this, { store, most: day, mostRoom: room, mostFrom: from, now, step: Math.max(1, Math.min(200, Math.floor(Math.min(day, room, from) / 50))) }); const d = store.get('spent'); this.day = d?.day; this.all = d?.all || 0; this.rooms = new Map() }
  turn() { const d = Math.floor(this.now() / 864e5); if (d === this.day) return; this.day = d; this.all = 0; this.rooms.clear(); for (const [k] of [...this.store.list({ prefix: 'room ' })]) this.store.delete(k); this.store.put('spent', { day: d, all: 0 }) }
  /** Nothing when it is fine, 'all' when the whole website is done for today, 'room' when this one computer is, 'from' when this one address is. */
  take(room, n = 1, from) {
    this.turn(); const was = this.used(room), all = this.all, far = from ? this.used('~' + from) : 0; if (all >= this.most) return 'all'; if (was >= this.mostRoom) return 'room'; if (far >= this.mostFrom) return 'from'
    this.all += n; this.add(room, was, n, this.mostRoom); if (from) this.add('~' + from, far, n, this.mostFrom); if (Math.floor(this.all / this.step) > Math.floor(all / this.step) || this.all >= this.most) this.store.put('spent', { day: this.day, all: this.all }); return ''
  }
  used(k) { if (!this.rooms.has(k)) this.rooms.set(k, this.store.get('room ' + k) || 0); return this.rooms.get(k) }
  add(k, was, n, most) { this.rooms.set(k, was + n); if (Math.floor((was + n) / this.step) > Math.floor(was / this.step) || was + n >= most) this.store.put('room ' + k, was + n) }
}
