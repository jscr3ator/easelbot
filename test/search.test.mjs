import test from 'node:test'; import assert from 'node:assert/strict'
import { matchOf } from '../public/find.js'

const canvas = (over = {}) => ({ title: 'Soup website', dir: '/home/me/soup', turns: [], notes: [], ...over })
const shown = m => m && [m.where, m.before + m.match + m.after]

test('finds a canvas by its title, without a chat line to show', () => {
  const m = matchOf(canvas(), 'soup'); assert.equal(m.title, true); assert.equal(m.where, null)
})

test('finds a canvas by what was asked and shows that line', () => {
  const b = canvas({ title: 'Untitled', turns: [{ text: 'Make a page with a red\nbanner at the top', reply: 'Done.' }] })
  assert.deepEqual(shown(matchOf(b, 'banner')), ['asked', 'banner at the top'])
  assert.equal(matchOf(b, 'red banner'), null, 'a search does not join two lines')
})

test('finds a canvas by what was answered and shows the matching line of the answer', () => {
  const b = canvas({ title: 'Recipes', turns: [{ text: 'Write a recipe', reply: 'Here it is.\nUse two eggs and a pinch of salt.\nEnjoy.' }] })
  const m = matchOf(b, 'pinch'); assert.equal(m.where, 'answered'); assert.equal(m.title, false); assert.equal(m.before + m.match + m.after, 'Use two eggs and a pinch of salt.')
  assert.equal(m.match, 'pinch')
})

test('the newest matching chat line wins over older ones', () => {
  const b = canvas({ turns: [{ text: 'old: add a footer', reply: 'Added the footer.' }, { text: 'now: add a footer too', reply: 'Footer is in.' }] })
  const m = matchOf(b, 'footer'); assert.equal(m.where, 'answered'); assert.equal(m.before + m.match + m.after, 'Footer is in.')
  const n = matchOf(canvas({ turns: [{ text: 'add a footer', reply: 'Done' }, { text: 'move the footer', reply: 'ok' }] }), 'footer'); assert.equal(n.where, 'asked'); assert.equal(n.before + n.match + n.after, 'move the footer')
})

test('matches are not case sensitive, and keep the original letters in the line', () => {
  const b = canvas({ turns: [{ text: 'Add a Login Form', reply: '' }] }), m = matchOf(b, 'LOGIN form')
  assert.equal(m.where, 'asked'); assert.equal(m.match, 'Login Form')
})

test('a long line is cut short around the match, with dots at the cut', () => {
  const long = 'a'.repeat(300) + ' needle ' + 'b'.repeat(300), m = matchOf(canvas({ turns: [{ text: '', reply: long }] }), 'needle')
  assert.equal(m.match, 'needle'); assert.ok(m.before.startsWith('…') && m.before.length <= 75); assert.ok(m.after.endsWith('…') && m.after.length <= 95)
})

test('your notes are searched too, after the chat', () => {
  const b = canvas({ turns: [{ text: 'hi', reply: 'hello' }], notes: [{ text: 'make the logo bigger' }] })
  const m = matchOf(b, 'logo'); assert.equal(m.where, 'note'); assert.equal(m.match, 'logo')
})

test('no match and an empty search give nothing', () => {
  const b = canvas({ turns: [{ text: 'a', reply: 'b' }] })
  assert.equal(matchOf(b, 'zebra'), null); assert.equal(matchOf(b, '   '), null); assert.equal(matchOf(b, ''), null)
})

test('a canvas with no chat yet still matches on its title', () => {
  assert.equal(matchOf({ title: 'Empty', dir: '/x', turns: undefined, notes: undefined }, 'empty').title, true)
})
