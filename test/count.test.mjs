// How many people there are: once a day, without saying who.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { news, ups } from '../relay/count.mjs'
import { Count, counts } from '../server/count.mjs'
import './cloud-stand-in.mjs'
const at = s => Date.parse(s + 'T12:00:00Z')
test('one day counts once, and a new week, month or first time is only counted then', () => {
  assert.deepEqual(news('', at('2026-12-24')), { today: '2026-12-24', first: true, week: true, month: true }); assert.equal(news('2026-12-24', at('2026-12-24')), null)
  assert.deepEqual(news('2026-12-24', at('2026-12-27')), { today: '2026-12-27', first: false, week: false, month: false }) // Thursday and Sunday
  assert.deepEqual(news('2026-12-27', at('2026-12-28')), { today: '2026-12-28', first: false, week: true, month: false }) // Monday
  assert.deepEqual(news('2026-12-31', at('2027-01-01')), { today: '2027-01-01', first: false, week: false, month: true })
})
test('it says nothing about who, and only says it once a day', async () => {
  const home = mkdtempSync(join(tmpdir(), 'count-')), sent = []; let on = true, ok = true; try {
    const c = new Count({ home, site: 'https://x.example', version: '1.2.3', allowed: () => on, send: async (u, o) => { sent.push([u, JSON.parse(o.body)]); return { ok } } })
    ok = false; assert.equal(await c.say(at('2026-12-24')), false); ok = true; assert.equal(await c.say(at('2026-12-24')), true); assert.equal(await c.say(at('2026-12-24')), false); assert.equal(sent.length, 2)
    assert.equal(sent[1][0], 'https://x.example/count'); assert.deepEqual(Object.keys(sent[1][1]).sort(), ['first', 'month', 'on', 'version', 'week']); assert.deepEqual(JSON.parse(readFileSync(join(home, 'count.json'), 'utf8')), { last: '2026-12-24' })
    on = false; assert.equal(await c.say(at('2026-12-30')), false); assert.equal(sent.length, 2)
  } finally { rmSync(home, { recursive: true, force: true }) }
})
test('only the downloaded app counts, never a test, a copy from the source or someone who asked not to', () => {
  const app = { EASELBOT_DESKTOP: '1' }; assert.equal(counts(app), true); assert.equal(counts({}), false); for (const x of [{ EASELBOT_TEST: '1' }, { CI: 'true' }, { EASELBOT_RELAY: '' }, { DO_NOT_TRACK: '1' }]) assert.equal(counts({ ...app, ...x }), false)
})
test('the website adds up what looks right and refuses the rest', async () => {
  const { default: w } = await import('../relay/cloudflare/worker.mjs'), rows = [], free = { limit: async () => ({ success: true }) }, env = { NEW: free, COUNTS: { prepare: () => ({ bind: (...x) => x }), batch: async l => rows.push(...l) } }
  const say = (body, more = {}, e = env, method = 'POST') => { const s = typeof body === 'string' ? body : JSON.stringify(body); return w.fetch(new Request('https://easelbot.com/count', { method, ...(method === 'POST' && { body: s, headers: { 'content-length': String(s.length), ...more } }) }), e).then(r => r.status) }
  assert.equal(await say({ on: 'linux', version: '0.2.4', first: true, week: true, month: true }), 204); const d = new Date().toISOString().slice(0, 10), what = rows.map(r => r.join(' '))
  for (const x of [d + ' used', d + ' used on linux', d + ' version 0.2.4', d + ' new', 'ever new', d.slice(0, 7) + ' used']) assert.ok(what.includes(x), x); assert.ok(what.some(x => x.startsWith('week ')))
  rows.length = 0; assert.equal(await say({ on: 'android', version: "1'; drop", first: 'yes' }), 204); assert.deepEqual(rows.map(r => r[1]), ['used', 'used on android'])
  assert.equal(await say({ on: 'toaster' }), 400); assert.equal(await say('nonsense'), 400); assert.equal(await say('null'), 400); assert.equal(await say('x'.repeat(301)), 413); assert.equal(await say({ on: 'mac' }, { origin: 'https://evil.example' }), 403)
  assert.equal(await say({ on: 'mac' }, {}, { ...env, NEW: { limit: async () => ({ success: false }) } }), 429); assert.equal(await say({ on: 'mac' }, {}, { NEW: free }), 404); assert.equal(await say('', {}, env, 'GET'), 404); assert.equal(ups(null), null)
  assert.equal(await w.fetch(new Request('https://easelbot.com/count', { method: 'POST', body: '{"on":"mac"}' }), env).then(r => r.status), 413, 'a length has to be named')
})
test('made up versions can not fill the table, and what is there keeps counting', async () => {
  const { DatabaseSync } = await import('node:sqlite'), db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE people (day TEXT NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, what))')
  const { default: w } = await import('../relay/cloudflare/worker.mjs'), env = { NEW: { limit: async () => ({ success: true }) }, COUNTS: { prepare: q => ({ bind: (...x) => () => db.prepare(q).run(...x) }), batch: async l => l.forEach(f => f()) } }
  const say = version => { const body = JSON.stringify({ on: 'linux', version }); return w.fetch(new Request('https://easelbot.com/count', { method: 'POST', body, headers: { 'content-length': String(body.length) } }), env) }
  for (let i = 0; i < 200; i++) assert.equal((await say(`9.9.${i}`)).status, 204); await say('9.9.3'); assert.equal(db.prepare('SELECT COUNT(*) c FROM people').get().c, 80); assert.equal(db.prepare("SELECT n FROM people WHERE what = 'used'").get().n, 201); assert.equal(db.prepare("SELECT n FROM people WHERE what = 'version 9.9.3'").get().n, 2)
})
