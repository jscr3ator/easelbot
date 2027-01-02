// Lets a canvas run on the Claude Code program someone already has and is signed in to.
// Easelbot starts the unchanged `claude` command and talks to it. It never sees, reads or passes on the login.
import { toolNames } from './tools.mjs'
import { execFile } from 'node:child_process'
import { ask, launch, runLine, stopTree, where } from './start.mjs'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { needsAsking } from './safe.mjs'
import { near } from './files.mjs'

const bad = (m, status = 400) => Object.assign(new Error(m), { status }), id = p => p + randomBytes(10).toString('hex')
/** Nothing from the surroundings that would change who pays or which account is used. */
export const cleanEnv = (env = process.env) => Object.fromEntries(Object.entries(env).filter(([k]) => !/^(CLAUDE|ANTHROPIC|MCP_|AWS_BEARER_TOKEN_BEDROCK)/.test(k)))
export const provider = 'claude-code'
/** Claude's tool names, as the rest of Easelbot knows them. */
export const toolName = n => n.startsWith('mcp__') ? n.replace(/^mcp__/, '').replace('__', '_') : ({ Write: 'write', Edit: 'edit', NotebookEdit: 'edit', Read: 'read', Bash: 'bash', Grep: 'grep', Glob: 'glob', WebFetch: 'webfetch', WebSearch: 'websearch', Task: 'task', Agent: 'task', TodoWrite: 'todowrite', AskUserQuestion: 'question', ExitPlanMode: 'plan_exit' })[n] || n
export const tools = 'Bash,Read,Edit,Write,Glob,Grep,WebFetch,WebSearch,AskUserQuestion,ExitPlanMode,Task,TodoWrite'
const words = c => (Array.isArray(c) ? c : [{ type: 'text', text: String(c ?? '') }]).filter(x => x.type === 'image' || (x.type === 'text' && !/^\s*\[Image: source: [^\]]*\]\s*$/.test(x.text))).map(x => x.type === 'image' ? x : { type: 'text', text: x.text.replace(/\n?\[Image: source: [^\]]*\]/g, '') })
const git = (args, env, cwd) => new Promise((ok, no) => execFile('git', args, { cwd, env: { ...process.env, ...env }, maxBuffer: 3e7 }, (e, out, err) => e ? no(new Error(err || e.message)) : ok(out)))
/** What went wrong, for someone who has never seen a terminal. */
export function trouble(text = '') {
  if (/not logged in|\/login|authenticat|oauth|401/i.test(text)) return 'Claude is not signed in on this computer. Open Setup, then AI accounts, to sign in.'
  if (/limit/i.test(text)) return `You have used up your Claude plan for now. ${text.match(/resets?[^.|\n]{0,60}/i)?.[0]?.replace(/^r/, 'R') || 'It comes back by itself later'}. You can pick another model to keep going.`
  return String(text).split('\n')[0].slice(0, 300) || 'Claude ran into a problem.'
}

export class Claude {
  /** emit(event) uses the same events OpenCode sends. `more(dir, sid)` gives the connections (MCP) for a canvas. */
  constructor({ home, emit, more = () => ({}), readable = [], bin, as = {} }) {
    Object.assign(this, { provider, tag: 'cl', name: 'Claude', folder: 'claude', ...as, emit: (type, data) => emit({ type, data }), more, readable, bin, runs: new Map(), shells: new Map(), outs: new Map() }); this.spot = join(home, this.folder)
    this.file = join(this.spot, 'sessions.json'); this.all = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : {}
  }
  /** Its own folder, made the first time it is needed. */
  get home() { mkdirSync(this.spot, { recursive: true, mode: 0o700 }); return this.spot }
  save() { this.home; const t = this.file + '.tmp'; writeFileSync(t, JSON.stringify(this.all), { mode: 0o600 }); renameSync(t, this.file) }
  /** A failed save in a program's output handler must still end its turn. */
  saveResult(r) {
    try { this.save(); return true } catch (e) { this.over(r, 'failed', 'Could not save the conversation. ' + e.message); return false }
  }
  path() {
    if (this.bin) return this.bin
    return where('claude')
  }
  /** Is it here, is someone signed in, and on which plan. Names and addresses are left out on purpose. */
  state(fresh) { if (!fresh && this.known && Date.now() - this.known.at < 60000) return Promise.resolve(this.known); return this.asking ??= this.look().finally(() => { this.asking = null }) }
  async look() {
    const bin = this.path(); if (!bin) return { installed: false }
    const s = await new Promise(r => ask(bin, ['auth', 'status'], { env: cleanEnv(), timeout: 10000 }, (e, out, err) => { try { r(JSON.parse(out)) } catch { r({ why: `Claude Code is here, but it could not say who is signed in. ${e?.killed ? 'It took too long to answer.' : String(err || e?.message || '').trim().split('\n')[0].slice(0, 200)}`.trim() }) } }))
    const plan = String(s.subscriptionType || ''); this.known = { at: Date.now(), installed: true, signedIn: !!s.loggedIn, why: s.loggedIn ? '' : s.why || 'Not signed in. Type claude auth login in a terminal. A sign-in in the Claude desktop app does not count here.', plan: plan && plan[0].toUpperCase() + plan.slice(1), models: s.loggedIn ? await this.models(bin) : [] }; if (this.known.signedIn) this.known.models = [...this.known.models, ...this.others().filter(o => !this.known.models.some(m => m.id === o.id))]; return this.known
  }
  async models(bin) {
    if (this.list?.length) return this.list
    const found = await new Promise(done => {
      const c = launch(bin, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--permission-prompt-tool', 'stdio', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence'], { cwd: this.home, env: cleanEnv(), stdio: ['pipe', 'pipe', 'ignore'] }); let b = ''
      const end = v => { clearTimeout(t); c.kill(); done(v) }, t = setTimeout(() => end([]), 9000); c.on('error', () => end([])); c.on('exit', () => end([])); c.stdin.on('error', () => {})
      c.stdout.on('data', d => { b += d; for (let i; (i = b.indexOf('\n')) >= 0;) { const l = b.slice(0, i); b = b.slice(i + 1); try { const m = JSON.parse(l); if (m.type === 'control_response') end(m.response.response?.models || []) } catch {} } })
      c.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'models', request: { subtype: 'initialize' } }) + '\n')
    })
    return this.list = found.filter(m => m.value !== 'default' && !m.overflow).map(m => ({ id: m.value, providerID: provider, name: 'Claude ' + m.displayName, capabilities: { tools: true, input: ['text', 'image'], output: ['text'] }, variants: m.supportsEffort ? (m.supportedEffortLevels || ['low', 'medium', 'high']).filter(l => /^[a-z]{2,16}$/.test(l)).map(id => ({ id })) : [], about: m.description }))
  }
  /** Versions that were asked for by name and turned out to work with this plan, although Claude Code does not list them. */
  others() { try { return JSON.parse(readFileSync(join(this.spot, 'more.json'), 'utf8')).filter(m => /^claude-[a-z0-9-]+$/.test(m.id)).map(m => ({ ...m, providerID: provider })) } catch { return [] } }
  /** Asks for one word from exactly this version. Only when that version really answered does it join the list. */
  async other({ family, id: want, name }) {
    const s = await this.state(), have = s.models?.find(m => m.id === want); if (have || !s.signedIn) return have || null; if (this.asking?.id === want) return this.asking.answer
    const answer = (async () => {
      const out = await new Promise(r => { const c = ask(this.path(), ['-p', '--model', want, '--output-format', 'json', '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence'], { cwd: this.home, env: cleanEnv(), timeout: 45000 }, (e, o) => { try { r(JSON.parse(o)) } catch { r(null) } }); c.stdin.on('error', () => {}); c.stdin.end('Say only: ok') })
      if (!out || out.is_error || !Object.keys(out.modelUsage || {}).some(k => k === want || (k.startsWith(want) && /^(-\d{8}|\[\w+\])/.test(k.slice(want.length))))) return null
      const m = { id: want, providerID: provider, name, capabilities: { tools: true, input: ['text', 'image'], output: ['text'] }, variants: s.models.find(m => m.id === family)?.variants || [] }
      const f = join(this.home, 'more.json'); writeFileSync(f + '.tmp', JSON.stringify([...this.others().filter(x => x.id !== want), m]), { mode: 0o600 }); renameSync(f + '.tmp', f); this.known = null; return m
    })(); this.asking = { id: want, answer }; try { return await answer } finally { this.asking = null }
  }
  takes(method, path, body) { return path === '/api/session' ? body?.model?.providerID === this.provider : path.match(/^\/api\/(?:experimental\/)?(?:session|shell)\/([a-z0-9]+)_/)?.[1] === this.tag }

  /** The same requests Easelbot sends to OpenCode, answered by Claude instead. */
  async call(method, path, body = {}) {
    if (path === '/api/session') { const sid = id(this.tag + '_'); this.all[sid] = { uuid: randomUUID(), dir: body.location.directory, model: body.model.id, effort: null, trees: {} }; this.save(); return { data: { id: sid } } }
    const [, kind, sid, rest = ''] = path.match(/\/(session|shell)\/([a-z0-9]+_\w+)\/?([^?]*)/); if (kind === 'shell') return { data: { output: this.outs.get(sid) || '' } }
    const s = this.all[sid]; if (!s) { if (method === 'DELETE') return null; throw bad(`That conversation with ${this.name} is gone.`, 404) }
    if (method === 'DELETE' && !rest) { this.shells.get(sid)?.(); this.close(sid); delete this.all[sid]; this.save(); for (const x of ['.json', '.txt', '.index']) rmSync(join(this.home, sid + x), { force: true }); return null }
    if (rest === 'model') { s.model = body.model.id; s.effort = body.model.variant || null }
    else if (rest === 'agent') s.plan = body.agent === 'plan'
    else if (rest.startsWith('instructions')) s.guide = String(body.value || '')
    else if (rest === '' && method === 'PATCH') s.careful = body.permissions?.some(p => p.resource === '*') || false
    else if (rest === 'prompt') return this.prompt(sid, s, body)
    else if (rest === 'command') return this.prompt(sid, s, { ...body, text: `/${body.name} ${body.text || ''}`.trim() })
    else if (rest === 'compact') return this.prompt(sid, s, { text: '/compact' })
    else if (rest === 'shell') return this.shell(sid, s, body.command)
    else if (rest === 'interrupt') {
      this.shells.get(sid)?.()
      const r = this.runs.get(sid); if (!r?.busy || r.stopped) return null
      r.stopped = true; this.interrupt(r); if (!r.busy) return null
      r.force = setTimeout(() => {
        if (!r.busy || !r.stopped) return
        if (r.child?.pid) stopTree(r.child, 'SIGKILL')
        if (this.runs.get(sid) === r) this.runs.delete(sid)
        r.dead = true; this.over(r, 'interrupted')
      }, 5000); r.force.unref?.()
      return null
    }
    else if (/^permission\/.*\/reply$/.test(rest)) return this.reply(sid, rest.split('/')[1], body.decision)
    else if (/^form\//.test(rest)) return this.reply(sid, rest.split('/')[1], method === 'DELETE' ? null : body.answer)
    else if (rest === 'revert/stage') { const to = s.trees[body.messageID]; if (!to) throw bad('This was made before undo was turned on, so it can not be undone.', 409); const now = await this.keep(sid, s); await this.restore(sid, s, to, now); s.redo ??= now }
    else if (rest === 'revert' && method === 'DELETE') { if (s.redo) { await this.restore(sid, s, s.redo, await this.keep(sid, s)); delete s.redo } }
    else if (rest === 'revert/commit') { if (s.redo) { delete s.redo; s.note = undoNote } }
    else if (rest === 'context/usage') { if (!s.full) throw bad('Not known yet.', 404); return { data: { window: { limit: s.full.limit, measured: s.full.used } } } }
    else if (rest === '' && method === 'GET') return { data: { cost: 0 } }
    else if (rest === 'generate') return { data: { text: await this.once(s, body.prompt) } }
    else throw bad(`That is not possible with ${this.name} yet. Pick an OpenCode model for it.`)
    this.save(); return { data: {} }
  }
  interrupt(r) { this.tell(r, { type: 'control_request', request_id: id('c'), request: { subtype: 'interrupt' } }) }
  busy() { return Object.fromEntries([...this.runs].filter(([, r]) => r.busy).map(([k]) => [k, true]).concat([...this.shells.keys()].map(k => [k, true]))) }

  /* ----- one running program per conversation, closed again when it has been quiet for a while ----- */
  open(sid, s) {
    const bin = this.path(); if (!bin) throw bad('Claude Code is not installed on this computer. Get it from claude.com/claude-code.')
    const conf = join(this.home, sid + '.json'), guide = join(this.home, sid + '.txt'); writeFileSync(conf, JSON.stringify({ mcpServers: this.more(s.dir, sid) }), { mode: 0o600 }); writeFileSync(guide, toolNames(s.guide), { mode: 0o600 })
    const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-prompt-tool', 'stdio', '--permission-mode', s.plan ? 'plan' : 'default', '--setting-sources', '', '--strict-mcp-config', '--mcp-config', conf, '--tools', tools, '--append-system-prompt-file', guide, '--model', s.model, ...(s.effort ? ['--effort', s.effort] : []), ...(s.careful ? ['--settings', '{"permissions":{"ask":["Bash","WebFetch","WebSearch"]}}'] : []), s.started ? '--resume' : '--session-id', s.uuid]
    const key = JSON.stringify([args, s.guide, readFileSync(conf, 'utf8')]), had = this.runs.get(sid); if (had && !had.dead && (had.busy || had.key.replace('--session-id', '--resume') === key.replace('--session-id', '--resume'))) return had; if (had) this.close(sid)
    const child = launch(bin, args, { cwd: s.dir, detached: true, env: cleanEnv(), stdio: ['pipe', 'pipe', 'pipe'] }), r = { sid, s, child, key, busy: false, asks: new Map(), sent: new Set(), names: new Map(), err: '' }; this.runs.set(sid, r); let buf = ''
    child.stdout.setEncoding('utf8').on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0;) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) try { this.hear(r, JSON.parse(l)) } catch (e) { console.error('Claude:', e.message) } } })
    child.stderr.on('data', d => { r.err = (r.err + d).slice(-1500) }); child.stdin.on('error', () => {})
    child.on('error', e => { r.err = e.message }); child.on('close', () => { r.dead = true; if (this.runs.get(sid) === r) this.runs.delete(sid); if (r.busy) this.over(r, r.stopped ? 'interrupted' : 'failed', trouble(r.err || 'Claude closed by itself. Try again.')) })
    return r
  }
  tell(r, o) { if (!r.dead) r.child.stdin.write(JSON.stringify(o) + '\n') }
  close(sid) { const r = this.runs.get(sid); if (!r) return; clearTimeout(r.idle); this.runs.delete(sid); r.dead = true; r.busy = false; r.child.kill() }
  stop() { for (const stop of this.shells.values()) stop(); for (const k of [...this.runs.keys()]) this.close(k) }

  async prompt(sid, s, { text, files = [], skills = [], agents = [] }) {
    const old = this.runs.get(sid), fresh = !old?.busy, mid = randomUUID(); if (fresh) s.trees[mid] = await this.keep(sid, s).catch(() => null)
    const keys = Object.keys(s.trees); for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete s.trees[k]
    const r = this.open(sid, s); clearTimeout(r.idle); r.stopped = false; r.sent.add(mid)
    const pics = files.map(f => f.uri?.match(/^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/)).filter(Boolean).map(m => ({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } })), hint = cliHints(skills, agents)
    const say = [s.note, text, hint].filter(Boolean).join('\n\n'); delete s.note
    if (fresh) { r.busy = true; r.name = {}; this.emit('session.execution.started', { sessionID: sid }) }
    this.deliver(r, mid, say, pics); this.save(); return { data: { id: mid } }
  }
  deliver(r, mid, text, pics) { this.tell(r, { type: 'user', uuid: mid, message: { role: 'user', content: [{ type: 'text', text }, ...pics] }, parent_tool_use_id: null }) }
  over(r, how, message) {
    if (!r.busy) return; clearTimeout(r.force); r.busy = false; r.sent.clear(); for (const k of r.asks.keys()) this.emit('permission.replied', { sessionID: r.sid, id: k }); r.asks.clear()
    this.emit('session.execution.' + how, { sessionID: r.sid, ...(message && { error: { message } }) }); if (!r.dead) { r.idle = setTimeout(() => { if (this.runs.get(r.sid) === r) this.close(r.sid) }, 5 * 60000); r.idle.unref?.() }
  }

  /** Everything the program says, passed on as the events the canvas already understands. */
  hear(r, m) {
    const { sid, s } = r, say = (t, d) => this.emit(t, { sessionID: sid, ...d })
    if (m.type === 'control_request') return this.ask(r, m)
    if (m.type === 'control_cancel_request') { for (const [k, a] of r.asks) if (a.request === m.request_id) { r.asks.delete(k); say('permission.replied', { id: k }) } return }
    if (m.type === 'command_lifecycle') { if (m.state === 'started') { r.sent.delete(m.command_uuid); say('session.inbox.delivered', { inboxID: m.command_uuid }) } return }
    if (m.type === 'system') { if (m.subtype === 'init' && !s.started) { s.started = true; this.save() } if (m.subtype === 'api_retry') say('session.retry.scheduled', {}); return }
    if (m.type === 'stream_event') {
      const e = m.event, b = e.content_block, d = e.delta, helper = m.parent_tool_use_id
      if (e.type === 'message_start') say('easelbot.pause', { helper })
      if (e.type === 'message_stop' || e.type === 'content_block_stop') return say('easelbot.pause', { helper })
      const output = (e.type === 'message_start' ? e.message?.usage : e.usage)?.output_tokens
      if (output !== undefined) say('easelbot.output', { helper, output })
      if (helper) { const part = d?.text ?? d?.thinking ?? d?.partial_json; if (typeof part === 'string') say('easelbot.partial', { helper, size: part.length }); return }
      if (e.type === 'content_block_start') { r.block = b; if (b.type === 'tool_use') { r.names.set(b.id, b.name); say('session.tool.input.started', { id: b.id, name: toolName(b.name) }) } else if (b.type === 'thinking') say('session.reasoning.started', {}); else if (b.type === 'text') say('session.text.started', {}) }
      if (d?.type === 'thinking_delta') say('session.reasoning.delta', { delta: d.thinking }); if (d?.type === 'text_delta') say('session.text.delta', { delta: d.text })
      if (d?.type === 'input_json_delta' && r.block?.id) say('session.tool.input.delta', { id: r.block.id, delta: d.partial_json }); return
    }
    if (m.parent_tool_use_id) return // what a helper does by itself stays inside its own step
    if (m.type === 'assistant') {
      for (const c of m.message.content || []) if (c.type === 'tool_use' && c.name === 'TodoWrite') say('easelbot.plan', { items: (c.input?.todos || []).map(t => ({ text: t.content, state: t.status })) })
      const u = m.message.usage; if (m.message.model) r.ai = m.message.model; if (u) r.used = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0); if (u && s.full?.limit) s.full = { used: r.used, limit: s.full.limit }
      for (const c of m.message.content || []) { if (c.type === 'text') say('session.text.ended', { text: c.text }); if (c.type === 'tool_use') { r.names.set(c.id, c.name); say('session.tool.input.started', { id: c.id, name: toolName(c.name) }); say('session.tool.called', { id: c.id, input: c.input }) } } return
    }
    if (m.type === 'user' && Array.isArray(m.message?.content)) {
      const done = m.message.content.filter(c => c.type === 'tool_result'); for (const c of done) say(c.is_error ? 'session.tool.failed' : 'session.tool.success', { id: c.tool_use_id, content: words(c.content), structured: m.tool_use_result?.structuredContent })
      if (done.length) this.step(r, done.map(c => r.names.get(c.tool_use_id))); return
    }
    if (m.type === 'result') {
      const all = Object.entries(m.modelUsage || {}), main = all.filter(([k]) => r.ai && k.startsWith(r.ai)), w = (main.length ? main : all).map(([, x]) => x.contextWindow || 0); /* a small helper model may have more room than the one that answers */ if (r.used && Math.max(...w, 0)) s.full = { used: r.used, limit: Math.max(...w) }; if (!this.saveResult(r)) return
      if (r.sent.size && !m.is_error && !r.stopped) return // something said in the meantime is up next
      const last = async () => { await r.steps?.catch(() => {}); if (r.stopped) return this.over(r, 'interrupted'); if (m.is_error) return this.over(r, 'failed', trouble(m.result || (m.errors || []).join(' ') || r.err)); if (/^\/goal/.test(s.goal || '')) say('rpc.opencode.goal.changed', { goal: { status: 'complete' } }); this.over(r, 'succeeded') }; last()
    }
  }
  /** After each round of work: which files are different now, whatever changed them. */
  step(r, names) {
    if (!names.some(n => /^(Write|Edit|NotebookEdit|Bash|Task|Agent)$/.test(n))) return
    r.steps = (r.steps || Promise.resolve()).then(async () => { const now = await this.keep(r.sid, r.s), was = r.tree || Object.values(r.s.trees).findLast(Boolean); r.tree = now; const files = was && now && was !== now ? (await this.git(r.sid, r.s, ['diff-tree', '-r', '--name-only', '-z', was, now])).split('\0').filter(Boolean).slice(0, 100) : []; this.emit('session.step.ended', { sessionID: r.sid, files }) }).catch(e => console.error('Claude:', e.message))
  }

  /* ----- may it? ----- */
  ask(r, m) {
    const q = m.request; if (q.subtype !== 'can_use_tool') return this.tell(r, { type: 'control_response', response: { subtype: 'error', request_id: m.request_id, error: 'Not supported' } })
    const answer = response => this.tell(r, { type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response } }), yes = (input = q.input) => answer({ behavior: 'allow', updatedInput: input }), no = message => answer({ behavior: 'deny', message }), aid = id('a'), base = { sessionID: r.sid, id: aid }
    if (q.tool_name === 'AskUserQuestion') {
      const list = q.input.questions || []; r.asks.set(aid, { request: m.request_id, done: a => { if (!a) return no(cliReplies.skipped); const answers = {}; list.forEach((x, i) => { const v = a['q' + i]; if (v !== undefined) answers[x.question] = Array.isArray(v) ? v.join(', ') : String(v) }); yes({ ...q.input, answers }) } })
      return this.emit('form.created', { ...base, form: { id: aid, sessionID: r.sid, title: list.length > 1 ? 'A few questions' : 'A question', fields: list.map((x, i) => ({ key: 'q' + i, title: x.header, description: x.question, type: x.multiSelect ? 'multiselect' : 'string', options: (x.options || []).map(o => ({ label: o.label, value: o.label, description: o.description })) })) } })
    }
    if (q.tool_name === 'ExitPlanMode') { if (q.input?.plan) this.emit('session.text.ended', { sessionID: r.sid, text: q.input.plan }); return no(cliReplies.plan) }
    const v = this.verdict(r.s, q); if (v === true) return yes(); if (typeof v === 'string') return no(v); if ((r.s.always || []).includes(v.key)) return yes()
    r.asks.set(aid, { request: m.request_id, done: d => { if (d === 'always') { (r.s.always ??= []).push(v.key); r.s.always = r.s.always.slice(-100); this.save() } return d === 'once' || d === 'always' ? yes() : no(cliReplies.denied) } })
    this.emit('permission.asked', { ...base, action: v.action, resources: [v.what], message: q.input?.description || '' })
  }
  /** true: go ahead. A sentence: no. Otherwise: ask the person. */
  verdict(s, q) {
    const n = q.tool_name, i = q.input || {}, ask = (action, what) => ({ action, what: String(what || n).slice(0, 2000), key: n + ':' + String(what || '') })
    if (n.startsWith('mcp__')) return true
    if (n === 'Bash') return s.careful || q.blocked_path || needsAsking(i.command, s.dir) ? ask('bash', i.command) : true
    if (/^Web/.test(n)) return s.careful ? ask(n.toLowerCase(), i.url || i.query) : true
    if (/^(Write|Edit|NotebookEdit)$/.test(n)) { const f = i.file_path || i.notebook_path; if (s.plan) return cliReplies.readOnly; return this.within(s.dir, f) && !/(^|\/)\.(git|claude)(\/|$)/i.test(near(s.dir, resolve(s.dir, f))) ? true : ask('edit', f) }
    if (/^(Read|Glob|Grep)$/.test(n)) { const f = i.file_path || i.path || s.dir; return [s.dir, ...this.readable].some(d => this.within(d, f)) ? true : ask('external_directory', f) }
    return /^(Task|Agent|TodoWrite)$/.test(n) ? true : ask(n, JSON.stringify(i))
  }
  /** Follows links, so a shortcut inside the project can not lead out of it. */
  within(dir, file) { try { let f = resolve(dir, String(file)), rest = ''; while (!existsSync(f)) { rest = join(f.split(sep).pop(), rest); f = dirname(f) } const top = realpathSync(dir), real = join(realpathSync(f), rest); return real.replace(/\/$/, '') === top || real.startsWith(top + sep) } catch { return false } }
  reply(sid, aid, value) { const r = this.runs.get(sid), a = r?.asks.get(aid); if (!a) throw bad('That question was already answered.', 404); r.asks.delete(aid); a.done(value); return { data: {} } }

  /* ----- a picture of the files before each message, so it can be undone. Kept apart from the project's own history. ----- */
  async git(sid, s, args) {
    const dir = join(this.home, 'files', s.uuid), env = { GIT_DIR: dir, GIT_WORK_TREE: s.dir, GIT_INDEX_FILE: join(this.home, sid + '.index'), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
    if (!existsSync(join(dir, 'HEAD'))) { mkdirSync(dir, { recursive: true, mode: 0o700 }); await git(['init', '-q', '--bare', dir], { GIT_CONFIG_GLOBAL: '/dev/null' }, this.home); await git(['config', 'core.bare', 'false'], env, s.dir); mkdirSync(join(dir, 'info'), { recursive: true }); writeFileSync(join(dir, 'info', 'exclude'), 'node_modules/\n.venv/\nvenv/\n__pycache__/\n.git/\n') }
    return git(['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-c', 'core.autocrlf=false', '-c', 'core.longpaths=true', ...args], env, s.dir)
  }
  /** One at a time per conversation: they share one list of files. */
  keep(sid, s) {
    if (!existsSync(join(s.dir, '.git'))) return Promise.resolve(null); const line = (this.lines ??= new Map()), job = (line.get(sid) || Promise.resolve()).catch(() => {}).then(async () => { await this.git(sid, s, ['add', '-A', '--ignore-errors', '.']); return (await this.git(sid, s, ['write-tree'])).trim() }); line.set(sid, job); return job
  }
  async restore(sid, s, to, now) {
    const list = (await this.git(sid, s, ['diff-tree', '-r', '--name-status', '--no-renames', '-z', now, to])).split('\0').filter(Boolean), back = []
    for (let i = 0; i < list.length; i += 2) { const f = list[i + 1]; if (list[i] === 'D') { if (this.within(s.dir, dirname(join(s.dir, f)))) rmSync(join(s.dir, f), { force: true }) } else back.push(f) }
    await this.git(sid, s, ['read-tree', to]); for (let i = 0; i < back.length; i += 200) await this.git(sid, s, ['checkout-index', '-f', '--', ...back.slice(i, i + 200)]); const r = this.runs.get(sid); if (r) r.tree = to
  }

  /** Something the person runs themself. Claude hears about it with the next message. */
  async shell(sid, s, command) {
    const out = id(this.tag + '_'), r = { output: '' }; this.emit('session.execution.started', { sessionID: sid })
    const c = runLine(command, { cwd: s.dir, detached: true, env: cleanEnv(), stdio: ['ignore', 'pipe', 'pipe'] })
    let failed, stopped = false
    const stop = () => { stopped = true; stopTree(c, 'SIGKILL') }, t = setTimeout(stop, 120000)
    this.shells.set(sid, stop)
    for (const x of [c.stdout, c.stderr]) x.setEncoding('utf8').on('data', d => { r.output = (r.output + d).slice(-20000) })
    c.on('error', e => { failed = e.code === 'ENOENT' ? 'Could not start the command. Check that the project folder still exists.' : e.message })
    c.on('close', code => {
      clearTimeout(t); this.shells.delete(sid)
      if (stopped) return this.emit('session.execution.interrupted', { sessionID: sid })
      if (failed) return this.emit('session.execution.failed', { sessionID: sid, error: { message: failed } })
      this.outs.set(out, r.output); if (this.outs.size > 50) this.outs.delete(this.outs.keys().next().value); s.note = [s.note, shellNote(command, r.output)].filter(Boolean).join('\n\n'); try { this.save() } catch (e) { return this.emit('session.execution.failed', { sessionID: sid, error: { message: e.message } }) }
      this.emit('session.shell.ended', { sessionID: sid, shell: { id: out, command, exit: code } }); this.emit('session.execution.succeeded', { sessionID: sid }) }); return { data: {} }
  }
  /** One short answer about this conversation, without adding to it. */
  once(s, prompt) { return new Promise((ok, no) => { const c = ask(this.path(), ['-p', '--model', 'haiku', '--tools', '', '--setting-sources', '', '--strict-mcp-config', ...(s.started ? ['--resume', s.uuid, '--fork-session'] : []), '--no-session-persistence'], { cwd: s.dir, env: cleanEnv(), timeout: 50000 }, (e, out) => e ? no(bad(trouble(out || e.message))) : ok(out)); c.stdin.end(prompt) }) }
}

export const cliHints = (skills, agents) => [...skills.map(x => `Use the skill “${x.id}”.`), ...agents.map(x => `Hand this to the helper “${x.name}”.`)].join(' ')
export const undoNote = 'I undid your latest work. Reread files before editing.'
export const shellNote = (command, output) => `I ran: ${command}\nOutput:\n${output.slice(-3000)}`

export const cliReplies = {
  skipped: 'The person skipped this question. Pick something sensible and go on.',
  plan: 'The person reads the plan on the canvas and will say when to start. Stop here.',
  denied: 'The person said no to this. Do not try it another way. Go on without it, or say what you need.',
  readOnly: 'Only planning for now. Change nothing yet.',
}
