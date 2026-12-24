// Inviting people: who sees what, and what stays with the owner.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { People, refuse, secretFile } from '../server/people.mjs'
const home = () => mkdtempSync(join(tmpdir(), 'easelbot-people-')), id = 'a'.repeat(16), other = 'b'.repeat(16), board = { trust: 'normal' }

test('a link works once, the key is never kept, and a new link ends the old key', () => {
  const h = home(), p = new People(h), a = p.invite({ name: ' Ada <b> ', role: 'ask' }); assert.equal(a.name, 'Ada b'); const t = p.ticket(a.id), k = p.enter(t); assert.ok(k); assert.equal(p.enter(t), null); assert.equal(p.who('Bearer ' + k).id, a.id); assert.equal(p.who('Bearer nope'), null); assert.equal(p.who(''), null)
  assert.ok(!readFileSync(join(h, 'people.json'), 'utf8').includes(k)); assert.equal(new People(h).who('Bearer ' + k).id, a.id); const k2 = p.enter(p.ticket(a.id)); assert.equal(p.who('Bearer ' + k), null); assert.ok(p.who('Bearer ' + k2)); p.remove(a.id); assert.equal(p.who('Bearer ' + k2), null)
  assert.ok(!JSON.stringify(p.all()).includes('hash')); p.invite({ name: 'Bo', role: 'king' }); assert.equal(p.list[0].role, 'watch'); assert.throws(() => p.invite({ name: 'bo' }), /already/); assert.throws(() => p.invite({ name: ' ' }), /name/)
})
test('someone who watches can look and nothing else', () => {
  const w = { role: 'watch', boards: [id] }, may = (m, p, x) => !refuse(w, m, p, { board, ...x }); assert.ok(may('GET', '/api/state')); assert.ok(may('GET', `/api/boards/${id}/file`, { at: 'index.html' })); assert.ok(!may('GET', `/api/boards/${other}/file`)); for (const x of ['prompt', 'notes', 'stop', 'items']) assert.ok(!may('POST', `/api/boards/${id}/${x}`), x); assert.ok(!may('POST', '/api/upload'))
})
test('someone who can ask still can not reach the computer, the setup or the owner’s answers', () => {
  const a = { role: 'ask', boards: null }, may = (m, p, x) => !refuse(a, m, p, { board, ...x }); for (const x of ['prompt', 'notes', 'stop', 'items']) assert.ok(may('POST', `/api/boards/${id}/${x}`, { text: 'Make it blue' }), x)
  for (const [m, p] of [['POST', '/api/boards'], ['POST', '/api/compare'], ['PUT', '/api/folders'], ['POST', '/api/network'], ['POST', '/api/ticket'], ['POST', '/api/people'], ['GET', '/api/report'], ['POST', '/api/setup/accounts'], ['POST', '/api/setup/allowed'], ['PATCH', `/api/boards/${id}`], ['DELETE', `/api/boards/${id}`], ['GET', `/api/boards/${id}/zip`], ...['asks/x', 'offers/x', 'undo', 'redo', 'git/push', 'git/diff', 'dev', 'folder', 'live', 'another', 'keep', 'capture', 'compact'].map(x => ['POST', `/api/boards/${id}/${x}`])]) assert.ok(!may(m, p), m + ' ' + p)
  assert.ok(!may('POST', `/api/boards/${id}/prompt`, { text: ' !rm -rf .' })); assert.ok(!may('POST', `/api/boards/${id}/prompt`, { text: '/deploy' })); assert.ok(!may('POST', `/api/boards/${id}/prompt`, { text: 'x', board: { trust: 'free' } })); assert.ok(!may('GET', `/api/boards/${id}/file`, { at: 'app/.env.local' })); assert.ok(secretFile('.git/config')); assert.deepEqual(People.trim('prompt', { text: 'x', goal: true, agent: 'root', attached: [1] }), { text: 'x', attached: [1] })
})
