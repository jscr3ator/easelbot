// Someone else's AI works on a shared canvas. It runs on their computer, in a copy, with their own account. Here only words, pictures and one patch arrive,
// and all of it is treated as something a stranger sent: checked, cut to size, and put into the project only after the owner said yes.
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { packing } from './zip.mjs'
import { secretFile } from './people.mjs'
import { tracked } from './changes.mjs'
import { calm } from './calm.mjs'
const bad = (m, status = 400) => Object.assign(new Error(m), { status }), id = (n = 8) => randomBytes(n).toString('hex')
/** Files that steer an AI or start programs by themselves. They never travel, in either direction. */
export const steers = p => { const l = String(p).split(/[\\/]/); return l.some(x => x.startsWith('.') && !/^\.(gitignore|well-known|nojekyll|env\.(example|sample))$/.test(x)) || /^(opencode\.jsonc?|claude(\.local)?\.md|agents\.md|gemini\.md|mcp\.json)$/i.test(l.at(-1)) }
const travels = p => !!p && p.length < 400 && !/^[\\/]|[\0-\x1f]|\\|^[a-z]:/i.test(p) && !p.split('/').some(x => x === '..' || x === '.' || x === '' || x === 'node_modules') && !secretFile(p) && !steers(p)
export { travels }
/** The project as a list of files, without keys and without what stays home. */
export function bundle(dir, limit = 2e7) {
  const root = realpathSync(dir), out = []; let n = 0; for (const p of packing(root, 3000).files) { if (!travels(p)) continue; const f = join(root, p), s = statSync(f); n += s.size; if (n > limit) throw bad('This project is too large to work on from another computer.', 413); out.push({ path: p, run: !!(s.mode & 0o100), data: readFileSync(f).toString('base64') }) } return { files: out }
}
const numbers = new Set(['at', 'took', 'times', 'w', 'h', 'x', 'y', 'n', 'lines', 'started', 'more', 'count']), links = new Set(['url', 'href', 'src', 'link', 'icon'])
/** A plain copy of what they sent: only words, numbers and lists, never too long, with pictures only from the ones they sent for this request. */
export function clean(v, shots, key = '', deep = 0) {
  if (typeof v === 'string') { if (/^[0-9a-f]{32}$/.test(v)) return shots.has(v) ? v : ''; if (links.has(key) && !/^https?:\/\//.test(v)) return ''; return v.slice(0, 6000) }
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0; if (typeof v === 'boolean' || v === null) return v; if (typeof v !== 'object' || deep > 7) return 
  if (Array.isArray(v)) return v.slice(0, 240).map(x => clean(x, shots, key, deep + 1)).filter(x => x !== undefined)
  const o = {}; for (const [k, x] of Object.entries(v).slice(0, 60)) { if (!/^[a-zA-Z][\w ]{0,40}$/.test(k) || /^(constructor|prototype|html)$/.test(k)) continue; const y = numbers.has(k) ? (Number.isFinite(x) ? x : undefined) : clean(x, shots, k, deep + 1); if (y !== undefined && y !== '') o[k] = y } return o
}
const git = async (dir, args, input) => { const quiet = await calm(dir, true); return new Promise((ok, no) => { const c = execFile('git', tracked(dir) ? args : ['-c', 'core.autocrlf=false', ...args], { cwd: dir, timeout: 30000, maxBuffer: 3e7, env: { ...process.env, LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0', ...quiet } }, (e, out, err) => e ? no(new Error((err || e.message).trim())) : ok(out)); c.stdin.on('error', () => {}); c.stdin.end(input ?? '') }) }
/** Reads what a patch would touch, from Git itself, and refuses anything outside the project's ordinary files. */
export async function inspect(dir, patch) {
  if (/^(new file mode|new mode|old mode|deleted file mode|index [0-9a-f]+\.\.[0-9a-f]+) (120000|160000)$/m.test(patch)) throw bad('These changes contain a link to another place, so they were refused.')
  const out = await git(dir, ['apply', '--numstat', '-z', '-'], patch).catch(() => { throw bad('These changes could not be read.') }), names = []
  const l = out.split('\0'); for (let i = 0; i < l.length; i++) { const m = l[i].match(/^(\d+|-)\t(\d+|-)\t([\s\S]*)$/); if (!m) continue; if (m[3]) names.push([m[3], +m[1] || 0, +m[2] || 0]); else { names.push([l[i + 1], 0, 0], [l[i + 2], +m[1] || 0, +m[2] || 0]); i += 2 } }
  for (const m of patch.matchAll(/^(?:rename|copy) (?:from|to) (.+)$/gm)) if (!names.some(n => n[0] === m[1])) names.push([m[1].replace(/^"|"$/g, ''), 0, 0])
  const wrong = names.find(n => !travels(n[0])); if (wrong) throw bad(`These changes touch “${String(wrong[0]).slice(0, 80)}”, which can only be changed on the computer the project lives on.`); return names.map(([path, plus, minus]) => ({ path, plus, minus }))
}
export class Mates {
  constructor(boards, { capture = b => boards.capture(b) } = {}) { this.boards = boards; this.capture = capture; this.runs = new Map(); this.dir = join(boards.home, 'patches'); setInterval(() => { for (const [i, r] of this.runs) if (Date.now() - r.seen > 45000) this.end(i, r, 'failed', `${r.by.name}’s computer is not answering any more.`) }, 10000).unref() }
  busy(b) { const r = this.runs.get(b.id); return r && `${r.by.name}’s AI is working here right now. Wait until it is done.` }
  async begin(b, who, by, { text, ai, note }) {
    if (b.status === 'working') throw bad('Something is being made here right now. Wait until it is done.', 409); if (b.trust === 'free') throw bad('The AI may do anything without asking on this canvas, so only its owner can send requests here.', 403)
    text = String(text || '').trim().slice(0, 20000); if (!text) throw bad('Write what you want first.'); let say = text; if (note) ({ say } = this.boards.marked(b, { ...note, text }))
    const files = bundle(b.dir), turn = { id: id(), text, at: Date.now(), reply: '', files: [], trail: [], by, own: { ai: String(ai || 'their AI').slice(0, 60), state: 'run' } }, r = { who: who.id, by, turn: turn.id, seen: Date.now(), shots: new Set(), n: 0, bytes: 0, frames: 0 }
    this.runs.set(b.id, r); try { await this.boards.settleUndo(b) } catch (e) { this.runs.delete(b.id); throw e } if (note) { const n = this.boards.mark(b, note, text, by); turn.note = n.id; r.note = n }
    b.turns.push(turn); b.status = 'working'; b.error = null; this.boards.live.set(b.id, { started: Date.now(), line: 'Getting a copy of the project', steps: [] }); this.boards.touch(b)
    return { turn: turn.id, say, before: b.turns.slice(-7, -1).filter(t => !t.gone && !t.undone).map(t => ({ text: t.text.slice(0, 600), reply: (t.reply || '').slice(0, 600) })), ...files }
  }
  run(b, who, turn) { const r = this.runs.get(b.id); if (!r || r.who !== who.id || r.turn !== turn) throw bad('That request is over.', 409); r.seen = Date.now(); return r }
  shot(b, who, turn, data, elements) {
    const r = this.run(b, who, turn); if (++r.n > 200 || (r.bytes += data.length) > 1.5e8 || data.length > 8e6) throw bad('That is too many pictures.', 413); if (!(data.length > 60 && (data.readUInt32BE(0) === 0x89504e47 || data.readUInt16BE(0) === 0xffd8 || data.subarray(0, 4).toString() === 'RIFF'))) throw bad('That is not a picture.')
    const s = this.boards.keepShot(data); r.shots.add(s); return { shot: s }
  }
  report(b, who, turn, m) {
    const r = this.run(b, who, turn), t = b.turns.find(t => t.id === turn), c = clean({ reply: m.reply, trail: m.trail, stages: m.stages, todo: m.todo, plan: m.plan, files: m.files, sites: m.sites }, r.shots); for (const k of ['trail', 'stages', 'todo', 'plan', 'files', 'sites']) if (Array.isArray(c[k])) t[k] = c[k].filter(x => k === 'files' ? typeof x === 'string' : x && typeof x === 'object'); if (typeof c.reply === 'string') t.reply = c.reply
    if (t.trail) t.trail = t.trail.filter(x => x.kind !== 'page' || x.shot)
    for (const x of t.trail || []) { x.id = String(x.id || id()).replace(/[^\w:-]/g, '').slice(0, 40) || id(); x.kind = /^(file|page|run|look|web|tool|helper)$/.test(x.kind) ? x.kind : 'look'; for (const k of ['command', 'title', 'path', 'text', 'out', 'said', 'why', 'url', 'old']) if (x[k] !== undefined && typeof x[k] !== 'string') delete x[k]; if (x.kind === 'file' && !x.path) x.path = 'a file'; if (x.kind === 'page') { x.w ||= 1280; x.h ||= 800; x.url ||= 'https://example.com'; x.title ||= 'A page' } }
    for (const x of t.stages || []) x.text = String(x.text || '').slice(0, 60)
    for (const f of (Array.isArray(m.frames) ? m.frames : []).slice(-6)) { if (!r.shots.has(f?.shot) || !(f.w > 0 && f.w < 5000 && f.h > 0 && f.h < 40000)) continue; const key = turn + String(f.id || '').replace(/\W/g, '').slice(0, 32), had = b.frames.find(x => x.own === key); if (had) { if (had.shot !== f.shot) { (had.past ??= []).push({ shot: had.shot, w: had.w, h: had.h, at: had.at }); if (had.past.length > 40) had.past.shift(); Object.assign(had, { shot: f.shot, w: f.w, h: f.h, at: Date.now() }) } } else if (r.frames++ < 6) { b.frames.push({ id: id(16), own: key, shot: f.shot, past: [], turn, w: f.w, h: f.h, view: f.view === 'phone' ? 'phone' : 'desktop', at: Date.now(), files: [], errors: [] }); if (r.note) { r.note.status = 'done'; r.note.after = f.shot } } }
    const l = clean(m.live || {}, r.shots), was = this.boards.live.get(b.id); if (was) this.boards.live.set(b.id, { started: was.started, line: typeof l.line === 'string' ? l.line.slice(0, 120) : was.line, steps: (Array.isArray(l.steps) ? l.steps : []).filter(x => x && typeof x.line === 'string').slice(-60), at: /^(card|browser|app)$/.test(l.at) ? 'card' : undefined, card: typeof l.card === 'string' ? l.card : undefined, thought: typeof l.thought === 'string' ? l.thought : undefined, said: typeof l.said === 'string' ? l.said : undefined, ...(l.mull && Array.isArray(l.mull.parts) && { mull: { on: String(l.mull.on || ''), now: String(l.mull.now || ''), parts: l.mull.parts.filter(p => typeof p?.text === 'string').map(p => ({ text: p.text, n: +p.n || 0 })), topics: (l.mull.topics || []).filter(x => typeof x === 'string'), colors: (l.mull.colors || []).filter(x => /^#[0-9a-f]{6}$/.test(x)) } }) })
    this.boards.touch(b); return { stop: !!r.stop }
  }
  stop(b) { const r = this.runs.get(b.id); if (!r) return false; r.stop = true; return true }
  /** The work is over: the changes wait for the owner, unless they said this person's changes may go in by themselves. */
  async done(b, who, turn, { patch = '', failed }, trusted) {
    const r = this.run(b, who, turn), t = b.turns.find(t => t.id === turn); if (failed) { this.end(b.id, r, r.stop ? 'stopped' : 'failed', r.stop ? null : String(failed).slice(0, 300)); return {} }
    if (typeof patch !== 'string' || patch.length > 2e7) throw bad('Those changes are too large.', 413); if (!patch.trim()) { t.own.state = 'none'; this.end(b.id, r, 'idle'); return {} }
    let list; try { list = await inspect(b.dir, patch) } catch (e) { t.own.state = 'no'; this.end(b.id, r, 'failed', e.message); throw e } mkdirSync(this.dir, { recursive: true, mode: 0o700 }); writeFileSync(join(this.dir, turn + '.patch'), patch, { mode: 0o600 }); t.files = list.map(x => x.path); t.own.changes = list.slice(0, 60); t.own.state = 'wait'; this.end(b.id, r, r.stop ? 'stopped' : 'idle'); if (trusted) await this.settle(b, turn, true).catch(e => { b.error = e.message; this.boards.touch(b) }); return {}
  }
  end(i, r, status, error = null) { this.runs.delete(i); const b = this.boards.boards.get(i); if (!b) return; const t = b.turns.find(t => t.id === r.turn); if (t?.own.state === 'run') t.own.state = 'none'; if (t) t.took = Date.now() - t.at; b.status = status; b.error = error; b.updated = Date.now(); this.boards.live.delete(i); this.boards.touch(b); if (t?.own.state !== 'wait' && !b.frames.some(f => f.turn === r.turn)) { b.extOld = b.serverOld = b.dirty = true; this.capture(b) } }
  file(turn) { if (!/^[0-9a-f]{16}$/.test(turn)) throw bad('Those changes are gone.', 404); const f = join(this.dir, turn + '.patch'); if (!existsSync(f)) throw bad('Those changes are gone.', 404); return readFileSync(f, 'utf8') }
  diff(b, turn) { if (!b.turns.some(t => t.id === turn && t.own)) throw bad('Those changes are gone.', 404); return { diff: this.file(turn).slice(0, 4e5) } }
  async put(b, turn, back) { const p = this.file(turn), a = ['apply', '--whitespace=nowarn', ...(back ? ['-R'] : [])]; await inspect(b.dir, p); await git(b.dir, [...a, '--check', '-'], p).catch(() => { throw bad(back ? 'The same places were changed again since, so this can not be taken out by itself.' : 'The project has changed in the same places since. Nothing was touched. Ask for it once more, so their AI starts from the newest version.', 409) }); await git(b.dir, [...a, '-'], p); b.extOld = b.serverOld = b.dirty = true }
  async settle(b, turn, yes) {
    const t = b.turns.find(t => t.id === turn && t.own); if (t?.own.state !== 'wait') throw bad('That was already answered.', 404); if (b.status === 'working') throw bad('Wait until it is done first.')
    if (yes) { await this.put(b, turn); t.own.state = 'in'; (b.heard ??= []).push(`${t.by.name} had their own AI change ${t.files.slice(0, 20).join(', ')} for: “${t.text.slice(0, 300)}”`) } else { t.own.state = 'no'; t.files = []; b.frames = b.frames.filter(f => f.turn !== turn || !f.own); rmSync(join(this.dir, turn + '.patch'), { force: true }) }
    b.updated = Date.now(); b.extOld = b.serverOld = b.dirty = true; this.boards.touch(b); this.capture(b); return {}
  }
}
