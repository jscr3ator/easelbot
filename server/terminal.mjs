// Runs something the person started themself and lets them type into it. Only ever on this computer, never from another device.
import { accessSync, constants, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { inside } from './files.mjs'
import { nodeEnv, shell, where } from './start.mjs'
const windows = process.platform === 'win32'
const bad = m => Object.assign(new Error(m), { status: 400 })
/** Which program runs a file. No shell in between, so a file name can never become a command. */
export function runner(dir, path) {
  const { rel } = inside(dir, path), ext = rel.split('.').pop().toLowerCase(), venv = ['.venv', 'venv'].map(v => join(dir, v, ...(windows ? ['Scripts', 'python.exe'] : ['bin', 'python']))).find(p => existsSync(p)), file = './' + rel
  const text = ext === 'py' ? readFileSync(join(dir, rel), 'utf8').slice(0, 20000) : '', gui = /\bgi\.repository\b/.test(text) && existsSync('/usr/bin/python3') // window apps need the system's own Python
  if (!/\.\w+$/.test(rel.split('/').pop())) { try { accessSync(join(dir, rel), constants.X_OK); return { command: join(dir, rel), args: [] } } catch {} }
  const how = { py: [venv || (gui ? '/usr/bin/python3' : windows ? 'python' : 'python3'), file], js: ['node', file], mjs: ['node', file], cjs: ['node', file], ts: ['node', file], rb: ['ruby', file], sh: ['bash', file], lua: ['lua', file], php: ['php', file], pl: ['perl', file], go: ['go', 'run', existsSync(join(dir, 'go.mod')) && !rel.includes('/') ? '.' : file] }[ext]
  if (!how) throw bad('Easelbot does not know how to run that kind of file.'); return { command: how[0], args: how.slice(1) }
}
const size = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v)) || a))
export class Terminal {
  constructor(oc, send) { Object.assign(this, { oc, send, run: 0 }) }
  async open(dir, { path, cols, rows, command }) {
    this.close(); const mine = ++this.run, q = '?' + new URLSearchParams({ 'location[directory]': dir }), what = command ? shell(command) : path ? runner(dir, path) : { command: windows ? 'powershell.exe' : process.env.SHELL || 'bash', args: [] }, own = what.command === 'node' && !where('node'); if (own) what.command = process.execPath
    const { data: p } = await this.oc.call('POST', '/api/pty' + q, { ...what, cwd: dir, title: path || 'Terminal', env: { TERM: 'xterm-256color', PYTHONUNBUFFERED: '1', ...(own ? nodeEnv : {}) } }), drop = () => this.oc.call('DELETE', `/api/pty/${p.id}${q}`).catch(() => {})
    if (mine !== this.run) return void drop(); this.id = p.id; this.q = q; this.drop = drop; await this.size(cols, rows); if (mine !== this.run) return
    const w = this.w = new WebSocket(`ws://127.0.0.1:${this.oc.port}/api/pty/${p.id}/connect${q}`, { headers: { authorization: this.oc.auth } }); w.binaryType = 'arraybuffer'
    w.onmessage = e => { if (typeof e.data === 'string' && mine === this.run) this.send({ out: e.data }) }
    w.onclose = async () => { if (mine !== this.run) return; const i = await this.oc.call('GET', `/api/pty/${p.id}${q}`).catch(() => null); if (mine !== this.run) return; this.send({ end: i?.data?.exitCode ?? 0 }); this.w = null; drop() }; w.onerror = () => {}
  }
  key(t) { if (typeof t === 'string' && this.w?.readyState === 1) this.w.send(t.slice(0, 4000)) }
  size(cols, rows) { return this.id && this.oc.call('PUT', `/api/pty/${this.id}${this.q}`, { size: { cols: size(cols, 20, 300), rows: size(rows, 5, 120) } }).catch(() => {}) }
  close() { this.run++; this.w?.close(); this.w = null; if (this.id) { this.drop(); this.id = null } }
}
