import test from 'node:test'
import assert from 'node:assert/strict'
import { openingDay, monthDays, projectsByDay, weekStart } from '../public/views/calendar.js'
import { context, main } from './sample.mjs'

test('week starts follow browser locale with Monday fallback', () => {
  assert.equal(weekStart('en-US'), 0)
  assert.equal(weekStart('en-GB'), 1)
  assert.equal(weekStart(''), 1)
  const days = monthDays(new Date(2024, 1, 12), 1)
  assert.equal(days[0].column, 4)
  assert.equal(days.length, 29)
})
test('count one project per day and carry a request across midnight', () => {
  const start = new Date(2025, 11, 31, 23, 59)
  const b = { ...main, turns: [{ id: 'a', at: +start, text: 'Make a pot' }],
    frames: ['first', 'second'].map((shot, i) => ({ at: +start + 90000 + i, turn: 'a', shot })) }
  const days = projectsByDay(context(b), new Date(2026, 0, 15))
  assert.equal(days.size, 1)
  const projects = [...days.values()][0]
  assert.equal(projects.size, 1)
  assert.deepEqual(projects.get(b.id).asks, ['Make a pot'])
  assert.deepEqual(projects.get(b.id).shots, ['second', 'first'])
  assert.equal(projectsByDay(context(b), new Date(2026, 1, 1)).size, 0)
})

test('open on the most recent work across months, or today when quiet', () => {
  const now = new Date(2026, 0, 3, 12)
  const last = new Date(2025, 11, 30)
  const board = at => ({ turns: [{ id: 'a', at, text: 'Draw' }] })
  assert.equal(+openingDay({ list: [board(+last), board(+last - 1000)] }, now), +last)
  assert.equal(openingDay({ list: [board(+now - 1000)] }, now), now)
  assert.equal(openingDay({ list: [] }, now), now)
})

test('days with work count distinct projects even without pictures', () => {
  const day = new Date(2026, 4, 30)
  const list = Array.from({length:4}, (_,i) => ({id:String(i), turns:[{id:'ask',at:+day,text:'Hello'}]}))
  assert.equal([...projectsByDay({list},day).values()][0].size,4)
  const dates = monthDays(day,0)
  assert.equal(Math.ceil((dates[0].column - 1 + dates.length)/7),6)
})
