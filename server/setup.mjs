// Everything a person can set up: connected apps, AI accounts, know-how, buttons and schedules.
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { near } from './files.mjs'
import { saved } from './saved.mjs'
import { where } from './start.mjs'
import { Used, since } from './used.mjs'
const bad = (m, status = 400) => Object.assign(new Error(m), { status }), id = () => randomBytes(8).toString('hex')
const str = (v, max, what) => { if (typeof v !== 'string' || !v.trim()) throw bad(`${what} is empty.`); if (v.length > max) throw bad(`${what} is too long.`); return v.trim() }
const slug = (t, what = 'The name') => { const s = str(t, 80, what).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); if (!s) throw bad(`${what} needs a letter or number.`); return s }
/** A command line as separate words. Quotes keep words together; nothing is ever handed to a shell. */
export const words = s => [...String(s).matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3])
const plainError = e => { e = String(e || ''); return /ENOENT|ChildProcess|not found/i.test(e) && !/HTTP/.test(e) ? 'The program for this app is not installed on your computer.' : /<html|<!doctype/i.test(e) ? 'Nothing at that address answers like an app connection.' : /401|Unauthorized/i.test(e) ? 'It did not accept the sign-in.' : e.split('\n')[0].slice(0, 160) }
const noSignIn = 'Get OpenCode, open Easelbot again, then press Sign in here. It will work with OpenCode’s models only.'
/** Whether a saved app answers, asked directly. A program is only looked for, never started. */
async function answers(a) {
  if (!a.url) return where(a.command[0]) ? { state: 'saved', why: 'It starts when an agent needs it.' } : { state: 'failed', why: 'The program for this app is not installed on your computer.' }
  try {
    const r = await fetch(a.url, { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...a.headers }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'easelbot', version: '1' } } }) }); r.body?.cancel().catch(() => {})
    if (r.status === 401 || r.status === 403) return a.headers ? { state: 'failed', why: 'It did not accept the key. Remove it and add it again with a new one.' } : { state: 'needs_auth', why: noSignIn }
    if (r.ok && /json|event-stream/.test(r.headers.get('content-type') || '')) return { state: 'connected', why: '' }
    return { state: 'failed', why: r.status >= 500 ? 'The app has a problem of its own right now. Try again later.' : 'Nothing at that address answers like an app connection.' }
  } catch (e) { return { state: 'failed', why: e.name === 'TimeoutError' ? 'It took too long to answer.' : 'It could not be reached. Check your internet connection.' } }
}
/** When a schedule runs next, after the moment `from`. */
export function nextRun(w, from = Date.now()) {
  if (w.type === 'once') { const t = new Date(w.at).getTime(); return t > from ? t : null }
  if (w.type === 'hours') return from + w.every * 36e5
  const [h, m] = w.time.split(':').map(Number), d = new Date(from); d.setHours(h, m, 0, 0)
  for (let i = 0; i < 9; i++, d.setDate(d.getDate() + 1), d.setHours(h, m, 0, 0)) { const day = d.getDay(); if (d.getTime() > from && (w.type === 'daily' || (w.type === 'weekdays' && day % 6) || (w.type === 'weekly' && day === w.day))) return d.getTime() }
  return null
}
const when = w => {
  if (w?.type === 'once' && Number.isFinite(new Date(w.at).getTime())) return { type: 'once', at: new Date(w.at).toISOString() }
  if (w?.type === 'hours' && Number.isInteger(w.every) && w.every >= 1 && w.every <= 168) return { type: 'hours', every: w.every }
  if (['daily', 'weekdays', 'weekly'].includes(w?.type) && /^([01]\d|2[0-3]):[0-5]\d$/.test(w.time) && (w.type !== 'weekly' || (Number.isInteger(w.day) && w.day >= 0 && w.day < 7))) return { type: w.type, time: w.time, ...(w.type === 'weekly' && { day: w.day }) }
  throw bad('Pick when it should run.')
}
const kinds = { skill: ['skills', n => join(n, 'SKILL.md')], command: ['commands', n => n + '.md'], helper: ['agents', n => n + '.md'] }
const split = t => { const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/); return m ? { head: m[1], body: m[2].trim() } : { head: '', body: t.trim() } }

/** The sign and colour an AI has everywhere. */
const faceOf = (id, a) => { const [logo, tint] = { opencode: ['O', '#3a3f44'], 'claude-code': ['claude', '#c96442'], 'codex-cli': ['openai', '#0f0f0f'] }[id] || [a?.logo || '', a?.tint || '']; return { logo, tint } }

export class Setup {
  constructor({ home, oc, boards, programs, used = new Used(home) }) {
    Object.assign(this, { home, oc, boards, programs, put: new Map(), asked: new Map(), used }); this.file = join(home, 'setup.json'); this.d = { apps: [], snippets: [], buttons: {}, schedules: [], programs: [] }
    if (existsSync(this.file)) {
      const valid = d => ['apps', 'programs', 'snippets', 'schedules'].every(k => d[k] === undefined || Array.isArray(d[k]) && d[k].every(Boolean)) &&
        (d.programs || []).every(p => typeof p.id === 'string' && Array.isArray(p.command) && typeof p.command[0] === 'string')
      const d = saved(this.file, null, valid)
      Object.assign(this.d, d || { count: 'off' }); if (!d) this.save()
    }
    for (const p of this.d.programs) programs?.add(p)
    for (const s of this.d.schedules) if (s.on && s.next && s.next < Date.now() - 6e5) { s.missed = s.next; s.next = nextRun(s.when); if (!s.next) s.on = false } // missed while closed: said, never run late as a surprise
  }
  save() { const t = this.file + '.tmp'; writeFileSync(t, JSON.stringify(this.d), { mode: 0o600 }); renameSync(t, this.file) } // may hold app keys, so only this user can read it
  dir(b) { return b ? this.boards.get(b).dir : this.home }
  q(dir) { return '?' + new URLSearchParams({ 'location[directory]': dir }) }
  reload(dir) { return this.oc.call('POST', '/api/location/reload' + this.q(dir), {}).catch(() => {}) }

  /* ----- apps (MCP) ----- */
  // codemode off: every call is a step of its own, so it can be shown, instead of being hidden inside a piece of code.
  config(a) { return a.url ? { type: 'remote', codemode: false, url: a.url, ...(a.headers && { headers: a.headers, oauth: false }), ...(a.off && { disabled: true }) } : { type: 'local', codemode: false, command: a.command, ...(a.env && { environment: a.env }), ...(a.off && { disabled: true }) } }
  reach(dir) { return this.d.apps.filter(a => !a.dir || a.dir === dir) }
  /** Gives OpenCode the apps for a folder. Once per folder, and again after a change. */
  async apply(dir) {
    const done = this.put.get(dir) || new Set(); this.put.set(dir, done)
    await Promise.all(this.reach(dir).filter(a => !done.has(a.name)).map(async a => { done.add(a.name); try { await this.oc.call('PUT', `/api/experimental/mcp/${a.name}${this.q(dir)}`, { config: this.config(a) }) } catch (e) { done.delete(a.name); console.error('Could not add an app:', plainError(e.message)) } }))
  }
  async everywhere(a, how) { await Promise.all([...this.put.keys()].filter(d => !a.dir || a.dir === d).map(d => how(d).catch(() => {}))) }
  /** Without OpenCode nobody else knows how the apps are, so each is asked here. A slow one shows as pending, and the page looks again. */
  async ownApps(dir) {
    const mine = this.reach(dir), now = Date.now(), slow = new Promise(r => setTimeout(r, 1500).unref())
    await Promise.race([slow, Promise.all(mine.filter(a => !a.off).map(a => { const had = this.asked.get(a); if (had && (!had.is || now - had.at < 60000)) return had.wait; const q = { at: now }; this.asked.set(a, q); return q.wait = answers(a).then(is => { q.is = is }) }))])
    return { lacking: true, apps: mine.map(a => ({ name: a.name, title: a.label, state: 'pending', why: '', ...(a.off ? { state: 'disabled' } : this.asked.get(a)?.is), link: null, mine: true, only: !!a.dir, at: a.url || a.command.join(' '), key: !!a.headers })) }
  }
  async apps({ board }) {
    const dir = this.dir(board); if (this.oc.missing) return this.ownApps(dir); await this.apply(dir); const { data } = await this.oc.call('GET', '/api/mcp' + this.q(dir))
    this.others = data.map(x => x.name).filter(n => n !== 'canvas')
    return { apps: data.filter(x => x.name !== 'canvas').map(x => { const a = this.reach(dir).find(a => a.name === x.name), s = x.status; return { name: x.name, title: a?.label || x.title || x.name, state: s.status, why: s.status === 'failed' ? plainError(s.error) : '', link: x.integrationID || null, mine: !!a, only: !!a?.dir, at: a ? a.url || a.command.join(' ') : '', key: !!a?.headers } }) }
  }
  async addApp({ board, label, url, command, key, env, only }) {
    label = str(label, 60, 'The name'); const name = slug(label); if (name === 'canvas' || this.d.apps.some(a => a.name === name)) throw bad('There is already an app with that name.')
    const a = { name, label, ...(only && board && { dir: this.dir(board) }) }
    if (url) { let u; try { u = new URL(str(url, 2000, 'The address')) } catch { throw bad('That is not a web address.') } if (u.protocol !== 'https:' && !(u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))) throw bad('Use an address that starts with https.'); a.url = u.href; if (key) a.headers = { Authorization: 'Bearer ' + str(key, 4000, 'The key').replace(/^Bearer\s+/i, '') } }
    else { a.command = words(str(command, 2000, 'The command')); if (env) { a.env = {}; for (const l of String(env).split('\n').filter(x => x.trim())) { const m = l.match(/^\s*([A-Za-z_]\w*)\s*=\s*(.*)$/); if (!m) throw bad('Write each setting as NAME=value, one per line.'); a.env[m[1]] = m[2].trim() } } }
    this.d.apps.push(a); this.save(); for (const b of this.boards?.boards?.values() || []) for (const o of b.offers || []) if (o.state === 'open' && (o.app || o.form?.name) === label) { o.state = 'done'; this.boards.touch(b) } await this.everywhere(a, d => this.apply(d)); await this.apply(this.dir(board)); return { name }
  }
  async turnApp({ board, name, on }) {
    const a = this.d.apps.find(a => a.name === name), dir = this.dir(board); if (!a) { await this.oc.call('POST', `/api/experimental/mcp/${encodeURIComponent(name)}/${on ? 'connect' : 'disconnect'}${this.q(dir)}`, {}); return {} }
    a.off = !on; this.asked.delete(a); this.save(); await this.everywhere(a, d => this.oc.call('PUT', `/api/experimental/mcp/${a.name}${this.q(d)}`, { config: this.config(a) })); return {}
  }
  async dropApp({ name }) { const a = this.d.apps.find(a => a.name === name); if (!a) throw bad('That app comes from your OpenCode settings. Turn it off here, or remove it there.'); this.d.apps = this.d.apps.filter(x => x !== a); this.save(); await this.everywhere(a, async d => { this.put.get(d)?.delete(a.name); await this.oc.call('DELETE', `/api/experimental/mcp/${a.name}${this.q(d)}`) }); return {} }

  /* ----- signing in: the same steps for an app and for an AI account ----- */
  link(l) { if (!/^[\w.@-]{1,120}$/.test(l || '')) throw bad('That can not be signed in to.'); return `/api/integration/${encodeURIComponent(l)}` }
  async signIn({ board, link, method }) {
    const at = this.link(link), q = this.q(this.dir(board)); if (this.oc.missing) throw bad('Signing in here needs OpenCode, which is not running on this computer.')
    const { data } = await this.oc.call('GET', at + q), m = data.methods.find(m => m.type === 'oauth' && (!method || m.id === method)); if (!m) throw bad('This one needs a key instead.')
    const { data: a } = await this.oc.call('POST', at + '/connect/oauth' + q, { methodID: m.id }, 45000).catch(e => { throw bad(/Dynamic Client|registration/i.test(e.message) ? 'This app only lets approved programs sign in. Use a key instead, if it offers one.' : plainError(e.message)) })
    if (!/^https?:/.test(a.url)) throw bad('It gave no safe page to sign in on.'); return { attempt: a.attemptID, url: a.url, say: a.instructions, code: a.mode === 'code' }
  }
  async signInDone({ board, link, attempt, code, name }) {
    const at = `${this.link(link)}/connect/oauth/${encodeURIComponent(str(attempt, 200, 'The sign-in'))}`, q = this.q(this.dir(board)); if (code) await this.oc.call('POST', at + '/complete' + q, { code: str(code, 4000, 'The code') })
    const { data } = await this.oc.call('GET', at + q); if (data.status === 'complete' && name) await this.oc.call('POST', `/api/experimental/mcp/${encodeURIComponent(name)}/connect${q}`, {}).catch(() => {}); return { state: data.status, why: data.message ? plainError(data.message) : '' }
  }
  async signInStop({ board, link, attempt }) { await this.oc.call('DELETE', `${this.link(link)}/connect/oauth/${encodeURIComponent(attempt)}${this.q(this.dir(board))}`).catch(() => {}); return {} }

  /* ----- AI accounts. The keys themselves stay in OpenCode and are never sent to the page. ----- */
  async accounts({ board }) {
    const { data } = await this.oc.call('GET', '/api/integration' + this.q(this.dir(board))), row = i => ({ id: i.id, name: i.name, key: i.methods.some(m => m.type === 'key'), ways: i.methods.filter(m => m.type === 'oauth').map(m => ({ id: m.id, name: m.label || 'Sign in' })), has: i.connections.map(c => ({ id: c.id || null, label: String(c.label || c.name || (c.type === 'env' ? 'From your computer’s settings' : 'Signed in')) })) })
    const all = data.filter(i => i.metadata?.source !== 'mcp' && !/^mcp_/.test(i.id)).map(row).filter(i => i.has.length || i.key || i.ways.length); return { programs: this.programs ? await Promise.all(this.programs.list.map(x => this.program(x))) : [], mine: all.filter(i => i.has.length), more: all.filter(i => !i.has.length), lacking: !!this.oc.missing }
  }
  /** One AI program on this computer. It is only started to look inside when `fresh` is set. */
  async program(x, fresh) {
    const s = await x.state(fresh).catch(() => ({ installed: true, signedIn: false })), a = x.about || {}, own = x.provider.startsWith('own-')
    return { id: x.provider, name: x.name, ...faceOf(x.provider, a), site: a.site || { Claude: 'claude.com/claude-code', Codex: 'developers.openai.com/codex/cli' }[x.name] || '', program: x.program, own, line: own ? x.line.join(' ') : undefined, installed: !!s.installed, signedIn: s.installed ? s.signedIn ?? null : false, plan: s.plan || '', why: s.why || '', models: (s.models || []).map(m => ({ id: m.id, name: m.name, about: m.about })) }
  }
  async checkProgram({ id }) { const x = this.programs.of(id); if (!x) throw bad('That program is not known here.', 404); return this.program(x, true) }
  async addProgram({ name, command }) {
    name = str(name, 40, 'The name'); const line = words(str(command, 1000, 'The command')), pid = slug(name); if (this.programs.list.some(x => x.name.toLowerCase() === name.toLowerCase() || x.provider === 'own-' + pid)) throw bad('There is already one with that name.')
    if (/[|&;<>`]|\$\(/.test(line.filter(x => !x.includes('{ask}')).join(' '))) throw bad('Write one plain command, without | & ; or >.'); const d = { id: pid, name, command: line }; this.programs.add(d); if (!this.programs.of('own-' + pid).path()) { this.programs.drop(pid); throw bad(`There is no program called ${line[0]} on this computer.`) }
    this.d.programs.push(d); this.save(); return { id: 'own-' + pid }
  }
  async dropProgram({ id }) { const p = this.d.programs.find(p => 'own-' + p.id === id); if (!p) throw bad('That one can not be removed here.'); this.d.programs = this.d.programs.filter(x => x !== p); this.save(); this.programs.drop(p.id); return {} }
  async addKey({ board, link, key }) { await this.oc.call('POST', this.link(link) + '/connect/key' + this.q(this.dir(board)), { key: str(key, 4000, 'The key') }); return {} }
  async dropAccount({ account }) { if (!/^[\w-]{1,120}$/.test(account || '')) throw bad('That account can not be removed here.'); await this.oc.call('DELETE', '/api/credential/' + account); return {} }

  /* ----- know-how: skills, commands and helpers are plain files OpenCode reads ----- */
  base(dir, mine) { return mine ? join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'opencode') : join(dir, '.opencode') }
  place(kind, name, dir, mine) { const k = kinds[kind]; if (!k || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(name)) throw bad('That can not be changed here.'); return join(this.base(dir, mine), k[0], k[1](name)) }
  async knowhow({ board }) {
    const dir = this.dir(board), get = p => this.oc.call('GET', p + this.q(dir)).then(r => r.data).catch(() => []), [s, c, a] = await Promise.all(['/api/skill', '/api/command', '/api/agent'].map(get))
    const where = (kind, n) => { try { return existsSync(this.place(kind, n, dir, false)) ? 'project' : existsSync(this.place(kind, n, dir, true)) ? 'mine' : null } catch { return null } }, row = kind => x => ({ id: x.id || x.name, name: x.name, about: String(x.description || '').slice(0, 240), where: where(kind, kind === 'skill' ? basename(dirname(x.path || '')) : x.id || x.name), file: kind === 'skill' ? basename(dirname(x.path || '')) : x.id || x.name })
    return { skills: s.map(row('skill')), commands: c.map(row('command')), helpers: a.filter(x => !x.hidden && !/^(build|plan)$/.test(x.id)).map(row('helper')), snippets: this.d.snippets }
  }
  readKnow({ board, kind, file, where }) { const f = this.place(kind, file, this.dir(board), where === 'mine'); if (!existsSync(f)) throw bad('That is no longer there.', 404); const { head, body } = split(readFileSync(f, 'utf8')), d = head.match(/^description:\s*(.*)$/m)?.[1] || ''; let about = d; try { about = JSON.parse(d) } catch {} return { about, text: body } }
  async saveKnow({ board, kind, name, about, text, mine, file }) {
    if (kind === 'snippet') { const n = slug(name); this.d.snippets = [...this.d.snippets.filter(s => s.name !== n && s.name !== file), { name: n, text: str(text, 20000, 'The text') }]; this.save(); return { file: n } }
    const dir = this.dir(board), n = file || slug(name), f = this.place(kind, n, dir, mine), old = existsSync(f); if (!file && old) throw bad('There is already one with that name.')
    about = str(about, 500, 'The short description').replace(/\s+/g, ' '); text = str(text, 60000, 'The instructions'); const keep = old ? split(readFileSync(f, 'utf8')).head.split('\n').filter(l => !/^(description|name):/.test(l)) : kind === 'helper' ? ['mode: subagent'] : []
    mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, ['---', ...(kind === 'skill' ? ['name: ' + n] : []), 'description: ' + JSON.stringify(about), ...keep, '---', '', text, ''].join('\n')); await this.noticed(kind, n, dir, true); return { file: n }
  }
  async dropKnow({ board, kind, file, where }) {
    if (kind === 'snippet') { this.d.snippets = this.d.snippets.filter(s => s.name !== file); this.save(); return {} }
    const dir = this.dir(board), f = this.place(kind, file, dir, where === 'mine'); if (!existsSync(f)) throw bad('That is no longer there.', 404); rmSync(kind === 'skill' ? dirname(f) : f, { recursive: kind === 'skill' }); await this.noticed(kind, file, dir, false); return {}
  }
  /** OpenCode takes a moment to pick a file up, so the list is only shown again once it has. */
  async noticed(kind, name, dir, there) { await this.reload(dir); for (let i = 0; i < 16; i++) { const { data } = await this.oc.call('GET', `/api/${kind === 'helper' ? 'agent' : kind}${this.q(dir)}`).catch(() => ({ data: [] })); if (data.length && data.some(x => (kind === 'skill' ? basename(dirname(x.path || '')) : x.id || x.name) === name) === there) return; await new Promise(r => setTimeout(r, 250)) } }
  /** Ready-made skills from a GitHub project: look first, then copy only the chosen ones. */
  async fromGitHub({ board, repo, take, mine }) {
    const m = String(repo || '').trim().match(/^(?:https:\/\/github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/); if (!m) throw bad('Write it as owner/name, or paste the GitHub link.')
    const tmp = mkdtempSync(join(tmpdir(), 'easelbot-skills-')); try {
      await new Promise((ok, no) => execFile('git', ['-c', 'core.symlinks=false', '-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always', 'clone', '-q', '--depth', '1', '--single-branch', `https://github.com/${m[1]}/${m[2]}.git`, tmp], { timeout: 45000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' } }, e => e ? no(bad('That project could not be opened. Check the name, and that it is public.')) : ok()))
      const found = [], walk = (d, deep) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.name === '.git' || e.name === 'node_modules' || found.length >= 200) continue; if (e.isFile() && e.name === 'SKILL.md') found.push(d); else if (e.isDirectory() && deep < 6) walk(join(d, e.name), deep + 1) } }; walk(tmp, 0)
      const list = found.map(d => { const { head } = split(readFileSync(join(d, 'SKILL.md'), 'utf8').slice(0, 20000)), at = near(tmp, d) || m[2]; return { at, d, name: (head.match(/^name:\s*["']?([^"'\n]+)/m)?.[1] || basename(at)).trim().slice(0, 60), about: (head.match(/^description:\s*["']?([^\n]+)/m)?.[1] || '').replace(/["']$/, '').slice(0, 240) } })
      if (!Array.isArray(take)) return { found: list.map(({ d, ...x }) => x) }
      let n = 0, had = 0; for (const x of list.filter(x => take.includes(x.at))) {
        let size = 0, files = 0; const weigh = d => { for (const e of readdirSync(d)) { const f = join(d, e), st = lstatSync(f); if (st.isSymbolicLink()) throw bad(`“${x.name}” contains a link to somewhere else, so it was not added.`); if (st.isDirectory()) weigh(f); else { size += st.size; files++ } } }; weigh(x.d); if (size > 8e6 || files > 400) throw bad(`“${x.name}” is too large.`)
        const to = dirname(this.place('skill', slug(basename(x.at)), this.dir(board), mine)); if (existsSync(to)) { had++; continue } mkdirSync(dirname(to), { recursive: true }); cpSync(x.d, to, { recursive: true, filter: f => basename(f) !== '.git' }); n++
      } await this.reload(this.dir(board)); return { added: n, had }
    } finally { rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 100 }) }
  }

  /* ----- buttons: a command saved once and run with a click ----- */
  buttons({ board }) { return { buttons: this.d.buttons[this.dir(board)] || [] } }
  saveButton({ board, name, command }) { const d = this.dir(board), l = this.d.buttons[d] ??= []; if (l.length >= 20) throw bad('Twenty buttons at most.'); l.push({ id: id(), name: str(name, 40, 'The name'), command: str(command, 2000, 'The command') }); this.save(); return {} }
  dropButton({ board, id: i }) { const d = this.dir(board); this.d.buttons[d] = (this.d.buttons[d] || []).filter(b => b.id !== i); this.save(); return {} }
  buttonCommand(dir, i) { const b = (this.d.buttons[dir] || []).find(b => b.id === i); if (!b) throw bad('That button is gone.', 404); return b.command }

  /* ----- schedules ----- */
  schedules() { return { schedules: this.d.schedules } }
  saveSchedule({ id: i, name, text, when: w, board, fresh, model, on = true }) {
    w = when(w); const old = this.d.schedules.find(s => s.id === i), s = { ...old, id: old?.id || id(), name: str(name, 80, 'The name'), text: str(text, 20000, 'What it should do'), when: w, board: board || null, fresh: !board || !!fresh, model: model?.id ? { id: String(model.id), providerID: String(model.providerID) } : null, on: !!on, next: on ? nextRun(w) : null, missed: null }
    if (board) this.boards.get(board); if (on && !s.next) throw bad('That moment has already passed.'); this.d.schedules = old ? this.d.schedules.map(x => x === old ? s : x) : [...this.d.schedules, s]; this.save(); return { id: s.id }
  }
  turnSchedule({ id: i, on }) { const s = this.d.schedules.find(s => s.id === i); if (!s) throw bad('That schedule is gone.', 404); const next = on ? nextRun(s.when) : null; if (on && !next) throw bad('That moment has already passed. Make a new one.'); s.on = !!on; s.next = next; s.missed = null; this.save(); return {} }
  dropSchedule({ id: i }) { this.d.schedules = this.d.schedules.filter(s => s.id !== i); this.save(); return {} }
  get waiting() { return this.d.schedules.some(s => s.on) }
  async runNow({ id: i }) { const s = this.d.schedules.find(s => s.id === i); if (!s) throw bad('That schedule is gone.', 404); return { board: await this.fire(s) } }
  async fire(s) {
    s.last = Date.now(); s.error = null; try {
      const b = s.board && this.boards.boards.get(s.board); if (s.board && !b) throw new Error('Its canvas was deleted.'); if (b && !s.fresh) { if (b.status === 'working') throw new Error('The canvas was busy, so this run was skipped.'); await this.boards.prompt(b.id, s.text); s.made = b.id }
      else s.made = (await this.boards.create({ text: s.text, model: s.model || b?.model || this.boards.standard, dir: b && !this.boards.own(b) ? b.dir : undefined, trust: b?.trust })).id
    } catch (e) { s.error = String(e.message).slice(0, 200); this.save(); throw e } this.save(); return s.made
  }
  tick(now = Date.now()) {
    for (const s of this.d.schedules) if (s.on && s.next && s.next <= now) {
      const due = s.next
      try { s.next = nextRun(s.when, now); if (!s.next) s.on = false; this.save() }
      catch (e) { s.next = due; s.on = true; console.error('Could not save the schedule:', e.message); continue }
      this.fire(s).catch(e => console.error('A schedule did not run:', e.message))
    }
  }

  /* ----- safety and usage ----- */
  async allowed() { const { data } = await this.oc.call('GET', '/api/permission/saved'); return { allowed: data.map(p => ({ id: p.id, action: p.action, what: p.resource })) } }
  async forget({ id: i }) { if (!/^[\w-]{1,120}$/.test(i || '')) throw bad('That is already gone.'); await this.oc.call('DELETE', '/api/permission/saved/' + i); return {} }
  /** The last 30 days of every AI: OpenCode tells it by itself, Claude Code and Codex from their own records, the others from the canvases here. */
  async usage() {
    const quiet = [], [own, theirs] = await Promise.all([this.oc.missing ? null : this.openCode().catch(() => { quiet.push('OpenCode') }), this.used.look()]), from = Date.parse(since()), known = theirs.ais.map(a => a.id)
    const others = (this.programs?.list || []).filter(x => !known.includes(x.provider) && x.provider !== 'claude-code' && x.provider !== 'codex-cli').map(x => { const l = this.boards.all().filter(b => b.model?.providerID === x.provider).map(b => b.turns.filter(t => t.at >= from && !t.shell).length).filter(Boolean); return { id: x.provider, name: x.name, asks: l.reduce((a, b) => a + b, 0), chats: l.length, words: null, days: {}, models: [] } }).filter(a => a.asks)
    const ais = [own, ...theirs.ais, ...others].filter(Boolean).sort((a, b) => (b.words || 0) - (a.words || 0)), sum = k => ais.reduce((n, a) => n + (a[k] || 0), 0), days = {}; for (const a of ais) for (const [d, n] of Object.entries(a.days)) days[d] = (days[d] || 0) + n
    return { chats: sum('chats'), asks: sum('asks'), words: sum('words'), cost: own?.cost || 0, days: Object.entries(days).map(([date, steps]) => ({ date, steps })), models: ais.flatMap(a => a.models.map(m => ({ ...m, ai: a.name }))).filter(m => m.words).sort((a, b) => b.words - a.words).slice(0, 12), ais: ais.map(({ days, models, ...a }) => ({ ...a, ...faceOf(a.id, this.programs?.of(a.id)?.about) })), quiet, counting: !theirs.done }
  }
  async openCode() {
    const now = Date.now(), { data: s } = await this.oc.call('GET', '/api/experimental/session/stats?' + new URLSearchParams({ from: String(now - 30 * 864e5), to: String(now) })), sum = t => t.input + t.output + t.reasoning + t.cache.read + t.cache.write, models = new Map()
    for (const m of s.models) { const had = models.get(m.model.id), x = { id: m.model.id, by: m.model.providerID, words: sum(m.tokens), cost: m.cost, steps: m.steps }; if (had) for (const k of ['words', 'cost', 'steps']) had[k] += x[k]; else models.set(x.id, x) } // the same model through two accounts is one line
    return { id: 'opencode', name: 'OpenCode', asks: s.prompts, chats: s.sessions, words: sum(s.tokens), cost: s.cost, days: Object.fromEntries(s.activity.map(d => [d.date, d.steps])), models: [...models.values()] }
  }
}
/** What the page may ask for. From another device only looking and running what is already set up is allowed. */
export const calls = { apps: 1, addApp: 0, turnApp: 0, dropApp: 0, signIn: 0, signInDone: 0, signInStop: 0, accounts: 0, checkProgram: 0, addProgram: 0, dropProgram: 0, addKey: 0, dropAccount: 0, knowhow: 1, readKnow: 1, saveKnow: 0, dropKnow: 0, fromGitHub: 0, buttons: 1, saveButton: 0, dropButton: 0, schedules: 1, saveSchedule: 0, turnSchedule: 0, dropSchedule: 0, runNow: 1, allowed: 1, forget: 0, usage: 1 }
