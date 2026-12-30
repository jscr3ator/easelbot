// Google allows other apps to show Antigravity, but not that several people use one account. So a friend's request must never reach it, whichever way it takes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Programs, Speaker, speakers } from '../server/agents.mjs'
import { Boards } from '../server/boards.mjs'
import { Crew } from '../server/crew.mjs'
import { Team } from '../server/team.mjs'
const agy = { providerID: 'acp-antigravity', id: 'default' }, other = { providerID: 'acp-gemini', id: 'default' }, mia = { id: 'a1', name: 'Mia' }, me = { id: 'owner', name: 'Owner' }, no = { status: 403, message: /^Antigravity may only be used by the person whose account it is/ }
const make = t => {
  const home = mkdtempSync(join(tmpdir(), 'alone-')), sent = []; let n = 0; const oc = { call: async (m, p, b) => { if (p.endsWith('/prompt')) sent.push(b); return p === '/api/session' ? { data: { id: 'ses' + ++n } } : p.endsWith('/prompt') ? { data: { id: 'msg' + ++n } } : p.endsWith('/active') ? { data: {} } : null } }
  const s = new Boards({ home, oc, emit() {} }); s.capture = async () => {}; s.programs = new Programs({ home, emit() {} }); s.crew = new Crew(home); s.team = new Team(s); t.after(() => { clearTimeout(s.saver); rmSync(home, { recursive: true, force: true }) }); return { s, sent }
}
test('only programs that ask for it are kept to their owner', () => { assert.deepEqual(speakers.filter(s => s.alone).map(s => s.id), ['antigravity']); assert.deepEqual(speakers.find(s => s.id === 'antigravity').args, ['acp']) })
test('a friend can not ask Antigravity with a message, a waiting message or a note, and nothing is left behind', async t => {
  const { s, sent } = make(t), b = await s.create({ text: 'x', model: agy }), had = sent.length, turns = b.turns.length; b.frames.push({ id: 'one', w: 1280, h: 800 })
  for (const status of ['working', 'idle']) { b.status = status; await assert.rejects(s.prompt(b.id, 'hi', '', null, { by: mia }), no); await assert.rejects(s.later(b.id, 'hi', null, { by: mia }), no); await assert.rejects(s.note(b.id, { frame: 'one', text: 'hi', path: [[1, 1], [2, 2]], box: { x: 1, y: 1, w: 5, h: 5 } }, mia), no) }
  assert.deepEqual([sent.length, b.turns.length, b.notes.length, b.queue?.length || 0], [had, turns, 0, 0]); await s.prompt(b.id, 'mine', '', null, { by: me }); await s.prompt(b.id, 'also mine'); assert.equal(sent.length, had + 2)
})
test('a message that waited does not slip through after the AI was changed', async t => {
  const { s, sent } = make(t), b = await s.create({ text: 'x', model: other }); b.status = 'working'; await s.later(b.id, 'from Mia', null, { by: mia }); assert.equal(b.queue.length, 1); const had = sent.length; b.model = agy; b.status = 'idle'; await s.next(b); assert.equal(sent.length, had); assert.match(b.held, /^Antigravity may only/); assert.equal(b.queue.length, 1)
})
test('an agent or a helper that uses Antigravity is not started for a friend', async t => {
  const { s, sent } = make(t), b = await s.create({ text: 'x', model: other }); b.status = 'idle'; const who = s.crew.list[0]; who.model = agy; const had = sent.length
  await assert.rejects(s.prompt(b.id, 'hi', '', null, { by: mia, who: who.id }), no); assert.deepEqual([sent.length, b.model.providerID], [had, other.providerID])
  const part = [{ name: 'Top', task: 'x', model: agy }]; await assert.rejects(s.team.add(b, part, { by: mia }), no); b.turns.at(-1).by = mia; await assert.rejects(s.team.add(b, part), no); b.turns.at(-1).by = me; b.turns.at(-1).added = [{ text: 'and', by: mia }]; await assert.rejects(s.team.add(b, part), no); assert.equal(b.team?.length || 0, 0)
})
test('everything else can still be shared as before', async t => { const { s, sent } = make(t), b = await s.create({ text: 'x', model: other }); b.status = 'idle'; const had = sent.length; await s.prompt(b.id, 'hi', '', null, { by: mia }); assert.equal(sent.length, had + 1) })
test('pictures Antigravity keeps for itself are not shown as files of the project', () => {
  const x = new Speaker({ home: mkdtempSync(join(tmpdir(), 'alone-')), emit() {} }, speakers.find(s => s.id === 'antigravity')), read = path => x.read({ conf: {} }, { kind: 'read', title: 'Read', locations: [{ path }] })
  assert.equal(read('/home/a/.gemini/antigravity-cli/brain/44c/.system_generated/steps/14/media_0.jpg')[0], 'todo'); assert.equal(read('C:\\Users\\a\\.gemini\\antigravity-cli\\brain\\4\\media_0.jpg')[0], 'todo'); assert.deepEqual(read('/home/a/shop/media_0.jpg'), ['read', { filePath: '/home/a/shop/media_0.jpg' }])
})
