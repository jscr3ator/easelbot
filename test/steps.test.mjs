// The small cards that show what an agent uses right now.
import test from 'node:test'; import assert from 'node:assert/strict'
import { gotOf, stepOf } from '../public/now.js'; import { action } from '../server/visual.mjs'
const app = more => ({ id: 'a', title: 'Asked Grep', card: { kind: 'tool', appName: 'Grep', act: 'Search GitHub', state: 'ok', ask: [['Query', 'drizzle(']], ...more } })
test('a step shows the app, the question and what came back', () => {
  const s = stepOf(app({ view: [{ is: 'doc', text: 'Repository: a/one\nPath: x.ts\nRepository: b/two\nRepository: a/one' }] })); assert.deepEqual([s.app, s.ask, s.got], ['Grep', 'drizzle(', ['a/one', 'b/two']])
})
test('nothing is shown as an answer while an app is still working or has failed', () => { for (const state of ['busy', 'failed']) assert.deepEqual(gotOf({ state, out: 'half an answer', view: [] }), []) })
test('links show their titles, and an odd answer never breaks a card', () => {
  assert.deepEqual(gotOf({ state: 'ok', view: [{ is: 'links', items: [{ title: 'Why I **switched**', url: 'https://x.dev' }, {}] }] })[0], 'Why I switched'); assert.deepEqual(gotOf({ state: 'ok' }), []); assert.equal(stepOf({ id: 'b', title: 'x', card: { kind: 'odd', state: 'ok' } }).sort, 'Steps')
})
test('a tool name reads like words', () => { assert.equal(action('searchGitHub', 'grep'), 'Search GitHub'); assert.equal(action('web_search_exa', 'exa'), 'Web search') })
test('a tool with nothing asked still gives a card', () => assert.equal(stepOf({ id: 'c', title: 'Listed', card: { kind: 'tool', appName: 'Exa', act: 'List', state: 'busy' } }).ask, ''))
