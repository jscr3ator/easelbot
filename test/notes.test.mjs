// Notebot’s notes: plain files in one folder, nothing lost when two write at once, and an agent’s work can be taken back.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { merge, Notes, penned, rules } from '../server/notes.mjs'
import { parse, slugOf, write } from '../public/notes.js'
const make = t => { const home = mkdtempSync(join(tmpdir(), 'easelbot-notes-')), said = [], n = new Notes({ dir: join(home, 'notebot'), emit: m => said.push(m) }); t.after(() => { n.close(); rmSync(home, { recursive: true, force: true }) }); return { n, home, said, file: id => join(home, 'notebot', id + '.md') } }
test('a page survives being written down and read again', () => {
  const text = '# Tea <b>shop</b>\n\nSell tea [Board](https://example.com/a_(b)) with [[who-drinks-tea]]\n\n## Next\n\n- One\n- Two\n\n- [ ] Call\n- [x] Buy\n\n> Good tea\n\nLinked: [[mint]], [[black-tea]]\n', p = parse(text)
  assert.equal(p.t, 'Tea <b>shop</b>'); assert.deepEqual(p.b.map(b => b.k), ['p', 'h', 'li', 'li', 'do', 'do', 'q']); assert.deepEqual(p.links, ['mint', 'black-tea']); assert.equal(write(p), text)
  assert.equal(slugOf('Café & “Crème”!'), 'cafe-creme'); assert.equal(slugOf('شاي'), 'page'); assert.deepEqual(parse('no title\n1. first\n**Bold** words').b.map(b => [b.k, b.x]), [['p', 'no title'], ['ol', 'first'], ['p', '**Bold** words']])
})
test('two writers in one page: what you wrote stays, what the other added is kept', () => {
  assert.equal(merge('# A\n\none\n', '# A\n\none more\n', '# A\n\none\n\ntwo\n'), '# A\n\none more\n\ntwo\n'); assert.equal(merge('a', 'a', 'b'), 'b'); assert.equal(merge('a', 'b', 'a'), 'b')
  assert.equal(merge('# A\n', '# A\n\nmine\n\nLinked: [[x]]\n', '# A\n\ntheirs\n'), '# A\n\ntheirs\n\nmine\n\nLinked: [[x]]\n')
  assert.equal(merge('# A\n\none\n\ntwo\n\nthree\n', '# A\n\none\n\ntwo\n\nthree mine\n', '# A\n\none\n\nTWO\n\nthree\n'), '# A\n\none\n\nTWO\n\nthree mine\n')
})
test('pages are saved, renamed files are picked up, and nothing outside the folder can be reached', t => {
  const { n, home, said, file } = make(t); assert.ok(!existsSync(join(home, 'notebot'))); assert.deepEqual(n.list(), { pages: [], tossed: [] })
  n.put('tea', { text: '# Tea\n', base: '', up: '' }); assert.equal(readFileSync(file('tea'), 'utf8'), '# Tea\n'); assert.equal(n.list().pages[0].up, ''); assert.equal(said.at(-1).pages[0].id, 'tea')
  for (const id of ['../x', '..', 'a/b', '.notebot', 'A', '', 'x'.repeat(99)]) assert.throws(() => n.put(id, { text: 'x' }), /not a page/); assert.throws(() => n.put('big', { text: 'x'.repeat(300001) }), /too long/)
  writeFileSync(join(home, 'secret'), 'key'); symlinkSync(join(home, 'secret'), file('peek')); assert.ok(!n.list().pages.some(p => p.id === 'peek'))
  writeFileSync(file('My Big Idea'), '# My Big Idea\n'); const old = Date.now() / 1000 - 60; utimesSync(file('My Big Idea'), old, old); assert.ok(n.list().pages.some(p => p.id === 'my-big-idea')); assert.ok(existsSync(file('my-big-idea')))
  n.drop('tea'); assert.ok(!existsSync(file('tea'))); assert.deepEqual(n.tossed().map(x => [x.id, x.t]), [['tea', 'Tea']]); n.put('tea', { text: '# Tea two\n' }); assert.equal(n.back('tea').id, 'tea-2'); assert.equal(readFileSync(file('tea-2'), 'utf8'), '# Tea\n'); assert.deepEqual(n.tossed(), []); for (const id of ['../secret', 'nothing']) assert.throws(() => n.back(id)); assert.ok(rules('tea').includes('tea.md'))
})
test('undo takes back what an agent did and leaves your own changes', async t => {
  const { n, file } = make(t), rest = () => new Promise(r => setTimeout(r, 12)); n.put('tea', { text: '# Tea\n' }); n.put('mint', { text: '# Mint\n' }); await rest(); n.begin('b1', Date.now()); await rest()
  writeFileSync(file('tea'), '# Tea\n\nadded\n'); writeFileSync(file('mint'), '# Mint\n\nadded\n'); writeFileSync(file('new'), '# New\n'); n.scan(); await rest(); n.over('b1'); await rest(); n.put('mint', { text: '# Mint\n\nadded and mine\n', base: '# Mint\n\nadded\n' })
  assert.deepEqual(n.did('b1').sort(), ['mint', 'new', 'tea']); assert.deepEqual(n.undo('b1'), { back: 2, kept: 1 }); assert.equal(readFileSync(file('tea'), 'utf8'), '# Tea\n'); assert.ok(!existsSync(file('new'))); assert.match(readFileSync(file('mint'), 'utf8'), /mine/); assert.throws(() => n.undo('b1'), /any more/)
})
test('what an agent writes waits until you keep or toss it, also after a restart', async t => {
  const { n, file, home } = make(t), rest = () => new Promise(r => setTimeout(r, 12)), page = id => n.list().pages.find(p => p.id === id); n.put('tea', { text: '# Tea\n\nmine\n', up: '' }); n.put('mint', { text: '# Mint\n', up: '' }); await rest(); n.begin('b1', Date.now(), 'tea'); await rest()
  writeFileSync(file('tea'), '# Tea\n\nmine\n\nfound one\n'); writeFileSync(file('who'), '# Who\n\n[[tea]]\n'); writeFileSync(file('constructor'), '# Odd name\n'); writeFileSync(file('weak'), '# Weak\n'); n.scan(); await rest(); n.over('b1')
  assert.deepEqual(page('tea').lines, ['found one']); for (const id of ['who', 'constructor', 'weak']) assert.deepEqual([page(id).from, page(id).up], ['tea', 'tea']); writeFileSync(file('later'), '# Later\n'); assert.equal(page('later').from, undefined)
  const again = new Notes({ dir: join(home, 'notebot'), emit() {} }); assert.equal(again.list().pages.find(p => p.id === 'who').from, 'tea'); again.close()
  n.pick('who', true); assert.equal(page('who').from, undefined); assert.equal(page('who').up, 'tea'); n.pick('weak', false); assert.ok(!existsSync(file('weak'))); assert.match(rules('tea', n.tossed()), /do not bring them back: “Weak”/)
  n.pick('tea', false); assert.equal(readFileSync(file('tea'), 'utf8'), '# Tea\n\nmine\n'); assert.equal(page('tea').lines, undefined); n.put('constructor', { text: '# Odd name\n\nmy words\n', base: '# Odd name\n' }); assert.equal(page('constructor').from, undefined)
  n.put('mint', { text: '# Mint\n', base: '# Mint\n', up: 'tea' }); assert.equal(page('mint').up, 'tea'); n.put('mint', { text: '# Mint\n', up: '../x' }); assert.equal(page('mint').up, 'tea')
})
test('it writes in your page where you asked, and tossing gives your words back exactly', async t => {
  const { n, file } = make(t), rest = () => new Promise(r => setTimeout(r, 12)), text = '# Tea\n\nfirst\n\nold words\n\nlast\n', read = () => readFileSync(file('tea'), 'utf8'), page = () => n.list().pages.find(p => p.id === 'tea'); n.put('tea', { text, up: '' })
  const write = async (b, where, reply) => { await rest(); n.begin(b, Date.now(), 'tea'); await rest(); n.place(b, { page: 'tea', ...where }, reply); n.over(b) }
  await write('b1', { instead: 'old words', at: 2 }, '```\nnew **words**\n```\n- a point'); assert.equal(read(), '# Tea\n\nfirst\n\nnew words\n\n- a point\n\nlast\n'); assert.deepEqual(page().lines, ['new words', '- a point'])
  await write('b2', { after: 'first', at: 2 }, 'second'); assert.match(read(), /first\n\nsecond\n\nnew words/); n.put('tea', { text: read().replace('last', 'last, mine'), base: read() }); n.pick('tea', false); assert.equal(read(), text.replace('last', 'last, mine')); assert.equal(page().lines, undefined)
  await write('b3', { after: '', at: 0 }, 'on top'); assert.match(read(), /^# Tea\n\non top\n\nfirst/); n.pick('tea', true); assert.match(read(), /on top/); await write('b4', { after: 'not there', at: 1 }, 'the end'); assert.match(read(), /the end\n$/); assert.deepEqual(n.undo('b4'), { back: 1, kept: 0 }); assert.doesNotMatch(read(), /the end/)
  await rest(); n.begin('b5', Date.now(), 'tea'); await rest(); writeFileSync(file('tea'), read().replace('first\n\n', '')); n.scan(); n.over('b5'); assert.deepEqual(page().lines, []); n.pick('tea', false); assert.match(read(), /on top\n\nfirst\n\nold words/)
  const x = penned('tea', read(), { how: 'better', instead: 'old words', picked: 'old' }); assert.equal(x.text, 'Improve this'); assert.match(x.extra, /The marked words: old/)
})
test('pictures lie next to the pages, and nothing else can be read or saved that way', t => {
  const { n, home } = make(t), png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), { src } = n.picture('../My Shelf.png', png); assert.match(src, /^pictures\/my-shelf-[0-9a-f]{8}\.png$/); assert.equal(n.picture(src.slice(9)).type, 'image/png')
  const p = parse(`# A\n\n![My shelf](${src})\n\nwords\n`); assert.deepEqual([p.b[0].k, p.b[0].x, p.b[0].src], ['img', 'My shelf', src]); assert.equal(write(p), `# A\n\n![My shelf](${src})\n\nwords\n`); assert.equal(parse('![x](https://example.com/a.png)').b[0].k, 'p'); assert.equal(parse('![x](pictures/../a.png)').b[0].k, 'p')
  writeFileSync(join(home, 'secret.png'), png); symlinkSync(join(home, 'secret.png'), join(home, 'notebot', 'pictures', 'peek.png')); writeFileSync(join(home, 'notebot', 'pictures', 'fake.png'), 'words'); writeFileSync(join(home, 'notebot', 'pictures', 'a.svg'), '<svg/>'); assert.equal(n.picture('a.svg').type, 'image/svg+xml')
  for (const f of ['peek.png', '../secret.png', '..', 'fake.png', 'none.png', '.notebot.json', 'a.md']) assert.throws(() => n.picture(f)); assert.throws(() => n.picture('x.png', Buffer.from('<script>')), /not a picture/)
})
