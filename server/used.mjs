// What Claude Code and Codex did on this computer, inside and outside Easelbot, from the records they keep themselves.
// Only numbers are taken out: when, which model, how many tokens. Nothing that was said is kept, and nothing leaves this computer.
import { createReadStream, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { claudeNamed } from './named.mjs'
const DAY = 864e5, n = v => Number.isFinite(v) ? v : 0, day = t => new Date(t).toISOString().slice(0, 10)
/** The first of the 30 days a month here has, today included. */
export const since = (now = Date.now()) => day(now - 29 * DAY)
export const nice = id => claudeNamed(id)?.name || String(id).replace(/^gpt-([\d.]+)-?(.*)$/, (_, v, w) => `GPT-${v} ${w.replace(/(^|-)([a-z])/g, (_, a, c) => (a && ' ') + c.toUpperCase())}`.trim())

/** Each one gets a line of a record and says what it counts for: { id, at, model, words, asks }. The same `id` counts once, because a conversation that goes on in a new file starts with a copy of the old one. */
const claude = { id: 'claude-code', name: 'Claude Code', dirs: (e, base) => [e.CLAUDE_CONFIG_DIR, join(base, '.claude')].filter(Boolean).map(d => join(d, 'projects')),
  line(l) {
    if (l.includes('"usage":{')) { const d = JSON.parse(l), m = d.message, u = m?.usage; if (d.type === 'assistant' && u && m.id && !/^</.test(m.model)) return { id: m.id.slice(-12), at: d.timestamp, model: m.model, words: n(u.input_tokens) + n(u.output_tokens) + n(u.cache_read_input_tokens) + n(u.cache_creation_input_tokens) }; return }
    if (!l.includes('"type":"user"') || l.includes('"type":"tool_result"')) return
    const d = JSON.parse(l), c = d.message?.content, said = typeof c === 'string' ? c : Array.isArray(c) ? c.find(x => x.type === 'text')?.text || '' : null
    if (d.type === 'user' && said !== null && !d.isMeta && !d.isSidechain && (d.origin ? d.origin.kind === 'human' : !/^<(task-|local-|command-|bash-|system-)/.test(said))) return { id: Date.parse(d.timestamp).toString(36), at: d.timestamp, asks: 1 }
  } }
const codex = { id: 'codex-cli', name: 'Codex', dirs: (e, base) => [e.CODEX_HOME || join(base, '.codex')].flatMap(d => [join(d, 'sessions'), join(d, 'archived_sessions')]),
  line(l, f) {
    const what = l.toString('latin1', 0, 160).match(/"type":"(session_meta|turn_context|task_started|turn_started|token_count)"/)?.[1]; if (!what) return; const d = JSON.parse(l), p = d.payload || {}
    if (what === 'session_meta') f.sub ||= !!p.source?.subagent; else if (what === 'turn_context') f.model = p.model || f.model
    else if (what !== 'token_count') return f.sub ? undefined : { at: d.timestamp, asks: 1 }
    else if (p.info?.total_token_usage) { // it says how many there are so far, so what counts is the difference
      const all = n(p.info.total_token_usage.total_tokens), words = f.all === undefined ? Math.min(all, n(p.info.last_token_usage?.total_tokens) || all) : Math.max(0, all - f.all); f.all = all; if (words) return { at: d.timestamp, model: f.model || 'codex', words }
    }
  } }

export class Used {
  constructor(home, { env = process.env, base = homedir() } = {}) {
    this.file = join(home, 'used.json'); this.places = [claude, codex].flatMap(ai => [...new Set(ai.dirs(env, base))].map(dir => ({ ai, dir }))); this.files = {}
    try { const d = JSON.parse(readFileSync(this.file, 'utf8')); if (d.v === 1) this.files = d.files } catch {}
  }
  /** Counts what is new since last time. The first time can take a while, so it answers after `wait` with what it has and `done: false`. */
  async look(wait = 1200) {
    this.busy ??= this.read().catch(e => console.error('Usage:', e.message)).finally(() => { this.busy = null }); let t
    const done = await Promise.race([this.busy.then(() => true), new Promise(r => { t = setTimeout(r, wait, false) })]); clearTimeout(t); return { done, ais: this.sums() }
  }
  async read() {
    const from = Date.now() - 31 * DAY, list = []
    for (const { ai, dir } of this.places) for (const name of await readdir(dir, { recursive: true }).catch(() => [])) if (name.endsWith('.jsonl')) { const path = join(dir, name), s = await stat(path).catch(() => null); if (s?.isFile() && s.mtimeMs > from) list.push({ ai, path, size: s.size, at: s.mtimeMs }) }
    const here = new Set(list.map(x => x.path)); for (const [k, f] of Object.entries(this.files)) if (!here.has(k) || list.find(x => x.path === k).size < f.size) delete this.files[k] // gone, or written anew
    const seen = new Set(Object.values(this.files).flatMap(f => f.ids)); let changed = false
    for (const x of list.sort((a, b) => a.at - b.at)) { const f = this.files[x.path] ??= { ai: x.ai.id, size: 0, ids: [], days: {} }; if (f.size !== x.size) { changed = true; await this.more(x, f, seen).catch(() => {}) } }
    if (changed) { writeFileSync(this.file + '.tmp', JSON.stringify({ v: 1, files: this.files }), { mode: 0o600 }); renameSync(this.file + '.tmp', this.file) }
  }
  /** Goes on where it stopped last time, a piece at a time, so everything else keeps running. */
  async more({ ai, path }, f, seen) {
    let rest = null
    for await (const piece of createReadStream(path, { start: f.size, highWaterMark: 1 << 19 })) {
      const b = rest ? Buffer.concat([rest, piece]) : piece; let i = 0
      for (let end; (end = b.indexOf(10, i)) >= 0; i = end + 1) { let c; try { c = ai.line(b.subarray(i, end), f) } catch { continue } if (c && !(c.id && seen.has(c.id))) this.add(f, c, seen) } // a broken line counts for nothing
      f.size += i; rest = b.subarray(i)
    }
  }
  add(f, c, seen) {
    const t = Date.parse(c.at); if (!t) return; if (c.id) { seen.add(c.id); f.ids.push(c.id) } const d = f.days[day(t)] ??= { asks: 0, models: {} }
    if (c.asks) d.asks++; else { const m = d.models[c.model] ??= [0, 0]; m[0] += c.words; m[1]++ }
  }
  /** One entry for each AI that did something in the last 30 days. */
  sums() {
    const from = since(), out = new Map()
    for (const [path, f] of Object.entries(this.files)) for (const [k, d] of Object.entries(f.days)) {
      if (k < from) continue; let a = out.get(f.ai); if (!a) out.set(f.ai, a = { id: f.ai, name: [claude, codex].find(x => x.id === f.ai).name, asks: 0, words: 0, talks: new Set(), days: {}, models: {} })
      a.asks += d.asks; if (d.asks) a.talks.add(path); for (const [id, [words, steps]] of Object.entries(d.models)) { a.words += words; a.days[k] = (a.days[k] || 0) + steps; const m = a.models[id] ??= { id, by: f.ai, name: nice(id), words: 0, steps: 0, cost: 0 }; m.words += words; m.steps += steps }
    }
    return [...out.values()].map(({ talks, models, ...a }) => ({ ...a, chats: talks.size, models: Object.values(models) }))
  }
}
