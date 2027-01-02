// Lets a canvas run on other AI programs someone already has on this computer: Codex, the many that speak the
// Agent Client Protocol (Gemini, Copilot, Cursor, Qwen, Goose…), and any other command that answers a message.
// Easelbot starts the unchanged program and talks to it. It never sees, reads or passes on a login.
import { toolNames } from './tools.mjs'
import { launch, nodeEnv, where } from './start.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Claude, cleanEnv } from './claude.mjs'

const bad = (m, status = 400) => Object.assign(new Error(m), { status }), text = t => [{ text: String(t ?? '') }], hash = t => createHash('sha1').update(t).digest('hex').slice(0, 12)
const bridge = fileURLToPath(new URL('./bridge.mjs', import.meta.url))
/** Started from inside a Claude session, its settings would leak into every other program. Otherwise the person's own settings stay. */
const environment = () => process.env.CLAUDECODE ? cleanEnv() : Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|MCP_)/.test(k)))
export { where } from './start.mjs'
/** What went wrong, in everyday words. */
export function said(name, t = '') {
  t = String(t).replace(/^Internal error:?\s*/i, '')
  if (/log ?in|sign ?in|authenticat|unauthori[sz]ed|\b401\b|token refresh|api key/i.test(t)) return `${name} is not signed in. Open a terminal, start ${name} once and sign in there. Then try again.`
  if (/limit|quota|\b429\b|too many requests/i.test(t)) return `${name} has used up its limit for now. ${t.split('\n')[0].slice(0, 160)}`.trim(); return t.split('\n').filter(l => l.trim()).at(-1)?.slice(0, 300) || `${name} ran into a problem.`
}
/** The program behind `zsh -lc "…"`. */
export function unwrap(c = '') { const m = String(c).match(/^\S*\b(?:ba|z|da)?sh\s+-l?c\s+(["'])([\s\S]*)\1$/); return m ? m[1] === '"' ? m[2].replace(/\\(["\\$`])/g, '$1') : m[2].replaceAll(`'"'"'`, "'").replaceAll("'\\''", "'") : String(c) }
/** The old and new lines of a change written as a patch. */
export function sides(diff = '') { const old = [], now = []; for (const l of String(diff).split('\n')) { if (/^(@@|---|\+\+\+|diff |index |\\ )/.test(l)) continue; if (l[0] === '-') old.push(l.slice(1)); else if (l[0] === '+') now.push(l.slice(1)) } return { old: old.join('\n'), now: now.join('\n') } }

/** Any program that talks in lines of JSON-RPC. */
class Talker extends Claude {
  path() { return this.bin || (this.found ??= where(this.program)) }
  start(dir) {
    const bin = this.path(); if (!bin) throw bad(`${this.name} is not installed on this computer.`)
    const child = launch(bin, this.args, { cwd: dir, detached: true, env: environment(), stdio: ['pipe', 'pipe', 'pipe'] }), r = { child, n: 0, wait: new Map(), err: '', busy: false, asks: new Map(), sent: new Set(), names: new Map(), calls: new Map(), line: [] }; let buf = ''
    child.stdout.setEncoding('utf8').on('data', d => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0;) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l) } catch { r.stray = ((r.stray || '') + l + '\n').slice(0, 1500); continue } if (m && typeof m === 'object') try { this.got(r, m) } catch (e) { console.error(this.name + ':', e.message) } } if (buf.length > 6e7) buf = '' })
    child.stderr.on('data', d => { r.err = (r.err + d).slice(-1500) }); child.stdin.on('error', () => {}); child.on('error', e => { r.err = e.message })
    child.on('close', () => { r.dead = true; for (const w of r.wait.values()) w(null, new Error(r.err || `${this.name} closed by itself.`)); r.wait.clear(); if (r.sid && this.runs.get(r.sid) === r) this.runs.delete(r.sid); if (r.busy) this.over(r, r.stopped ? 'interrupted' : 'failed', said(this.name, r.err || `${this.name} closed by itself. Try again.`)) }); return r
  }
  rpc(r, method, params, ms = 0) { return new Promise((ok, no) => { if (r.dead) return no(new Error(r.err || 'closed')); const id = ++r.n, t = ms && setTimeout(() => { r.wait.delete(id); no(new Error(`${this.name} did not answer.`)) }, ms); r.wait.set(id, (v, e) => { clearTimeout(t); e ? no(e) : ok(v) }); this.tell(r, { jsonrpc: '2.0', id, method, params }) }) }
  got(r, m) {
    if (m.method && m.id !== undefined) return void Promise.resolve(this.asked(r, m)).then(v => v !== undefined && this.tell(r, { jsonrpc: '2.0', id: m.id, result: v }), e => this.tell(r, { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: e.message } }))
    if (m.id !== undefined) { const w = r.wait.get(m.id); r.wait.delete(m.id); if (w) m.error ? w(null, Object.assign(new Error([m.error.message, m.error.data?.message || m.error.data?.details].filter(Boolean).join(': ')), { code: m.error.code })) : w(m.result) ; return }
    this.news(r, m.method, m.params || {})
  }
  open(sid, s) {
    const conf = this.more(s.dir, sid), key = JSON.stringify([s.guide, conf, s.model, s.effort, s.plan, s.careful]), had = this.runs.get(sid); if (had && !had.dead && (had.busy || had.key === key)) return had; if (had) this.close(sid)
    const r = this.start(s.dir); Object.assign(r, { sid, s, key, conf }); this.runs.set(sid, r); r.ready = this.begin(r, s, conf); r.ready.catch(() => {}); return r
  }
  deliver(r, mid, say, pics) { r.ready.then(() => this.hand(r, mid, say, pics)).catch(e => { if (r.busy) this.over(r, r.stopped ? 'interrupted' : 'failed', said(this.name, e.message)) }) }
  say(r, type, d = {}) { this.emit(type, { sessionID: r.sid, ...d }) }
  // Programs number their steps themselves, so two at work at once can use the same number.
  called(r, id, name, input) { id = r.sid + id; r.names.set(id, name); this.say(r, 'session.tool.input.started', { id, name }); this.say(r, 'session.tool.called', { id, input }) }
  came(r, id, ok, content) { id = r.sid + id; this.say(r, ok ? 'session.tool.success' : 'session.tool.failed', { id, content }); if (ok) this.step(r, ['Bash']) }
  /** Shows a question for the person and waits. Resolves to once, always or reject. */
  wonder(r, v, message = '') {
    if (v === true) return Promise.resolve('once'); if (typeof v === 'string') return Promise.resolve('reject'); if ((r.s.always || []).includes(v.key)) return Promise.resolve('always')
    return new Promise(done => { const aid = 'a' + hash(Math.random() + v.key); r.asks.set(aid, { done: d => { if (d === 'always') { r.s.always = [...(r.s.always || []), v.key].slice(-100); this.save() } done(d === 'once' || d === 'always' ? d : 'reject') } }); this.say(r, 'permission.asked', { id: aid, action: v.action, resources: [v.what], message }) })
  }
  form(r, title, fields) { return new Promise(done => { const aid = 'a' + hash(Math.random() + title); r.asks.set(aid, { done }); this.say(r, 'form.created', { id: aid, form: { id: aid, sessionID: r.sid, title, fields } }) }) }
  over(r, how, message) { for (const a of r.asks.values()) a.done(null); super.over(r, how, message) }
  async done(r, how, message) { await r.steps?.catch(() => {}); if (r.s?.goal && !r.stopped && r.busy) this.say(r, 'rpc.opencode.goal.changed', { goal: { status: how === 'succeeded' ? 'complete' : 'blocked' } }); this.over(r, r.stopped ? 'interrupted' : how, message) }
  /** "Until it's done", for programs without a command for that. */
  prompt(sid, s, p) {
    const goal = p.text?.match(/^\/goal\s+([\s\S]+)/)?.[1]; if (goal === 'clear') { delete s.goal; return { data: {} } } if (!goal) { delete s.goal; return super.prompt(sid, s, p) }
    s.goal = goal; return super.prompt(sid, s, { ...p, text: goalPrompt(goal) })
  }
  once() { return Promise.reject(bad(`${this.name} can not do this one yet. Write it yourself, or pick another model.`)) }
}

/** Codex, on the ChatGPT plan or key it is signed in with. */
/** Codex's own ways to steer this computer, its other browsers and its plugins stay out: Easelbot has its own browser, which you can see. */
const hands = Object.fromEntries(['computer_use', 'browser_use', 'browser_use_external', 'browser_use_full_cdp_access', 'in_app_browser', 'in_app_local_automation', 'plugins', 'remote_plugin', 'apps', 'tool_suggest'].map(k => [k, false]))
export class Codex extends Talker {
  constructor(o) { super({ ...o, as: { provider: 'codex-cli', tag: 'cx', name: 'Codex', folder: 'codex', program: 'codex', args: ['app-server'] } }) }
  async hello(r) { await this.rpc(r, 'initialize', { clientInfo: { name: 'easelbot', title: 'Easelbot', version: '1' } }, 15000); this.tell(r, { method: 'initialized' }) }
  async state(fresh) {
    if (this.known && Date.now() - this.known.at < (fresh ? this.known.signedIn ? 20000 : 0 : 6e5)) return this.known; if (this.looking) return this.looking; if (!this.path()) return { installed: false }
    return this.looking = (async () => { let r; try { r = this.start(this.home); await this.hello(r); const [a, m] = await Promise.all([this.rpc(r, 'account/read', {}, 12000), this.rpc(r, 'model/list', {}, 12000)]), plan = a.account?.planType || ''
      const on = !!a.account || a.requiresOpenaiAuth === false; return this.known = { at: Date.now(), installed: true, signedIn: on, plan: /unknown/.test(plan) ? '' : plan.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), models: on ? m.data.filter(x => !x.hidden).map(x => ({ id: x.id, providerID: this.provider, name: 'Codex ' + x.displayName, about: x.description, capabilities: { tools: true, input: x.inputModalities?.includes('image') === false ? ['text'] : ['text', 'image'], output: ['text'] }, variants: (x.supportedReasoningEfforts || []).map(e => ({ id: e.reasoningEffort })) })) : [] }
    } catch (e) { console.error('Codex:', e.message); return this.known?.signedIn ? this.known : { installed: true, signedIn: false, models: [], why: said(this.name, e.message) } } finally { r?.child.kill(); this.looking = null } })()
  }
  async begin(r, s, conf) {
    await this.hello(r); const own = await this.rpc(r, 'config/read', {}, 15000).catch(() => null), mcp_servers = Object.fromEntries(Object.keys(own?.config?.mcp_servers || {}).filter(k => !conf[k]).map(k => [k, { enabled: false }])) // the same rule as everywhere in Easelbot: only the apps on its own page
    Object.assign(mcp_servers, Object.fromEntries(Object.entries(conf).map(([k, a]) => [k, { ...(a.url ? { url: a.url, ...(a.headers && { http_headers: a.headers }) } : { command: a.command, args: a.args, ...(a.env && { env: a.env }) }), tool_timeout_sec: 600 }])))
    const how = { cwd: s.dir, model: s.model, approvalPolicy: s.careful ? 'untrusted' : 'on-request', sandbox: s.plan ? 'read-only' : 'workspace-write', developerInstructions: toolNames(s.guide), config: { mcp_servers, web_search: 'live', features: hands, sandbox_workspace_write: { network_access: true } } }
    const { thread } = s.thread ? await this.rpc(r, 'thread/resume', { threadId: s.thread, excludeTurns: true, ...how }, 60000) : await this.rpc(r, 'thread/start', how, 60000); s.thread = thread.id; this.save()
  }
  async hand(r, mid, say, pics) {
    if (say.trim() === '/compact') { this.say(r, 'session.inbox.delivered', { inboxID: mid }); return this.rpc(r, 'thread/compact/start', { threadId: r.s.thread }) }
    const input = [{ type: 'text', text: say }, ...pics.map(p => ({ type: 'image', url: `data:${p.source.media_type};base64,${p.source.data}` }))]
    if (!r.turn) await this.begins(r, input)
    else await this.rpc(r, 'turn/steer', { threadId: r.s.thread, expectedTurnId: r.turn, input }).catch(async () => { // it can't take this now, or it finished just before this arrived
      while (!r.turn && r.busy && !r.dead) await new Promise(ok => setTimeout(ok, 15)); if (r.stopped) return; if (r.turn) return void r.line.push(input); if (r.dead) throw new Error(r.err || 'closed')
      clearTimeout(r.idle); r.stopped = false; r.busy = true; this.say(r, 'session.execution.started'); await this.begins(r, input)
    })
    this.say(r, 'session.inbox.delivered', { inboxID: mid })
  }
  /** Starts a turn. Until its number is known it is 'starting', so nothing else starts beside it and a turn that ends at once is not taken for a running one. */
  async begins(r, input) {
    r.turn = 'starting'; try { const { turn } = await this.rpc(r, 'turn/start', { threadId: r.s.thread, ...(r.s.effort && { effort: r.s.effort }), summary: 'auto', input }); if (r.turn === 'starting') r.turn = turn.id; if (r.stopped) this.interrupt(r) } catch (e) { if (r.turn === 'starting') r.turn = null; throw e }
  }
  interrupt(r) { r.line = []; if (r.turn && r.turn !== 'starting') this.rpc(r, 'turn/interrupt', { threadId: r.s.thread, turnId: r.turn }).catch(() => {}) }
  /** What an item is called and holds, the way the rest of Easelbot knows it. */
  parts(i) {
    if (i.type === 'commandExecution') return [[i.id, 'bash', { command: i.commandActions?.length === 1 && i.commandActions[0].command || unwrap(i.command) }]]
    if (i.type === 'fileChange') return i.changes.map((c, n) => { const add = c.kind?.type === 'add', d = add ? {} : sides(c.diff); return [i.id + ':' + n, add ? 'write' : 'edit', add ? { filePath: c.path, content: /^\+/.test(c.diff) && !/^[^+]/m.test(c.diff.trimEnd()) ? sides(c.diff).now : c.diff } : { filePath: c.path, oldString: d.old, newString: d.now }] })
    if (i.type === 'mcpToolCall') return [[i.id, `${i.server}_${i.tool}`, i.arguments || {}]]
    if (i.type === 'webSearch') return i.action?.url ? [[i.id, 'webfetch', { url: i.action.url }]] : [[i.id, 'websearch', { query: i.query || i.action?.query || i.action?.url || 'the web' }]]
    if (i.type === 'imageView') return [[i.id, 'read', { filePath: i.path }]]
    if (i.type === 'collabAgentToolCall' && i.prompt) return [[i.id, 'task', { description: i.prompt.slice(0, 100), prompt: i.prompt }]]; return []
  }
  news(r, method, p) {
    if (!r.sid || (p.threadId && p.threadId !== r.s.thread)) return; const i = p.item
    if (method === 'turn/started') { r.turn = p.turn.id; return }
    if (method === 'item/reasoning/summaryPartAdded') return this.say(r, 'session.reasoning.started')
    if (/^item\/reasoning\/(summaryTextDelta|textDelta)$/.test(method)) return this.say(r, 'session.reasoning.delta', { delta: p.delta })
    if (method === 'item/agentMessage/delta') return this.say(r, 'session.text.delta', { delta: p.delta })
    if (method === 'item/plan/delta' && typeof p.delta === 'string') return this.say(r, 'easelbot.partial', { size: p.delta.length })
    if (method === 'item/fileChange/patchUpdated') { const c = p.changes?.at(-1), size = (p.changes || []).reduce((n, x) => n + (x.diff?.length || 0), 0), was = r.wrote?.id === p.itemId ? r.wrote.size : 0; if (size > was) { r.wrote = { id: p.itemId, size }; this.say(r, 'easelbot.partial', { size: Math.min(size - was, 40000) }) } if (c) this.say(r, 'easelbot.draft', { path: c.path, text: c.kind?.type === 'add' ? c.diff : sides(c.diff).now }); return }
    if (method === 'turn/plan/updated') return this.say(r, 'easelbot.plan', { items: p.plan.map(x => ({ text: x.step, state: x.status === 'inProgress' ? 'in_progress' : x.status })) })
    if (method === 'thread/tokenUsage/updated') { const u = p.tokenUsage; if (u?.total) this.say(r, 'easelbot.output', { output: u.total.outputTokens }); if (u?.modelContextWindow && u.last) r.s.full = { used: u.last.totalTokens, limit: u.modelContextWindow }; return }
    if (method === 'item/completed' && (i.type === 'reasoning' || i.type === 'plan')) return this.say(r, 'easelbot.pause')
    if (method === 'error' && p.willRetry) return this.say(r, 'session.retry.scheduled')
    if (method === 'item/started') { if (i.type === 'agentMessage') return this.say(r, 'session.text.started'); if (i.type === 'reasoning') return this.say(r, 'session.reasoning.started'); if (i.type === 'webSearch' && !i.query) return; for (const x of this.parts(i)) this.called(r, ...x); return }
    if (method === 'item/completed') {
      if (i.type === 'agentMessage') return i.text?.trim() && this.say(r, 'session.text.ended', { text: i.text }); const ok = !/failed|declined/.test(i.status || '')
      const out = i.type === 'commandExecution' ? text((i.aggregatedOutput || '') + (i.exitCode ? `\nExit code: ${i.exitCode}` : '')) : i.type === 'mcpToolCall' ? i.error ? text(i.error.message) : i.result?.content || [] : []
      for (const x of this.parts(i)) { if (!r.names.has(r.sid + x[0])) this.called(r, ...x); this.came(r, x[0], ok, out) } return
    }
    if (method === 'turn/completed' && (!r.turn || r.turn === 'starting' || p.turn.id === r.turn)) { r.turn = null; if (!this.saveResult(r)) return; const t = p.turn; if (r.line.length && t.status === 'completed' && !r.stopped) return void this.begins(r, r.line.splice(0).flat()).catch(e => this.done(r, 'failed', said(this.name, e.message))); return void this.done(r, t.status === 'completed' ? 'succeeded' : t.status === 'interrupted' ? 'interrupted' : 'failed', t.error && said(this.name, t.error.message)) }
  }
  async asked(r, m) {
    const p = m.params || {}, yes = d => ({ decision: d === 'always' ? 'acceptForSession' : d === 'once' ? 'accept' : 'decline' })
    if (r.s.plan && /^item\/(commandExecution|fileChange|permissions)\/requestApproval$/.test(m.method)) return /permissions/.test(m.method) ? { permissions: {}, scope: 'turn' } : { decision: 'decline' }
    if (m.method === 'item/commandExecution/requestApproval') { const what = unwrap(p.command || '') || 'Use the internet'; return yes(await this.wonder(r, { action: 'bash', what, key: 'Bash:' + what }, p.reason || '')) }
    if (m.method === 'item/fileChange/requestApproval') { const what = p.grantRoot || 'files outside this project'; return yes(await this.wonder(r, { action: 'edit', what, key: 'Edit:' + what }, p.reason || '')) }
    if (m.method === 'item/permissions/requestApproval') { const d = await this.wonder(r, { action: 'external_directory', what: p.reason || 'More access to your computer', key: 'More:' + JSON.stringify(p.permissions) }, p.reason || ''); return { permissions: d === 'reject' ? {} : p.permissions || {}, scope: d === 'always' ? 'session' : 'turn' } }
    if (m.method === 'item/tool/requestUserInput') { const a = await this.form(r, p.questions.length > 1 ? 'A few questions' : 'A question', p.questions.map(q => ({ key: q.id, title: q.header, description: q.question, type: 'string', options: (q.options || []).map(o => ({ label: o.label, value: o.label, description: o.description })) }))); return { answers: Object.fromEntries(p.questions.map(q => [q.id, { answers: a?.[q.id] === undefined ? [] : [a[q.id]].flat().map(String) }])) } }
    if (m.method === 'mcpServer/elicitation/request') {
      if (p._meta?.codex_approval_kind !== 'mcp_tool_call') return { action: 'decline', content: null, _meta: null }
      const tool = `${p.serverName}: ${p._meta.tool_name}`, d = r.conf[p.serverName] ? 'once' : await this.wonder(r, { action: 'app', what: tool, key: 'App:' + tool }, p._meta.tool_description || ''); return d === 'reject' ? { action: 'decline', content: null, _meta: null } : { action: 'accept', content: {}, _meta: d === 'always' ? { persist: 'session' } : null }
    }
    throw new Error('Not supported')
  }
}

/** Programs whose maker allows other apps like this one, but no sharing of an account: only its owner may ask them. Google says so for Antigravity (antigravity.google/terms). */
const alone = new Set(['antigravity'])
/** How to get a newer version, for programs whose older ones can not work here yet. */
const newer = { antigravity: 'agy update', cursor: 'curl https://cursor.com/install -fsS | bash, then cursor-agent login' }
/** The first thing a program said for people instead of for Easelbot, short enough to show. */
const firstWords = r => [r?.err, r?.stray].map(t => String(t || '').replace(colours, '').split('\n').map(l => l.trim()).filter(Boolean)[0]).find(Boolean)?.slice(0, 120)
/** Everything that speaks the Agent Client Protocol. The list follows its public registry. */
export const speakers = [
  ['gemini', 'Gemini', 'gemini', ['--acp'], 'geminicli.com', 'google #3b78e7'], ['antigravity', 'Antigravity', 'agy', ['acp'], 'antigravity.google/docs/cli', 'A #3b5bdb'], ['copilot', 'GitHub Copilot', 'copilot', ['--acp'], 'github.com/features/copilot/cli', 'githubcopilot #24292f'], ['cursor', 'Cursor', 'cursor-agent', ['acp'], 'cursor.com/cli', 'C #26241f'],
  ['qwen', 'Qwen Code', 'qwen', ['--acp'], 'github.com/QwenLM/qwen-code', 'Q #5a4fd6'], ['grok', 'Grok', 'grok', ['agent', 'stdio'], 'x.ai/cli', 'x #111111'], ['hermes', 'Hermes', 'hermes', ['acp'], 'github.com/NousResearch/hermes-agent', 'H #8a6a1f'],
  ['goose', 'goose', 'goose', ['acp'], 'goose-docs.ai', 'g #2f2f2f'], ['kimi', 'Kimi', 'kimi', ['acp'], 'kimi.com/code', 'K #1f2430'], ['droid', 'Factory Droid', 'droid', ['exec', '--output-format', 'acp-daemon'], 'factory.ai', 'F #c2571a'],
  ['vibe', 'Mistral Vibe', 'vibe-acp', [], 'mistral.ai/vibe', 'M #d9480f'], ['cline', 'Cline', 'cline', ['--acp'], 'cline.bot', 'C #35506b'], ['auggie', 'Auggie', 'auggie', ['--acp'], 'augmentcode.com', 'A #1b7a4b'], ['kilo', 'Kilo', 'kilo', ['acp'], 'kilo.ai', 'K #6b6414'],
  ['kiro', 'Kiro', 'kiro-cli', ['acp'], 'kiro.dev', 'K #6d3fd1'], ['amp', 'Amp', 'amp-acp', [], 'ampcode.com', 'A #b4231f'], ['devin', 'Devin', 'devin', ['acp'], 'devin.ai', 'D #1c6e8c'], ['junie', 'Junie', 'junie', ['--acp=true'], 'junie.jetbrains.com', 'J #1f8f4e'],
  ['qoder', 'Qoder', 'qodercli', ['--acp'], 'qoder.com', 'Q #14785a'], ['codebuddy', 'CodeBuddy', 'codebuddy', ['--acp'], 'codebuddy.ai', 'C #3451b2'], ['pi', 'pi', 'pi-acp', [], 'pi.dev', 'p #444444'], ['stakpak', 'Stakpak', 'stakpak', ['acp'], 'stakpak.dev', 'S #7a2f5b'], ['vtcode', 'VT Code', 'vtcode', ['acp'], 'github.com/vinhnx/vtcode', 'V #5c4632'],
].map(([id, name, program, args, site, look]) => ({ id, name, program, args, site, logo: look.split(' ')[0], tint: look.split(' ')[1], ...(alone.has(id) && { alone: true }) }))
const jobs = { execute: 'bash', read: 'read', search: 'grep', fetch: 'webfetch', edit: 'edit', delete: 'edit', move: 'edit' }
/** Where Antigravity keeps pictures and notes for itself. Looking there is thinking, not a file of the project. */
const notes = /[\\/]\.gemini[\\/]antigravity-cli[\\/]brain[\\/]/
export class Speaker extends Talker {
  constructor(o, d) { super({ ...o, bin: d.bin, as: { provider: 'acp-' + d.id, tag: 'ac' + d.id.replace(/[^a-z0-9]/g, ''), name: d.name, folder: 'acp-' + d.id, program: d.program, args: d.args, about: d } }); this.memo = join(this.spot, 'known.json'); try { const k = JSON.parse(readFileSync(this.memo, 'utf8')); if (k.signedIn) this.known = k } catch {} } // what went wrong last time may be fixed by now, so that is looked at again
  hello(r) { return this.rpc(r, 'initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }, clientInfo: { name: 'easelbot', title: 'Easelbot', version: '1' } }, 25000) }
  /** The models it offers. Some call this a setting, some have a list of their own. */
  picks(n) { const o = (n?.configOptions || []).find(x => x.category === 'model' && x.type === 'select'), flat = (o?.options || []).flatMap(x => x.options || [x]); return { option: o?.id, now: o?.currentValue || n?.models?.currentModelId, all: o ? flat.map(x => ({ id: x.value, name: x.name })) : (n?.models?.availableModels || []).map(x => ({ id: x.modelId, name: x.name })) } }
  models(all = [], now) { const first = all.find(m => m.id === now), row = (id, name) => ({ id, providerID: this.provider, name, capabilities: { tools: true, input: this.known?.sees === false ? ['text'] : ['text', 'image'], output: ['text'] }, variants: [] }); return [row('default', this.name + (first ? ` (${first.name})` : '')), ...all.filter(m => m.id !== now).slice(0, 60).map(m => row(m.id, `${this.name} ${m.name}`))] }
  async state(fresh) {
    if (!this.path()) return { installed: false }; if (!fresh) return this.known ? { ...this.known, installed: true } : { installed: true, signedIn: null, models: this.models() }
    if (this.known?.signedIn && Date.now() - this.known.at < 6e5) return { ...this.known, installed: true }
    return this.looking ??= (async () => { let r; const keep = k => { this.known = { at: Date.now(), ...k }; writeFileSync(this.memo, JSON.stringify(this.known)); return { ...this.known, installed: true } }
      try { r = this.start(this.home); const i = await this.hello(r), sees = !!i.agentCapabilities?.promptCapabilities?.image; try { const n = await this.rpc(r, 'session/new', { cwd: this.home, mcpServers: [] }, 25000), p = this.picks(n); this.known = { sees }; return keep({ signedIn: true, sees, models: this.models(p.all, p.now) }) } catch (e) { return keep({ signedIn: false, models: [], why: said(this.name, e.code === -32000 ? 'sign in' : e.message) }) } }
      catch (e) { return keep({ signedIn: false, models: [], why: newer[this.about.id] ? `${this.name} did not answer. It probably needs an update. In a terminal, type ${newer[this.about.id]}.` : `A program called ${this.program} is here, but it does not answer the way ${this.name} should. It may be an older version, or something else with the same name.${firstWords(r) ? ` It said: “${firstWords(r)}”` : ''}` }) } finally { r?.child.kill(); this.looking = null } })()
  }
  /** A new conversation tells which models there are, and which one is meant by “default”. So the name is known after the first message, without a visit to the setup. */
  learn(r, p, sees) {
    if (!p.all.length) return; const was = JSON.stringify(this.known?.models); this.known = { ...this.known, sees }; const models = this.models(p.all, p.now); this.known = { at: Date.now(), signedIn: true, sees, models }
    if (JSON.stringify(models) !== was) try { writeFileSync(this.memo, JSON.stringify(this.known)) } catch {} // it is asked again next time
    const name = models.find(m => m.id === r.s.model)?.name; this.emit('easelbot.models', { sessionID: r.sid, name })
  }
  async begin(r, s, conf) {
    const i = await this.hello(r), can = i.agentCapabilities || {}, at = { cwd: s.dir, mcpServers: Object.entries(conf).map(([name, a]) => a.url ? can.mcpCapabilities?.http ? { type: 'http', name, url: a.url, headers: Object.entries(a.headers || {}).map(([k, value]) => ({ name: k, value })) } : { name, command: process.execPath, args: [bridge], env: [...Object.entries(nodeEnv).map(([name, value]) => ({ name, value })), { name: 'BRIDGE_URL', value: a.url }, ...(a.headers ? [{ name: 'BRIDGE_HEADERS', value: JSON.stringify(a.headers) }] : [])] } : { name, command: a.command, args: a.args || [], env: Object.entries(a.env || {}).map(([k, value]) => ({ name: k, value })) }) }; r.sees = !!can.promptCapabilities?.image
    let n; if (s.acp) try { r.mute = true; n = await this.rpc(r, can.sessionCapabilities?.resume ? 'session/resume' : 'session/load', { sessionId: s.acp, ...at }, 60000) } catch (e) { console.error(`${this.name}: ${e.message}`); s.acp = null; s.taught = null } finally { r.mute = false }
    if (!s.acp) { n = await this.rpc(r, 'session/new', at, 60000).catch(e => { throw e.code === -32000 ? new Error('sign in') : e }); s.acp = n.sessionId; s.taught = null; this.learn(r, this.picks(n), !!can.promptCapabilities?.image) } this.save()
    const p = this.picks(n), sessionId = s.acp; if (s.model !== 'default' && s.model !== p.now) await (p.option ? this.rpc(r, 'session/set_config_option', { sessionId, configId: p.option, value: s.model }, 20000) : this.rpc(r, 'session/set_model', { sessionId, modelId: s.model }, 20000))
    const mode = (n?.configOptions || []).find(o => o.category === 'mode'), plan = (mode?.options || n?.modes?.availableModes || []).map(x => x.value || x.id).find(x => /^(plan|architect)$/i.test(x)); if (s.plan && plan) await (mode ? this.rpc(r, 'session/set_config_option', { sessionId, configId: mode.id, value: plan }) : this.rpc(r, 'session/set_mode', { sessionId, modeId: plan })).catch(() => {})
  }
  async hand(r, mid, say, pics) {
    if (r.turn) return void r.line.push([mid, say, pics]); r.turn = mid; const s = r.s, h = hash(s.guide || ''); this.say(r, 'session.inbox.delivered', { inboxID: mid })
    const full = acpPrompt(s.taught !== h && s.guide, s.plan, say); r.text = ''
    let out, err; try { out = await this.rpc(r, 'session/prompt', { sessionId: s.acp, prompt: [{ type: 'text', text: full }, ...(r.sees ? pics.map(p => ({ type: 'image', mimeType: p.source.media_type, data: p.source.data })) : [])] }); s.taught = h } catch (e) { err = e }
    const words = r.text; this.flush(r); r.turn = null; this.save(); if (r.dead) return; if (!err && r.line.length && !r.stopped) return this.hand(r, ...r.line.shift()); r.line = []
    if (err && !r.stopped) return this.done(r, 'failed', said(this.name, /admitted|internal error$/i.test(err.message) && words ? words : err.message)); return this.done(r, out?.stopReason === 'cancelled' ? 'interrupted' : out?.stopReason === 'refusal' ? 'failed' : 'succeeded', out?.stopReason === 'refusal' ? `${this.name} did not want to do this.` : undefined)
  }
  interrupt(r) { r.line = []; for (const a of r.asks.values()) a.done(null); if (r.s.acp) this.tell(r, { jsonrpc: '2.0', method: 'session/cancel', params: { sessionId: r.s.acp } }) }
  flush(r) { if (r.text?.trim()) this.say(r, 'session.text.ended', { text: r.text }); r.text = '' }
  /** One name and one input for a call, from whatever this program tells about it. */
  read(r, c) {
    const i = c.rawInput && typeof c.rawInput === 'object' ? c.rawInput : {}, title = String(c.title || c.name || ''), diff = (c.content || []).find(x => x.type === 'diff'), at = diff?.path || i.filePath || i.file_path || i.path || c.locations?.[0]?.path, own = Object.keys(r.conf || {}).map(k => ({ k, m: [title, c.name || ''].map(t => t.match(new RegExp(`(?:mcp__)?${k.replace(/[^\w-]/g, '')}(?:__|[_:./ ]+)([a-z]\\w+)`, 'i'))).find(Boolean) })).find(x => x.m)
    if (own) return [`${own.k}_${own.m[1]}`, i.arguments || i.args || i]; const tail = title.match(/^(\w+) \((\S+) MCP Server\)/); if (tail) return [`${tail[2]}_${tail[1]}`, i]
    if (diff) return diff.oldText ? ['edit', { filePath: at, oldString: diff.oldText, newString: diff.newText }] : ['write', { filePath: at, content: diff.newText }]
    const job = jobs[c.kind]; if (job === 'bash') return ['bash', { command: unwrap([i.command || i.cmd || title.replace(/^`|`$/g, '')].flat().join(' ')), description: i.description }]; if (job === 'read') return notes.test(at || '') ? ['todo', {}] : ['read', { filePath: at }]; if (job === 'grep') return ['grep', { pattern: i.pattern || i.query || title }]; if (job === 'webfetch') return [i.query ? 'websearch' : 'webfetch', { url: i.url, query: i.query || i.url || title }]
    if (job === 'edit') return ['edit', { filePath: at, ...(i.newString !== undefined || i.new_string !== undefined ? { oldString: i.oldString ?? i.old_string, newString: i.newString ?? i.new_string } : { newString: i.content || '' }) }]; return [/^think|switch_mode$/.test(c.kind) ? 'todo' : title.replace(/\W+/g, '_') || 'a_tool', i]
  }
  news(r, method, p) {
    if (method !== 'session/update' || !r.sid || r.mute) return; const u = p.update || {}, k = u.sessionUpdate
    if (k === 'agent_message_chunk') { if (u.content?.type !== 'text') return; if (r.part && u.messageId && u.messageId !== r.part) this.flush(r); r.part = u.messageId; if (!r.text) this.say(r, 'session.text.started'); r.text += u.content.text; return this.say(r, 'session.text.delta', { delta: u.content.text }) }
    if (k === 'agent_thought_chunk') { if (r.last !== k) this.say(r, 'session.reasoning.started'); r.last = k; return this.say(r, 'session.reasoning.delta', { delta: u.content?.text || '' }) } r.last = k
    if (k === 'plan') return this.say(r, 'easelbot.plan', { items: (u.entries || []).map(x => ({ text: x.content, state: x.status })) })
    if (k === 'usage_update') { r.s.full = { used: u.used, limit: u.size }; return } if (k !== 'tool_call' && k !== 'tool_call_update') return
    const had = r.calls.get(u.toolCallId), c = { ...had, ...Object.fromEntries(Object.entries(u).filter(([, v]) => v !== null && v !== undefined)) }; if (had?.over) return; if (!had) this.flush(r); if (had?.rawInput && !Object.keys(u.rawInput || {}).length) c.rawInput = had.rawInput; r.calls.set(u.toolCallId, c)
    const end = /^(completed|failed)$/.test(c.status || ''), ready = end || Object.keys(c.rawInput || {}).some(k => k !== 'cwd') || (c.content || []).some(x => x.type === 'diff') || (c.status === 'in_progress' && c.kind !== 'edit')
    if (ready && !c.told) { c.told = true; this.called(r, u.toolCallId, ...this.read(r, c)) } else if (!had) this.say(r, 'session.tool.input.started', { id: r.sid + u.toolCallId, name: jobs[c.kind] || 'a tool' })
    if (end) { c.over = true; const out = (c.content || []).flatMap(x => x.type === 'content' ? [x.content] : []), raw = c.rawOutput?.output ?? c.rawOutput?.error ?? (typeof c.rawOutput === 'string' ? c.rawOutput : ''); this.came(r, u.toolCallId, c.status === 'completed', out.length ? out.map(x => ({ ...x, text: x.text || '' })) : text(raw)) }
  }
  async asked(r, m) {
    if (m.method !== 'session/request_permission') throw new Error('Not supported'); const p = m.params, c = { ...r.calls.get(p.toolCall?.toolCallId), ...p.toolCall }, pick = (...k) => { for (const x of k) { const o = p.options.find(o => o.kind === x); if (o) return { outcome: { outcome: 'selected', optionId: o.optionId } } } return { outcome: { outcome: 'cancelled' } } }
    if (c.kind === 'switch_mode') { const t = (c.content || []).map(x => x.content?.text || '').join('\n'); if (t) this.say(r, 'session.text.ended', { text: t }); return pick('reject_once', 'reject_always') }
    const [name, i] = this.read(r, c), own = Object.keys(r.conf || {}).some(k => name.startsWith(k + '_')), as = { bash: 'Bash', write: 'Write', edit: 'Edit', read: 'Read', grep: 'Grep', webfetch: 'WebFetch', websearch: 'WebSearch', todo: 'TodoWrite' }[name], v = own ? true : c.kind === 'delete' ? { action: 'edit', what: 'Delete ' + (i.filePath || c.title), key: 'Delete:' + i.filePath } : this.verdict(r.s, { tool_name: as || name, input: { ...i, file_path: i.filePath } })
    const d = await this.wonder(r, v, String(p.toolCall?.title || '').slice(0, 200)); if (r.stopped) return { outcome: { outcome: 'cancelled' } }; return d === 'once' ? pick('allow_once', 'allow_always') : d === 'always' ? pick('allow_always', 'allow_once') : pick('reject_once', 'reject_always')
  }
}

const colours = /\x1b(?:\[[\d;?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[()][\w]|[=>])/g
/** Any other command that takes a message and prints an answer. It works with the person's own rights, so Easelbot says so when it is added. */
export class Simple extends Talker {
  constructor(o, d) { super({ ...o, as: { provider: 'own-' + d.id, tag: 'ow' + d.id.replace(/[^a-z0-9]/g, ''), name: d.name, folder: 'own-' + d.id, program: d.command[0], line: d.command } }) }
  path() { return isAbsolute(this.program) ? this.program : where(this.program) }
  async state() { return { installed: !!this.path(), signedIn: true, models: this.path() ? [{ id: 'default', providerID: this.provider, name: this.name, capabilities: { tools: true, input: ['text'], output: ['text'] }, variants: [] }] : [] } }
  open(sid, s) { const had = this.runs.get(sid); if (had) return had; const r = { sid, s, busy: false, asks: new Map(), sent: new Set(), names: new Map(), line: [] }; this.runs.set(sid, r); return r }
  close(sid) { const r = this.runs.get(sid); if (!r) return; clearTimeout(r.idle); this.runs.delete(sid); r.busy = false; r.child?.kill() }
  interrupt(r) { r.line = []; if (r.child) r.child.kill(); else this.over(r, 'interrupted') }
  async deliver(r, mid, say) {
    if (r.child) return void r.line.push([mid, say]); if (r.s.plan) return this.done(r, 'failed', `${this.name} can not be held to planning only. Turn off “Plan first”, or pick another model.`)
    if (!r.s.fine || r.s.careful) { const d = await this.wonder(r, { action: 'program', what: this.line.join(' '), key: 'Start:' + this.line.join(' ') }, `${this.name} works with your own rights, and Easelbot can not ask you before each step it takes.`); if (r.stopped) return; if (d === 'reject') return this.done(r, 'interrupted'); r.s.fine = true }
    this.say(r, 'session.inbox.delivered', { inboxID: mid }); const s = r.s, past = (s.past || []).slice(-6), known = commandHistory(past), ask = known + say, inline = this.line.some(x => x.includes('{ask}'))
    const c = r.child = launch(this.path() || this.program, this.line.slice(1).map(x => x.replaceAll('{ask}', ask)), { cwd: s.dir, detached: true, env: { ...environment(), NO_COLOR: '1', TERM: 'dumb' }, stdio: ['pipe', 'pipe', 'pipe'] }); let out = '', err = ''; this.say(r, 'session.text.started'); c.stdin.on('error', () => {}); c.stdin.end(inline ? '' : ask.replace(/\s*\n\s*/g, ' ') + '\n')
    c.stdout.setEncoding('utf8').on('data', d => { const t = d.replace(colours, ''); if (out.length < 2e5) out += t; this.say(r, 'session.text.delta', { delta: t }) }); c.stderr.on('data', d => { err = (err + d).slice(-1500) }); c.on('error', e => { err = e.message })
    c.on('close', code => { r.child = null; if (!r.busy) return; const t = out.replace(/\r(?!\n)/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); if (t) { this.say(r, 'session.text.ended', { text: t }); s.past = [...past, [say.slice(0, 1500), t.slice(0, 1500)]] } this.step(r, ['Bash']); if (!this.saveResult(r)) return; if (r.line.length && !r.stopped) return this.deliver(r, ...r.line.shift()); this.done(r, code === 0 ? 'succeeded' : 'failed', code !== 0 ? said(this.name, err.replace(colours, '') || `${this.name} stopped with a problem.`) : undefined) })
  }
}

/** All of them together, answering in the place of one. */
export class Programs {
  constructor(o, own = []) { this.o = o; this.claude = new Claude(o); this.codex = new Codex(o); this.list = [this.claude, this.codex, ...speakers.map(d => new Speaker(o, d)), ...own.map(d => new Simple(o, d))] }
  add(d) { this.list.push(new Simple(this.o, d)) }
  drop(id) { const x = this.list.find(x => x.provider === 'own-' + id); x?.stop(); this.list = this.list.filter(y => y !== x) }
  /** Whose plan a model runs on, for the menu. */
  label(p) { const x = this.of(p); return !x ? undefined : x === this.claude ? 'Your Claude plan' : x === this.codex ? 'Your ChatGPT plan' : `${x.name}, on this computer` }
  of(providerID) { return this.list.find(x => x.provider === providerID) }
  pick(method, path, body) { return this.list.find(x => x.takes(method, path, body)) }
  busy() { return Object.assign({}, ...this.list.map(x => x.busy())) }
  /** What can be used right now, without waiting for slow starters. */
  async models() {
    const read = async x => {
      let timer
      try { return await Promise.race([x.state(), new Promise(r => { timer = setTimeout(r, 6000, {}) })]) }
      catch { return {} } finally { clearTimeout(timer) }
    }
    return (await Promise.all(this.list.map(read))).flatMap(s => s.models || [])
  }
  stop() { for (const x of this.list) x.stop() }
}

export const goalPrompt = goal => `Continue autonomously until complete. Verify and fix omissions before stopping.\n\n${goal}`
export const acpPrompt = (guide, plan, say) => [guide && `<how_this_app_works>\n${guide}\n</how_this_app_works>`, plan && '(Only plan for now. Do not change any files and do not start anything.)', say].filter(Boolean).join('\n\n')
export const commandHistory = past => past.length ? `Earlier in this conversation:\n${past.map(([a, b]) => `Me: ${a}\nYou: ${b}`).join('\n').slice(-6000)}\n\nNow:\n` : ''
