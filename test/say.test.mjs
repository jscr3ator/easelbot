import test from 'node:test'
import assert from 'node:assert/strict'
import { address, buttonIn, canvasIn, clean, isWhole, noise, partOf, pickOf, steps } from '../public/say.js'
const home = { home: true, boards: ['Tea shop', 'Weather app', 'Tea club website', 'Portfolio'] }, on = { boards: home.boards }, site = { ...on, site: true }
const says = (words, at, want) => assert.deepEqual(steps(words, at), want, words)
test('an address is understood the way people say it', () => {
  for (const [t, u] of [['maplecafe.dev', 'https://maplecafe.dev'], ['MapleCafe.dev.', 'https://maplecafe.dev'], ['maple cafe dot dev', 'https://maplecafe.dev'], ['github.com slash easelbot', 'https://github.com/easelbot'], ['the site example.com', 'https://example.com']]) assert.equal(address(t), u)
  for (const t of ['the tea shop', 'something nice. it is so', 'file:///etc/passwd', 'localhost:4747']) assert.equal(address(t), null, t)
})
test('one breath can hold several steps, and the work keeps their own words', () => {
  says('ok visit maplecafe.dev', home, [{ a: 'visit', url: 'https://maplecafe.dev' }])
  says('Okay, visit maplecafe.dev and then redesign it to feel warmer and add a blog', home, [{ a: 'visit', url: 'https://maplecafe.dev' }, { a: 'ask', text: 'redesign it to feel warmer and add a blog' }])
  says('Open the weather app and make the title bigger', home, [{ a: 'open', n: 2 }, { a: 'ask', text: 'make the title bigger' }])
  says('Visit example.com, then scroll down and click on Pricing.', home, [{ a: 'visit', url: 'https://example.com' }, { a: 'scroll', way: 'down' }, { a: 'click', name: 'Pricing' }])
  says('make the header blue and the footer smaller', on, [{ a: 'ask', text: 'make the header blue and the footer smaller' }])
})
test('moving around never needs an AI', () => {
  for (const [t, at, a] of [['go home', on, 'home'], ['Stop.', on, 'stop'], ['undo that', on, 'undo'], ['zoom in a bit', on, 'show'], ['show me everything', on, 'show'], ['scroll down a bit more', site, 'scroll'], ['keep going', site, 'scroll'], ['go back', site, 'back'], ['go back', on, 'home'], ['close the website', site, 'close'], ['stop listening', on, 'mute'], ['new canvas', home, 'new'], ['never mind', on, 'nevermind'], ['next one', home, 'turn']]) assert.equal(steps(t, at)?.[0].a, a, t)
  assert.equal(steps('the thing at the top maybe', on), null)
})
test('a canvas is found by its number or enough of its name, never by a guess', () => {
  const b = home.boards; assert.equal(canvasIn('the second one', b), 2); assert.equal(canvasIn('number three', b), 3); assert.equal(canvasIn('my portfolio', b), 4); assert.equal(canvasIn('tea', b), 0); assert.equal(canvasIn('tea shop', b), 1); assert.equal(canvasIn('the last one', b), 4); assert.equal(canvasIn('ninth', b), 0)
})
test('thinking sounds are not a request', () => { for (const t of ['', 'Um.', 'Yeah.', 'Okay, so', 'Mm-hmm.', 'Thank you.']) assert.ok(noise(t) || !clean(t), t); assert.ok(!noise('Stop.')); assert.ok(!noise('Undo that.')) })
test('the part of a page is the one whose words were said, and unsure when two fit', () => {
  const parts = [{ tag: 'h1', text: 'Good tea' }, { tag: 'button', text: 'Buy now' }, { tag: 'button', text: 'Sign in' }, { tag: 'p', text: 'Fresh every day' }]
  assert.deepEqual(partOf('make the title bigger', parts), { part: parts[0], sure: true }); assert.deepEqual(partOf('the sign in button should be blue', parts), { part: parts[2], sure: true }); assert.equal(partOf('make the button blue', parts).sure, false); assert.equal(partOf('add a dark mode', parts), null)
})
test('your circle, your mouse and a wrong spot are understood without an AI', () => {
  for (const [t, a] of [['how is it going', 'status'], ['What stage is it on right', 'status'], ['can you see my circle', 'see'], ['do you see where my cursor is', 'see'], ['circle the title', 'point'], ['where is the buy button', 'point'], ['Wrong spot, wrong spot. I meant the dot near 24 projects', 'wrong'], ['make the view smaller', 'show'], ['move the view to the left', 'show'], ['remove my circle', 'unmark']]) assert.equal(steps(t, on)?.[0].a, a, t)
  assert.equal(steps('Wrong spot, wrong spot. I meant the dot near 24 projects', on)[0].what, 'the dot near 24 projects'); assert.equal(steps('no, not that one', on)[0].what, '')
  says('circle the title and make it blue', on, [{ a: 'point', what: 'the title' }, { a: 'ask', text: 'make it blue' }]); says('see where my cursor is right now and fix that', on, [{ a: 'ask', text: 'see where my cursor is right now and fix that' }]); says('make the title smaller', on, [{ a: 'ask', text: 'make the title smaller' }])
  for (const [t, v] of [['the second one', 2], ['Two.', 2], ['number one', 1], ['neither', 0], ['the last one', 3], ['make it blue', null]]) assert.equal(pickOf(t, 3), v, t)
  for (const t of ['make this whole page warmer', 'redesign this site', 'add dark mode']) assert.ok(isWhole(t), t); for (const t of ['make the title on this page bigger', 'make this bigger', 'the thing people press']) assert.ok(!isWhole(t), t)
})
test('only clear work starts an agent; moving, chatting and half sentences do not', () => {
  for (const [t, a] of [['move it to the right view', 'show'], ['go back to the website', 'show'], ['make it go back to the website', 'show'], ['scroll down', 'show'], ['go to the top of the page', 'show'], ['close the menu', 'shut'], ['what did you change', 'said'], ['what can you do', 'help'], ['wait no', 'nevermind'], ['take me to the footer', 'point']]) assert.equal(steps(t, on)?.[0].a, a, t)
  for (const t of ['it’s in browser control, right', 'use it here', 'i was talking to my friend', 'move it over there', 'is it good', 'work on like']) assert.equal(steps(t, on), null, t); for (const t of ['hello', 'cool nice', 'looks good']) assert.ok(noise(t), t)
  for (const t of ['the title looks ugly', 'fix this', 'remove the dot']) assert.equal(steps(t, on)[0].a, 'ask', t)
})
test('the app’s own buttons go by their names', () => {
  const l = ['More', 'Use it here', 'Hold for before', 'Done']; for (const [t, i] of [['can you use it here?', 1], ['click use it here', 1], ['press the more button', 0], ['open the menu', 0], ['I’m done', 3], ['finish', 3], ['make the title use it here', -1], ['make it bigger', -1]]) assert.equal(buttonIn(t, l), i, t)
})
