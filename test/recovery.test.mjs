import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { Boards } from '../server/boards.mjs'
import { Setup } from '../server/setup.mjs'
import { People } from '../server/people.mjs'
import { Far } from '../server/far.mjs'

function temp(t) {
  const home = mkdtempSync(join(tmpdir(), 'té 🍵 '))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }))
  return home
}
async function start(home) {
  const env = { HOME: home, USERPROFILE: home, PATH: join(home, 'bin'), SystemRoot: process.env.SystemRoot, EASELBOT_HOME: home, EASELBOT_BROWSER: process.execPath, EASELBOT_RELAY: '', PORT: '0' }
  const c = spawn(process.execPath, ['server/index.mjs'], { env }), end = once(c, 'close')
  let out = '', err = ''
  c.stdout.on('data', d => { out += d }); c.stderr.on('data', d => { err += d })
  const stop = async () => { if (c.exitCode === null && !c.signalCode) c.kill(); await end }
  for (let i = 0; i < 300 && c.exitCode === null && !out.includes('is ready'); i++) await wait(20)
  const m = out.match(/localhost:(\d+)\/#(\w+)/)
  if (!m) await stop()
  const base = m && 'http://127.0.0.1:' + m[1], headers = m && { authorization: 'Bearer ' + m[2] }
  return { c, base, headers, stop, err: () => err, api: (path, data) => fetch(base + '/api/' + path, { headers, ...(data && { method: 'PUT', body: JSON.stringify(data) }) }) }
}

test('a failed background save keeps the last good file and retries', async t => {
  const home = temp(t), file = join(home, 'canvases.json'), old = '{"boards":[],"folders":[]}'
  writeFileSync(file, old); mkdirSync(file + '.tmp')
  const s = await start(home), folders = [{ id: 'a', name: 'Tea' }]
  try {
    assert.ok((await s.api('folders', { folders })).ok)
    for (let i = 0; i < 100 && !s.err(); i++) await wait(25)
    assert.match(s.err(), /save/i); assert.equal(readFileSync(file, 'utf8'), old)
    assert.deepEqual((await (await s.api('state')).json()).folders, folders)
    rmSync(file + '.tmp', { recursive: true })
    for (let i = 0; i < 150 && readFileSync(file, 'utf8') === old; i++) await wait(25)
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).folders, folders)
  } finally { await s.stop() }
})

test('a big paste gets an explanation and a split emoji arrives intact', async t => {
  const s = await start(temp(t))
  try {
    const r = await s.api('folders', { folders: [{ name: 'ا'.repeat(550000) }] })
    assert.equal(r.status, 413); assert.match((await r.json()).error, /large/)
    const data = Buffer.from(JSON.stringify({ folders: [{ id: 'a', name: '🍵 شاي' }] })), at = data.indexOf('🍵') + 1
    await new Promise((ok, no) => {
      const q = request(s.base + '/api/folders', { method: 'PUT', headers: s.headers }, r => { r.resume(); r.on('end', ok) })
      q.on('error', no); q.write(data.subarray(0, at)); q.end(data.subarray(at))
    })
    assert.equal((await (await s.api('state')).json()).folders[0].name, '🍵 شاي')
  } finally { await s.stop() }
})

test('old canvases without notes or folders still open', t => {
  const home = temp(t), b = { id: 'a', dir: home, title: 'Tea', turns: [], frames: [] }
  writeFileSync(join(home, 'canvases.json'), JSON.stringify({ boards: [b] }))
  const x = new Boards({ home })
  assert.equal(x.get('a').title, 'Tea'); assert.deepEqual(x.get('a').notes, []); assert.deepEqual(x.folders, [])
})

for (const [file, open] of Object.entries({
  canvases: home => new Boards({ home }).all(), setup: home => new Setup({ home }).d.programs,
  people: home => new People(home).all(), far: home => new Far({ home, handle: () => () => {}, live: () => () => {} }).about.on
})) test('half-written ' + file + '.json is kept separately', t => {
  const home = temp(t), path = join(home, file + '.json')
  writeFileSync(path, '{"partial":'); t.mock.method(console, 'error', () => {})
  assert.deepEqual(open(home), file === 'far' ? false : [])
  assert.equal(readFileSync(path + '.damaged', 'utf8'), '{"partial":')
})

test('a broken OpenCode does not prevent using Codex', { skip: process.platform === 'win32' }, async t => {
  const home = temp(t)
  mkdirSync(join(home, 'bin'))
  writeFileSync(join(home, 'bin', 'opencode'), '#!/bin/sh\nexit 2\n', { mode: 0o755 })
  writeFileSync(join(home, 'bin', 'codex'), `#!/bin/sh\nexec "${process.execPath}" "${process.cwd()}/test/flow-agent.mjs"\n`, { mode: 0o755 })
  const s = await start(home)
  try {
    assert.ok(s.base, s.err())
    assert.equal((await (await s.api('models')).json()).defaultModel.providerID, 'codex-cli')
  } finally { await s.stop() }
})

test('invalid lists in otherwise readable files cannot break startup or sharing', async t => {
  const home = temp(t)
  for (const [file, d] of Object.entries({ canvases: { boards: null }, setup: { programs: null }, people: { list: {} } })) writeFileSync(join(home, file + '.json'), JSON.stringify(d))
  const s = await start(home)
  try {
    assert.ok(s.base, s.err())
    assert.deepEqual((await (await s.api('people')).json()).people, [])
    assert.equal((await (await s.api('state')).json()).me.app.damaged.length, 3)
  } finally { await s.stop() }
})

test('a failed first write leaving an empty access file can be retried', async t => {
  const home = temp(t)
  writeFileSync(join(home, 'access-key'), '')
  const s = await start(home)
  try { assert.ok(s.base, s.err()); assert.ok((await s.api('state')).ok) } finally { await s.stop() }
})

test('a damaged program entry cannot block startup', async t => {
  const home = temp(t)
  writeFileSync(join(home, 'setup.json'), '{"programs":[{}]}')
  const s = await start(home)
  try { assert.ok(s.base, s.err()); assert.deepEqual((await (await s.api('state')).json()).me.app.damaged, ['setup.json.damaged']) } finally { await s.stop() }
})

test('a read-only home gives an actionable error', { skip: !process.getuid?.() }, async t => {
  const home = temp(t); chmodSync(home, 0o555)
  try {
    const s = await start(home)
    try { assert.equal(s.base, null); assert.match(s.err(), /permissions and free space/) } finally { await s.stop() }
  } finally { chmodSync(home, 0o755) }
})

