import test from 'node:test'
import assert from 'node:assert/strict'
import { byDay } from '../public/ways.js'
import { stepsOf } from '../public/views/chat.js'
test('chats are listed by day, newest first', () => {
  const now = new Date(2026, 11, 23, 12).getTime(), day = 864e5, l = [['old', 90], ['week', 4], ['now', 0], ['yes', 1], ['month', 20]].map(([id, n]) => ({ id, updated: now - n * day }))
  assert.deepEqual(byDay(l, now).map(([n, b]) => [n, b[0].id]), [['Today', 'now'], ['Yesterday', 'yes'], ['Last 7 days', 'week'], ['Last 30 days', 'month'], ['Older', 'old']])
})
test('the steps under an answer are plain words, and the same step twice is one line', () => {
  const s = (id, more) => ({ id, kind: 'file', op: 'edit', path: 'css/site.css', old: 'a', text: 'b', at: 1, state: 'ok', ...more }), l = stepsOf({ trail: [s('a'), s('b'), s('c', { kind: 'run', command: 'npm test', out: 'no', state: 'failed' })] }, '/x')
  assert.equal(l.length, 2); assert.equal(l[0].times, 2); assert.equal(l[1].failed, true); assert.doesNotMatch(l.map(x => x.say).join(), /\[object|undefined|site\.css/)
})
