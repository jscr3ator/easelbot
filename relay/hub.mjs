// The meeting point. A computer waits in its room, people knock, and bytes are passed on as they are. It can not read them and keeps nothing.
import { ASLEEP, IDLE, MOST_GUEST, MOST_HOST, allowance, roomOf } from './room.mjs'
export { roomOf }
export const LIMIT = 70000
const MOST = 30, SLOW = 6e6
export class Hub {
  constructor() { this.rooms = new Map() }
  /** `me` can send(object), bytes(buffer), close(), and tells `behind`. Returns false when it may not stay. */
  host(me, secret, wanted) {
    if (typeof secret !== 'string' || !/^[0-9a-f]{64}$/.test(secret)) return false; const name = roomOf(secret); if (wanted && wanted !== name) return false; const old = this.rooms.get(name); if (old) this.drop(old)
    const room = { name, me, guests: new Map(), n: 0 }; this.rooms.set(name, room); me.send({ room: name })
    const fine = allowance(MOST_HOST); me.hear = b => {
      if (!fine()) return me.close(); if (!(b instanceof Uint8Array)) { if (b?.ping) return me.send({ pong: 1 }); if (Number.isInteger(b?.close)) room.guests.get(b.close)?.close(); return } if (b.length < 5) return
      const id = new DataView(b.buffer, b.byteOffset).getUint32(0), g = room.guests.get(id); if (!g) return; if (g.behind > SLOW) { g.close(); return } if (Date.now() - g.spoke > ASLEEP) { g.close(IDLE); return } g.bytes(b.subarray(4))
    }
    me.gone = () => { if (this.rooms.get(name) === room) this.rooms.delete(name); for (const g of room.guests.values()) g.close() }; return true
  }
  guest(me, name, first) {
    const room = this.rooms.get(name); if (!room || room.guests.size >= MOST) return false; const id = ++room.n; me.spoke = Date.now(); room.guests.set(id, me); room.me.send({ open: id })
    const fine = allowance(MOST_GUEST), pass = b => { if (b?.ping && fine()) return me.send({ pong: 1 }); if (!(b instanceof Uint8Array) || !fine()) return me.close(); me.spoke = Date.now(); if (room.me.behind > SLOW) return me.close(); const x = new Uint8Array(b.length + 4); new DataView(x.buffer).setUint32(0, id); x.set(b, 4); room.me.bytes(x) }
    me.hear = pass; me.gone = () => { if (room.guests.delete(id)) room.me.send({ gone: id }) }; if (first) pass(first); return true
  }
  drop(room) { this.rooms.delete(room.name); for (const g of room.guests.values()) g.close(); room.me.close() }
}
