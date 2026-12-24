// Several people typing in one text at the same time. One change is: at this place, take away so many letters, put these in.
export const apply = (s, o) => s.slice(0, o.at) + o.ins + s.slice(o.at + o.del)
/** The one change that turns `a` into `b`. */
export function diff(a, b) {
  if (a === b) return null; const most = Math.min(a.length, b.length); let i = 0, j = 0; while (i < most && a[i] === b[i]) i++; while (j < most - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++
  return { at: i, del: a.length - i - j, ins: b.slice(i, b.length - j) }
}
/** The same change, for a text in which `by` has already happened. `after`: on the very same spot, it comes behind. */
export function transform(o, by, after) {
  const end = o.at + o.del, stop = by.at + by.del, shift = by.ins.length - by.del
  if (o.at === by.at && end === stop) return { at: o.at + (after ? by.ins.length : 0), del: 0, ins: o.ins }
  if (end <= by.at) return o; if (o.at >= stop) return { ...o, at: o.at + shift }
  if (o.at <= by.at && end >= stop) return { ...o, del: o.del + shift }
  if (by.at <= o.at && stop >= end) return { at: by.at + by.ins.length, del: 0, ins: '' }
  return o.at < by.at ? { ...o, del: by.at - o.at } : { at: by.at + by.ins.length, del: end - stop, ins: o.ins }
}
/** Where a cursor ends up after someone else's change. */
export const caret = (n, o) => n <= o.at ? n : n >= o.at + o.del ? n + o.ins.length - o.del : o.at + o.ins.length

/** The shared copy: puts changes in one order and remembers enough of them for people who are a little behind. */
export class Shared {
  constructor(text = '', ver = 0) { this.text = text; this.ver = ver; this.log = [] }
  take(ver, o, max = 4000) {
    if (!o || ![ver, o.at, o.del].every(n => Number.isInteger(n) && n >= 0) || typeof o.ins !== 'string' || ver > this.ver || this.ver - ver > this.log.length) return null
    o = { at: o.at, del: o.del, ins: o.ins }; for (const x of this.log.slice(this.log.length - (this.ver - ver))) o = transform(o, x, true)
    if (o.at + o.del > this.text.length) return null; o.ins = o.ins.slice(0, Math.max(0, max - this.text.length + o.del)); this.text = apply(this.text, o); this.ver++; this.log.push(o); if (this.log.length > 300) this.log.shift(); return o
  }
}
/** One person's side of it. `send(ver, change)` goes out one at a time; `show(text, change)` updates what they see. */
export class Mine {
  constructor(text, ver, send, show) { Object.assign(this, { base: text, text, ver, send, show, out: false }) }
  type(text) { this.text = text; this.push() }
  push() { if (this.out) return; const o = diff(this.base, this.text); if (!o) return; this.out = true; this.sent = o; this.send(this.ver, o) }
  /** A change in the order everyone gets it, mine included. */
  hear(ver, o, mine) {
    if (ver !== this.ver + 1) return false; this.ver = ver
    if (mine) { this.base = apply(this.base, o); this.out = false; this.sent = null; this.push(); return true }
    // What I typed but others do not have yet: first the change under way, then the rest.
    const sent = this.sent, mid = sent ? apply(this.base, sent) : this.base, rest = diff(mid, this.text); let x = o
    if (sent) { x = transform(o, sent, false); this.sent = transform(sent, o, true) } if (rest) x = transform(x, rest, false)
    this.base = apply(this.base, o); this.text = apply(this.text, x); this.show(this.text, x); return true
  }
}
