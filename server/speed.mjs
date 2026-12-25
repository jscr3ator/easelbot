// Only sizes and times, for the last four seconds of uninterrupted output.
import { sees } from './people.mjs'

const idle = 1100, span = 4000, fastest = 10000
function point(l, at, n) {
  const last = l.at(-1)
  if (last && (n <= last.n || n - last.n > fastest * Math.max(.25, (at - last.at) / 1000))) return
  while (l.length && at - l[0].at > span) l.shift()
  if (l.length > 1 && at - l.at(-2).at < 100) l.pop()
  l.push({ at, n })
}
function rate(l, now) {
  const a = l[0], z = l.at(-1)
  if (!a || now - z.at > idle || z.at - a.at < 250) return
  const n = (z.n - a.n) * 1000 / (z.at - a.at)
  if (n > 0 && n <= fastest) return n
}

export class Speed {
  constructor(send, now = () => performance.now()) { this.send = send; this.now = now; this.runs = new Map() }
  clear(id) { for (const [k, r] of this.runs) if (r.id === id) this.runs.delete(k) }
  hear(b, sid, type, d) {
    const main = sid === b.sessionID && !d.helper, key = d.helper ? sid + ':' + d.helper : sid
    if (type === 'session.execution.started') return main ? this.clear(b.id) : this.runs.delete(key)
    if (b.hidden || b.status !== 'working') return
    let size, output
    switch (type) {
      case 'session.text.delta': case 'session.reasoning.delta': case 'session.tool.input.delta': size = typeof d.delta === 'string' && d.delta.length; break
      case 'easelbot.partial': size = d.size; break
      case 'easelbot.output':
        output = d.output; if (!Number.isInteger(output) || output < 0 || output > 1e9) return
        break
      case 'session.execution.succeeded': case 'session.execution.failed': case 'session.execution.interrupted':
        if (!main) this.runs.delete(key); return
      // OpenCode's session.usage.updated also counts titles and compaction. Its step counts arrive after streaming.
      case 'session.step.ended': if (d.assistantMessageID) this.runs.delete(key); return // local file checks can finish later
      case 'session.step.started': case 'session.step.streamed': case 'session.step.failed': case 'session.retry.scheduled':
      case 'session.text.ended': case 'session.reasoning.ended': case 'session.reasoning.started': case 'session.tool.input.started':
      case 'session.tool.input.ended': case 'session.tool.called': case 'permission.asked': case 'form.created': case 'easelbot.pause': return this.runs.delete(key)
      default: return
    }
    if (output === undefined && (!Number.isInteger(size) || size <= 0 || size > 40000)) return
    if (b.asks?.some(a => a.sessionID === sid)) return
    const now = this.now(); let r = this.runs.get(key)
    if (!r || now - r.at > idle) {
      if (!r && this.runs.size >= 256) return
      this.runs.set(key, r = { id: b.id, main, at: now, chars: [], counts: [] })
    }
    if (size) {
      if (!r.chars.length && r.counts.length) r.counts = [{ at: now, n: r.counts.at(-1).n }]
      r.at = now; point(r.chars, now, (r.chars.at(-1)?.n || 0) + size / 4)
    } else point(r.counts, now, output)
    if (this.send && !this.timer) { this.timer = setInterval(() => { this.send(this.read()); if (!this.runs.size) { clearInterval(this.timer); this.timer = null } }, 500); this.timer.unref() }
  }
  read() {
    const now = this.now(), list = []
    for (const [key, r] of this.runs) {
      if (now - r.at > idle) { this.runs.delete(key); continue }
      if (r.chars.length < 2) continue
      const exact = rate(r.counts, now), n = exact || rate(r.chars, now)
      if (n) list.push({ id: r.id, main: r.main, rate: Math.round(n * 100) / 100, estimated: !exact })
    }
    return list
  }
}

/** Only the open canvas and its visible team. Guests get the total alone. */
export function speedFor(boards, id, person, list) {
  const b = boards.get(id); if (!b || b.hidden || !sees(person, id)) return
  const parts = list.filter(x => { const c = boards.get(x.id); return c && !c.hidden && (c === b || c.helps === id) && sees(person, c.id) })
  return { type: 'speed', id, rate: parts.reduce((n, x) => n + x.rate, 0), estimated: parts.some(x => x.estimated), ...(!person && { parts }) }
}
