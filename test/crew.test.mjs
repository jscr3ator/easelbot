import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Crew, Looks } from '../server/crew.mjs'
import { looks } from '../public/looks.js'
import { crewDefaults, pick } from '../public/roster.js'
import { lookOf, most, number, parts, face as _ } from '../public/face.js'
const home = () => mkdtempSync(join(tmpdir(), 'easelbot-crew-')), who = t => pick(t, crewDefaults).agent.id
test('a request goes to whoever fits its words, and says why', () => {
  for (const [t, id] of [['A website for a bakery', 'designer'], ['Build a landing page for my app', 'designer'], ['make the headline bigger', 'designer'], ['Fix the crash when I click save', 'builder'], ['a todo app for my family', 'builder'], ['Which laptop is best for students?', 'researcher'], ['Check if it works on phones', 'checker'], ['Try to break this page and tell me what is wrong with it', 'checker'], ['How much does a trip to Lisbon cost?', 'researcher'], ['Is oat milk healthier than cow milk?', 'researcher'], ['A small app to split a dinner bill between friends', 'builder'], ['Make a page that shows our menu', 'designer']]) assert.equal(who(t), id, t)
  assert.equal(pick('A website for a bakery', crewDefaults).why, 'website'); assert.deepEqual([pick('hello', crewDefaults).agent.id, pick('hello', crewDefaults).why], ['builder', ''])
  const notes = '\n\nWhich is best? Sources, reviews, prices, compare and research.'; assert.equal(who('Make a working first version of this idea. These are my notes.' + notes), 'builder'); assert.equal(who('A website for a bakery' + notes), 'designer'); assert.equal(who('Go through this' + notes), 'researcher')
  assert.equal(pick('go on', crewDefaults, 'designer').agent.id, 'designer'); assert.equal(pick('an appendix', crewDefaults).why, ''); assert.equal(pick('website', crewDefaults.map(a => a.id === 'designer' ? { ...a, off: true } : a)).agent.id, 'builder')
  assert.equal(pick('c++ (fast) [x', [{ id: 'a', good: 'c++, (fast), [x' }]).agent.id, 'a')
})
test('agents can be changed, added, removed, put back, and are kept', () => {
  const h = home(), c = new Crew(h); let told = 0; c.changed = () => told++; const a = c.put({ id: 'designer', name: 'Mina', rules: 'Only green.' }); assert.equal(a.job, 'How it looks and moves')
  const n = c.put({ name: 'Writer', good: 'story, poem', look: 12, model: { id: 'm', providerID: 'p', key: 'secret' }, think: 'high' }); assert.match(n.id, /^[0-9a-f]{12}$/); assert.deepEqual(n.model, { id: 'm', providerID: 'p' })
  assert.throws(() => c.put({ name: 'writer' }), /already/); assert.throws(() => c.put({ name: ' ' }), /empty/); assert.throws(() => c.put({ id: n.id, rules: 'x'.repeat(9000) }), /too long/); assert.equal(c.get(n.id).rules, '')
  const again = new Crew(h); assert.equal(again.get('designer').name, 'Mina'); assert.equal(again.get(n.id).own, true); again.reset('designer'); assert.equal(again.get('designer').name, 'Designer'); again.drop(n.id); assert.throws(() => again.drop(n.id), /gone/); assert.throws(() => again.reset(n.id)); assert.ok(told >= 2)
  for (const id of ['builder', 'researcher', 'checker']) again.put({ id, off: true }); assert.throws(() => again.put({ id: 'designer', off: true }), /at least one/); assert.throws(() => again.drop('designer'), /at least one/); again.drop('builder'); again.reset(); assert.equal(again.list.length, 4)
})
test('who is asked for by name or by hand is the one who comes', () => {
  const c = new Crew(home()); assert.equal(c.choose(undefined, 'website'), null); assert.equal(c.choose('auto', 'website').agent.id, 'designer'); assert.deepEqual([c.choose('checker', 'website').agent.id, c.choose('checker', 'x').why], ['checker', null]); assert.throws(() => c.choose('nobody', 'x'), /not there/); assert.equal(c.named(' DESIGNER ').id, 'designer'); assert.equal(c.named(''), undefined)
  assert.match(c.words(c.get('builder')), /You work as “Builder”: Makes things work/); c.put({ id: 'builder', off: true }); assert.equal(c.named('Builder'), undefined); assert.throws(() => c.choose('builder', 'x')); assert.ok(!c.roster().includes('Builder'))
})
test('a damaged list starts new and the old one is set aside', () => { const h = home(), f = join(h, 'crew.json'); writeFileSync(f, '{"agents":[{"na'); const say = console.error; console.error = () => {}; try { assert.equal(new Crew(h).list.length, 4) } finally { console.error = say } assert.equal(readFileSync(f + '.damaged', 'utf8'), '{"agents":[{"na') })
test('a face is always the same for the same agent, and every number is one', () => { for (let i = 0; i < most; i++) assert.equal(number(parts(i)), i); assert.equal(lookOf({ id: 'abc' }), lookOf({ id: 'abc', name: 'x' })); assert.equal(new Set(crewDefaults.map(lookOf)).size, 4); assert.equal(lookOf({ look: 5 }), 5) })

test('your own looks are kept, checked, and turned into words for the agent', () => {
  const h = home(), l = new Looks(h); assert.equal(l.words(''), ''); assert.throws(() => l.words('no-such-look'), /not there any more/)
  for (const g of looks) assert.ok(l.words(g.id).includes(g.name), g.id)
  assert.throws(() => l.put({ name: 'Bare', tones: ['#ffffff'], how: 'x' }), /two colours/); assert.throws(() => l.put({ name: 'Trick', tones: ['url(x)', 'red'], how: 'x' }), /two colours/)
  l.put({ name: 'My shop', feel: 'warm', tones: ['#ffffff', '#112233'], how: 'Big round letters.' }); const mine = l.list[0]; assert.match(mine.id, /^own-[0-9a-f]{12}$/); assert.match(l.words(mine.id), /My shop.*Big round letters/s)
  l.put({ ...mine, name: 'My other shop' }); assert.equal(l.list.length, 1); assert.equal(new Looks(h).list[0].name, 'My other shop'); if (process.platform !== 'win32') assert.equal(statSync(join(h, 'looks.json')).mode & 0o777, 0o600)
  l.drop(mine.id); assert.equal(l.list.length, 0); assert.throws(() => l.drop(mine.id), /already gone/)
})

test('an agent you changed keeps your change and still gets better with updates', () => {
  const h = home(), c = new Crew(h); c.put({ id: 'checker', name: 'Nora' }); const kept = JSON.parse(readFileSync(join(h, 'crew.json'), 'utf8')).agents; assert.deepEqual(kept.find(a => a.id === 'checker'), { id: 'checker', name: 'Nora' }); assert.deepEqual(kept.find(a => a.id === 'builder'), { id: 'builder' })
  const again = new Crew(h); assert.equal(again.get('checker').name, 'Nora'); assert.equal(again.get('checker').good, crewDefaults.find(a => a.id === 'checker').good); c.put({ id: 'checker', off: true }); assert.equal(new Crew(h).get('checker').off, true); c.put({ id: 'checker', job: '' }); assert.equal(new Crew(h).get('checker').job, '')
})
