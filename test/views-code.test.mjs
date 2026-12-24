import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, pairs } from '../public/views/code.js'
import { main, boards } from './sample.mjs'
import { filesOf } from '../public/now.js'

function verify(old, text) {
  const rows = compare(old, text)
  for (const [side, expected] of [['left', old], ['right', text]]) {
    const data = rows.filter(r => r[side])
    assert.equal(data.map(r => r.text).join(''), expected || '')
    assert.ok(data.every((r,i) => r[side] === i+1))
    assert.deepEqual([...pairs(rows)].map(p => p[side === 'left' ? 0 : 1]).filter(Boolean), data)
  }
  return rows
}
test('exact lines for writes, edits, deletions and newline changes', () => {
  for (const f of filesOf(main, boards)) for (const {card} of f.steps) verify(card.old, card.text)
  verify('a\nb\n', '')
  verify('a\r\n\nb','a\n\nb\n')
  const rows = verify('A\nB\nC\nB\nD\n','B\nC\nA\nB\nE\n')
  assert.equal(rows.filter(r => r.left && r.right).length, 3)
})
test('large changes preserve both versions', () => {
  const lines = Array.from({length:5000}, (_, i) => i + '\n')
  verify(lines.join(''), lines.map((l,i) => i%3 ? 'changed ' + l : l).join(''))
})
