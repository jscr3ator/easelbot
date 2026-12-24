import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { every, files, fit } from '../public/views/all.js'
import { agentsOf, momentsOf, sheetIn, tasksOf, filesOf } from '../public/now.js'
import { main, all, boards, context } from './sample.mjs'

test('every view in the menu has its two files, its hint and opens somewhere', () => {
  for (const f of files) assert.ok(existsSync(new URL('../public/' + f, import.meta.url)), f)
  assert.equal(new Set(every.map(v => v.id)).size, every.length); for (const v of every) assert.ok(v.name && v.hint && ['one', 'all', 'both'].includes(v.scope), v.id)
  assert.ok(fit(true).flatMap(g => g.list).length >= 10); assert.ok(fit(false).flatMap(g => g.list).length >= 7)
})
test('views never put words from an agent or a website in as page code', () => {
  for (const f of [...files.filter(f => f.endsWith('.js')), 'views.js', 'team.js', 'now.js']) assert.doesNotMatch(readFileSync(new URL('../public/' + f, import.meta.url), 'utf8'), /(inner|outer)HTML\s*\+?=[^=]|insertAdjacentHTML|document\.write|\beval\(|new Function/, f)
})
test('views on the website version and the pack are the same list', () => { for (const f of ['../relay/page.mjs', '../server/index.mjs']) assert.match(readFileSync(new URL(f, import.meta.url), 'utf8'), /views\/all\.js/) })
test('steps, tasks and files are told in plain words, never as a raw object', () => {
  for (const b of all) { const m = momentsOf(b, boards), t = tasksOf(b, boards); assert.doesNotMatch(JSON.stringify([m.map(x => x.title), t.map(x => x.title)]), /\[object|undefined|\*\*/); filesOf(b, boards) }
  assert.ok(momentsOf(main, boards).length > 5); assert.ok(context(main).b)
})
test('a canvas that was stopped is not shown as finished', () => { const state = status => agentsOf({ ...main, status, live: null, asks: [] }, boards)[0].state; assert.notEqual(state('stopped'), state('idle')) })
test('without a picture, views show what a program printed or a document, never code', () => {
  assert.equal(sheetIn({ kind: 'run', command: 'python3 bill.py', out: 'Total: 12' }).text, 'Total: 12'); assert.equal(sheetIn({ kind: 'file', op: 'write', path: 'notes.md', text: '# Hi' }).name, 'notes.md')
  for (const c of [{ kind: 'file', op: 'write', path: 'bill.py', text: 'import x' }, { kind: 'run', command: 'ls -la', out: 'total 0' }, { kind: 'file', op: 'read', path: 'a.md', text: 'x' }, null]) assert.equal(sheetIn(c), null)
})
test('a note shows the newest picture of its screen, and none when that screen is gone', () => { const b = { ...main, frames: [{ id: 'screen', shot: 'newest', past: [] }], notes: [{ id: 'n', text: 'Warmer', status: 'done', frame: 'screen' }, { id: 'm', text: 'Old', status: 'done', frame: 'gone' }] }, t = tasksOf(b, boards).filter(x => x.note); assert.deepEqual(t.map(x => x.shot), ['newest', null]) })
