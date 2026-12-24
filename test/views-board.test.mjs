import test from 'node:test'
import assert from 'node:assert/strict'
import { columns } from '../public/views/board.js'
import { main, context, all } from './sample.mjs'

test('projects, live work and helper destinations', () => {
  const data = columns(context(null))
  assert.equal(data.you[0].board, main.team[2].board)
  assert.equal(data.you[0].project, main.title)
  assert.ok(data.now.some(t => t.line === main.live.line))
  assert.ok(data.done.some(t => t.project === all[1].title))
  assert.equal(data.done[0].title, main.team[1].name)
  assert.equal(columns(context(main)).next[0].project, '')
  assert.deepEqual(columns(context(all.at(-1))), { next: [], now: [], you: [], done: [] })
})
test('notes keep their keys as they move and sort by time', () => {
  const b = { ...main, team: [], notes: Array.from({length: 20}, (_, i) =>
    ({ id: 'note' + i, text: String(i), at: Date.now() + i, status: 'queued' })) }
  const before = columns(context(b))
  b.notes.forEach(n => n.status = 'done')
  const after = columns(context(b))
  assert.equal(before.next.at(-1).key, after.done[0].key)
  assert.equal(after.done[11].title, '8')
})

test('a helper loses its progress bar when the card finishes', () => {
  const x = context(main), helper = main.team[0], board = x.boards.get(helper.board)
  const plan = [{ text: 'Draw', state: 'done' }, { text: 'Paint', state: 'now' }]
  x.boards = new Map(x.boards).set(board.id, { ...board, turns: [{ ...board.turns[0], plan }] })
  const current = columns(x).now.find(t => t.id === helper.id)
  assert.equal(current.progress, 0.5)
  x.list = [{ ...main, team: [{ ...helper, state: 'in' }] }]
  assert.equal(columns(x).done.find(t => t.key === current.key).progress, null)
})

test('failed and stopped requests keep their agent and never finish a plan', () => {
  const who = { id:'a', name:'Jo', look:11 }
  for (const status of ['failed','stopped']) {
    const turn = { ...main.turns[1], who }
    const data = columns(context({...main, turns:[turn], status, live:null, team:[], notes:[]}))
    assert.equal(data.done.length,0)
    assert.equal(data.you[0].actor,who)
    assert.equal(data.you[0].line,status==='failed' ? 'Could not finish' : 'Stopped')
  }
})
