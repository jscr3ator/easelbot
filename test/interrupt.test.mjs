import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { Claude } from '../server/claude.mjs'
import { Codex, Programs, Simple } from '../server/agents.mjs'
import { Far } from '../server/far.mjs'
import { Setup } from '../server/setup.mjs'
import { Boards } from '../server/boards.mjs'

function temp(t) {
  const home = mkdtempSync(join(tmpdir(), 'easelbot-stop-'))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }))
  return home
}

test('a command in a moved project fails without closing Easelbot', async t => {
  const home = temp(t), end = Promise.withResolvers()
  const c = new Claude({ home, emit(e) { if (/execution\.(failed|succeeded)/.test(e.type)) end.resolve(e) } })
  await c.shell('one', { dir: join(home, 'moved') }, 'echo hello')
  assert.equal((await end.promise).type, 'session.execution.failed')
})

test('a crashed agent’s idle timer cannot close its replacement', async t => {
  const home = temp(t), c = new Codex({ home, bin: process.execPath, emit() {} })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  c.args = ['-e', 'process.exit(1)']
  const r = c.start(home); Object.assign(r, { sid: 'one', busy: true }); c.runs.set('one', r)
  await once(r.child, 'close')
  const retry = { child: { kill() {} }, busy: true }; c.runs.set('one', retry)
  t.mock.timers.tick(300000); assert.equal(c.runs.get('one'), retry)
})

test('a split emoji in an agent reply is preserved', async t => {
  const home = temp(t), heard = [], c = new Codex({ home, bin: process.execPath, emit: e => heard.push(e) })
  const line = JSON.stringify({ method: 'item/completed', params: { item: { type: 'agentMessage', text: '🍵' } } }) + '\n'
  c.args = ['-e', 'const b = Buffer.from(' + JSON.stringify(line) + '), i = b.indexOf("🍵") + 1; process.stdout.write(b.subarray(0,i)); setTimeout(() => process.stdout.write(b.subarray(i)), 80)']
  const r = c.start(home); r.s = {}; r.sid = 'one'; await once(r.child, 'close')
  assert.equal(heard[0]?.data.text, '🍵')
})

test('the model menu releases its deadlines as soon as the programs answer', async t => {
  const p = new Programs({ home: temp(t), emit() {} })
  for (const x of p.list) x.state = async () => ({ models: [] })
  const timers = t.mock.method(globalThis, 'setTimeout'), cleared = t.mock.method(globalThis, 'clearTimeout')
  await p.models()
  const left = timers.mock.calls.filter(c => c.arguments[1] === 6000 && !cleared.mock.calls.some(d => d.arguments[0] === c.result))
  for (const c of left) clearTimeout(c.result)
  assert.equal(left.length, 0)
})

test('after sleep a silent relay socket is closed and its heartbeat is removed', async t => {
  let ws, closed = 0
  const old = globalThis.WebSocket
  globalThis.WebSocket = class { constructor() { ws = this } close() { closed++ } }
  t.after(() => { globalThis.WebSocket = old })
  const f = new Far({ home: temp(t), handle: () => () => {}, live: () => () => {} })
  f.ready = async () => {}; f.d = { url: 'http://127.0.0.1', on: true, secret: 'a'.repeat(64) }
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 1e12 })
  try {
    const up = f.start(); await wait(1); ws.onmessage({ data: '{"room":"one"}' }); await up
    t.mock.timers.tick(135000); assert.equal(f.state, 'lost'); assert.equal(closed, 1)
  } finally { f.close() }
})

test('a schedule whose next run cannot be saved does not crash or run twice', t => {
  const x = new Setup({ home: temp(t) }), s = { when: { type: 'hours', every: 1 }, next: 1, on: true }
  let n = 0; x.fire = async () => { n++ }; x.d.schedules = [s]
  t.mock.method(console, 'error', () => {}); mkdirSync(x.file + '.tmp')
  x.tick(2); assert.equal(n, 0); assert.equal(s.next, 1)
  rmSync(x.file + '.tmp', { recursive: true }); x.tick(3); x.tick(4); assert.equal(n, 1)
})

test('a failed background picture write leaves the link without a picture', async t => {
  const home = temp(t), x = new Boards({ home, emit() {} }), b = { id: 'a', dir: home }, turn = {}
  x.boards.set(b.id, b); x.peek = { look: async () => ({ png: Buffer.of(1) }) }
  rmSync(join(home, 'shots'), { recursive: true })
  x.found(b, turn, [{ url: 'http://127.0.0.1/page' }], 'read')
  await wait(10); clearTimeout(x.saver); clearTimeout(x.timers.get(b.id))
  assert.equal(turn.sites[0].state, 'no'); assert.equal(turn.sites[0].shot, undefined)
})

test('a custom program finishing on a full disk reports the failure', async t => {
  const home = temp(t), events = []
  const a = new Simple({ home, emit: e => events.push(e.type) }, { id: 'test', command: [process.execPath, '-e', 'console.log("done")'] })
  const r = a.open('one', { dir: home, fine: true, trees: {} }); r.busy = true
  mkdirSync(a.file + '.tmp', { recursive: true })
  await a.deliver(r, 'msg', 'hello'); await once(r.child, 'close'); await wait(1)
  a.stop(); assert.ok(events.includes('session.execution.failed'))
})

test('failed browser downloads release their process exit handlers', async t => {
  const home = temp(t)
  const { spawn } = await import('node:child_process')
  const c = spawn(process.execPath, ['--input-type=module', '-e', `
    import { fetchBrowser } from './server/shots.mjs'
    process.env.NODE_OPTIONS = '--import=data:text/javascript,process.exit(1)'
    const n = process.listenerCount('exit')
    for (let i = 0; i < 3; i++) await fetchBrowser().catch(() => {})
    console.log(process.listenerCount('exit') - n)
  `], { env: { ...process.env, HOME: home, EASELBOT_HOME: home, NODE_OPTIONS: '', PLAYWRIGHT_DOWNLOAD_HOST: 'http://127.0.0.1:1' } })
  let out = ''; c.stdout.on('data', d => { out += d })
  await once(c, 'close'); assert.equal(out.trim(), '0')
})

test('Stop discards a Codex message waiting behind a busy turn', async t => {
  const home = temp(t), c = new Codex({ home, emit() {} }), sent = []
  const r = { sid: 'cx_one', s: { thread: 'a' }, turn: 'first', busy: true, asks: new Map(), sent: new Set(), line: [] }
  c.all[r.sid] = r.s; c.runs.set(r.sid, r)
  c.rpc = async (_, method, p) => {
    if (method === 'turn/steer') throw Error('busy')
    if (method === 'turn/start') { sent.push(p.input[0].text); return { turn: { id: 'next' } } }
  }
  const finish = status => c.news(r, 'turn/completed', { turn: { id: r.turn, status } })
  await c.hand(r, 'a', 'cancel this', [])
  await c.call('POST', '/api/session/cx_one/interrupt'); finish('interrupted'); await wait(1)
  clearTimeout(r.idle); r.busy = true; r.stopped = false
  await c.hand(r, 'b', 'retry', []); finish('completed'); await wait(1); clearTimeout(r.idle)
  assert.deepEqual(sent, ['retry'])
})

test('a hung program that ignores the first stop is gone before a retry', { skip: process.platform === 'win32' }, async t => {
  const home = temp(t), c = new Simple({ home, emit() {} }, { id: 'one', command: [process.execPath, '-e', 'process.on("SIGTERM", () => {}); console.log("ready"); setInterval(() => {}, 1000)'] })
  const sid = 'owone_a', r = c.open(sid, c.all[sid] = { dir: home, fine: true, trees: {} }); r.busy = true
  await c.deliver(r, 'a', 'go')
  const child = r.child, closed = once(child, 'close')
  try {
    await once(child.stdout, 'data')
    t.mock.timers.enable({ apis: ['setTimeout'] })
    await c.call('POST', '/api/session/' + sid + '/interrupt')
    t.mock.timers.tick(5100); await Promise.race([closed, wait(300)])
    assert.ok(!r.child)
  } finally { if (!child.signalCode) child.kill('SIGKILL'); await closed; c.stop() }
})

for (const Agent of [Codex, Claude]) test(Agent.name + ' still ends the turn when its session cannot be saved', async t => {
  const home = temp(t), events = [], a = new Agent({ home, emit: e => events.push(e.type) })
  const r = { sid: 'one', s: {}, busy: true, asks: new Map(), sent: new Set(), line: [] }
  mkdirSync(a.file + '.tmp', { recursive: true })
  if (a instanceof Codex) a.news(r, 'turn/completed', { turn: { status: 'completed' } })
  else a.hear(r, { type: 'result' })
  await wait(1); clearTimeout(r.idle); assert.ok(events.includes('session.execution.failed'))
})

test('an OpenCode restart leaves a running Codex turn alone', t => {
  const x = new Boards({ home: temp(t), emit() {} }), failed = []
  x.programs = new Programs({ home: x.home, emit() {} })
  x.finish = b => failed.push(b.id)
  for (const [id, sessionID, providerID] of [['a', 'cx_12', 'codex-cli'], ['b', 'ses_12', 'opencode']]) x.boards.set(id, { id, sessionID, status: 'working', model: { providerID }, asks: [{ id: 'one' }] })
  x.restarted(); assert.deepEqual(failed, ['b']); assert.equal(x.get('a').asks.length, 1)
})

test('Stop works during a typed command', { skip: process.platform === 'win32' }, async t => {
  const home = temp(t), end = Promise.withResolvers(), sid = 'cl_one'
  const c = new Claude({ home, emit(e) { if (/execution\.(interrupted|succeeded)/.test(e.type)) end.resolve(e.type) } })
  const s = c.all[sid] = { dir: home }
  await c.shell(sid, s, `exec "${process.execPath}" -e 'setTimeout(() => {}, 800)'`)
  await c.call('POST', '/api/session/' + sid + '/interrupt')
  assert.equal(await end.promise, 'session.execution.interrupted')
})

test('Stop dismisses a custom program permission prompt without waiting for a process', async t => {
  const home = temp(t), a = new Simple({ home, emit() {} }, { id: 'one', command: [process.execPath] })
  const sid = 'owone_a', r = a.open(sid, a.all[sid] = { dir: home, trees: {} }); r.busy = true
  const asking = a.deliver(r, 'msg', 'hello')
  try {
    assert.equal(r.asks.size, 1)
    await a.call('POST', '/api/session/' + sid + '/interrupt')
    assert.equal(r.asks.size, 0); assert.equal(r.busy, false); await asking
  } finally { a.stop() }
})
