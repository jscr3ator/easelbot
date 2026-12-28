// The line to someone far away. It carries the newest state a few times a second, in one piece, instead of every small step on the way.
/** How long to wait between two of a kind, in milliseconds: how the work is going, where people point, pictures of the browser. */
export const EVERY = { state: 500, mate: 200, cast: 700 }
const free = new Set(['web', 'here', 'term', 'note', 'hi', 'ready'])
/** Which older message this one replaces, and how often its kind may go. Nothing for messages that all count. */
export function kindOf(m) {
  if (m.type === 'live') return ['state', 'live ' + m.id]; if (m.type === 'board') return ['state', 'board ' + m.board.id]; if (m.type === 'web' && m.e?.type === 'cast') return ['cast', 'cast ' + m.id]; if (m.type === 'web' && m.e?.do === 'see') return ['cast', 'see ' + m.e.from]
  if (m.type === 'mate') return ['mate', 'mate ' + m.id + ' ' + ['at', 'view', 'draft', 'ink'].find(k => k in m)]; return null
}
export class Pace {
  constructor(send, { every = EVERY, now = Date.now } = {}) { Object.assign(this, { send, every, now, waiting: new Map(), last: {} }) }
  say(m, text = JSON.stringify(m)) {
    if (this.over) return; const kind = kindOf(m); if (!kind) { if (free.has(m.type)) return this.send(text); return this.flush(() => true, [text]) } // what must stay in order takes everything before it along
    const [lane, key] = kind, t = this.now(), due = Math.max(t, (this.last[lane] || 0) + this.every[lane]); this.waiting.delete(key); this.waiting.set(key, { lane, text, due }); if (due <= t) return this.flush(); this.plan()
  }
  plan() { clearTimeout(this.timer); if (!this.waiting.size || this.over) return; this.timer = setTimeout(() => this.flush(), Math.max(0, Math.min(...[...this.waiting.values()].map(x => x.due)) - this.now())); this.timer.unref?.() }
  /** Sends what is due. Small things that wait go along, big pictures keep their own time. */
  flush(which = x => x.due <= this.now() || x.lane !== 'cast', more = []) { const l = []; for (const [k, x] of this.waiting) if (which(x)) { l.push(x.text); this.last[x.lane] = this.now(); this.waiting.delete(k) } l.push(...more); if (l.length) this.send(l.length > 1 ? `{"type":"many","list":[${l.join(',')}]}` : l[0]); this.plan() }
  stop() { this.over = true; clearTimeout(this.timer); this.waiting.clear() }
}
