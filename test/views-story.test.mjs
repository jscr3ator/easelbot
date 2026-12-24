import test from 'node:test'
import assert from 'node:assert/strict'
import { duration, chapters, storyOf } from '../public/views/story.js'
import { main, context, all } from './sample.mjs'

test('playback fits the time budget for short and long stories', () => {
  assert.equal(duration(1), 20000)
  assert.equal(duration(15), 36000)
  assert.equal(duration(5000), 60000)
})
test('plain descriptions, request titles and pictures persist until replaced', () => {
  const steps = storyOf(context(main))
  assert.equal(steps[0].picture, null)
  assert.ok(steps.every(s => !s.sentence.includes('[object Object]')))
  assert.equal(steps[3].sentence, 'Made the home page')
  assert.equal(steps[3].picture, steps[2].picture)
  assert.equal(steps.at(-1).chapter, main.turns[1].text)
  assert.equal(steps.at(-1).picture.shot, steps.findLast(s => s.shot).shot)
  assert.equal(chapters(steps)[0].index, 0)
  assert.deepEqual(storyOf(context(all.at(-1))), [])
})
test('long picture strips include both ends', () => {
  const strip = chapters(Array.from({ length: 160 }, (_, i) => ({ shot: String(i) })))
  assert.equal(strip.length, 12)
  assert.equal(strip.at(-1).index, 159)
})
