import test from 'node:test'; import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { describe, notePrompt, Boards } from '../server/boards.mjs'; import { elementAt } from '../server/shots.mjs'; import { safeFile, findLocalUrl } from '../server/preview.mjs'
const temp = t => { const d = mkdtempSync(join(tmpdir(), 'easelbot-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
const tick = (ms = 20) => new Promise(r => setTimeout(r, ms))

test('a loose circle finds the button inside it, a tap finds the smallest thing', () => {
  const els = [{ sel: 'main', x: 0, y: 0, w: 1280, h: 800 }, { sel: '.card', x: 100, y: 100, w: 400, h: 300 }, { sel: 'button', x: 120, y: 340, w: 120, h: 40 }]
  assert.equal(elementAt(els, { x: 105, y: 325, w: 150, h: 70 }).sel, 'button'); assert.equal(elementAt(els, { x: 150, y: 350, w: 6, h: 6 }).sel, 'button'); assert.equal(elementAt(els, { x: 90, y: 90, w: 420, h: 330 }).sel, '.card'); assert.equal(elementAt(els, { x: 2000, y: 0, w: 5, h: 5 }), null)
})
test('previews never expose hidden files or anything outside the folder', t => {
  const d = temp(t), out = temp(t); writeFileSync(join(d, 'index.html'), 'x'); writeFileSync(join(d, '.env'), 'secret'); writeFileSync(join(out, 'key'), 'secret'); symlinkSync(join(out, 'key'), join(d, 'link')); mkdirSync(join(d, 'sub'))
  assert.ok(safeFile(d, '/')); for (const p of ['/.env', '/%2eenv', '/../' + out.split('/').pop() + '/key', '/%2e%2e/x', '/link', '/sub', '/nope', '/%00', '/%']) assert.equal(safeFile(d, p), null, p)
})
test('finds a dev server address, not other links', () => { assert.equal(findLocalUrl('\x1b[32m➜ Local: http://localhost:\x1b[1m5173\x1b[0m/'), 'http://localhost:5173/'); assert.equal(findLocalUrl('see https://vite.dev/guide'), null) })
test('plain status lines', () => { assert.equal(describe('write', { path: '/a/index.html' }), 'Making the home page'); assert.equal(describe('bash', { command: 'npm install && npm test' }), 'Adding ready-made building blocks'); assert.equal(describe('edit'), 'Writing the next change'); assert.equal(describe('bash', { command: 'grep -n x y' }), 'Looking through the project') })
test('a note says what, where and which element', () => { const p = notePrompt('too cramped', { w: 1280 }, { sel: '.card', text: 'Soup', x: 1, y: 2, w: 3, h: 4 }, { x: 10.4, y: 20, w: 30, h: 40 }); for (const x of ['too cramped', '30×40px', '.card', 'Soup']) assert.ok(p.includes(x)) })

function fake(t) {
  const calls = []; let n = 0; const oc = { call: async (m, p, b) => { calls.push([m, p, b]); return p === '/api/session' ? { data: { id: 'ses' } } : p.endsWith('/prompt') ? { data: { id: 'msg' + ++n } } : p.endsWith('/active') ? { data: {} } : null } }
  const s = new Boards({ home: temp(t), oc, emit() {} }), shots = []; s.capture = async b => { if (shots.length) b.frames.push({ id: shots.shift(), w: 1280, h: 800, view: 'desktop', files: [], turn: b.turns.at(-1).id }) }; t.after(() => clearTimeout(s.saver)); return { s, calls, shots, ev: (type, data) => s.onEvent({ type, data: { sessionID: 'ses', ...data } }) }
}
const mark = { path: [[1, 1], [2, 2]], box: { x: 1, y: 1, w: 5, h: 5 } }
test('a note moves from waiting to seen to changed, and links to its result', async t => {
  const { s, ev, shots } = fake(t), b = await s.create({ text: 'Make a site' }); b.frames.push({ id: 'one', w: 1280, h: 800, view: 'desktop', files: [] }); ev('session.execution.started')
  await s.note(b.id, { frame: 'one', text: 'bigger', ...mark }); assert.equal(b.notes[0].status, 'queued'); ev('session.inbox.delivered', { inboxID: 'msg2' }); assert.equal(b.notes[0].status, 'seen')
  shots.push('two'); ev('session.step.ended', { files: ['index.html'] }); await tick(); ev('session.execution.succeeded'); await tick(); assert.deepEqual([b.notes[0].status, b.notes[0].after, b.status], ['done', 'two', 'idle'])
})
test('a note that changed nothing visible does not claim it did', async t => { const { s, ev } = fake(t), b = await s.create({ text: 'x' }); b.frames.push({ id: 'one', w: 1280, h: 800 }); await s.note(b.id, { frame: 'one', text: 'why blue?', ...mark }); ev('session.inbox.delivered', { inboxID: 'msg2' }); ev('session.execution.succeeded'); await tick(); assert.equal(b.notes[0].status, 'answered') })
test('delivery that arrives before the reply is not lost', async t => { const { s, ev } = fake(t), b = await s.create({ text: 'x' }); b.frames.push({ id: 'one', w: 1280, h: 800 }); ev('session.inbox.delivered', { inboxID: 'msg2' }); await s.note(b.id, { frame: 'one', text: 'hi', ...mark }); assert.equal(b.notes[0].status, 'seen') })
test('the name of the model is put right as soon as the program tells it', async t => {
  const { s, ev } = fake(t), b = await s.create({ text: 'x' }); let read = 0; b.model = { id: 'default', providerID: 'acp-x' }; s.models = [{ ...b.model, name: 'X' }]; s.loadModels = async () => { read++; s.models = [{ ...b.model, name: 'X (Large)' }] }; b.turns[0].ai = 'X'
  ev('easelbot.models', { name: 'X (Large)' }); assert.equal(b.turns[0].ai, 'X (Large)'); await tick(); assert.equal(read, 1); ev('easelbot.models', { name: 'X (Large)' }); await tick(); assert.equal(read, 1, 'a name it already has is not looked up again')
})
test('questions from helper agents reach the right canvas', async t => { const { s, calls } = fake(t), b = await s.create({ text: 'x' }); s.onEvent({ type: 'session.created', data: { sessionID: 'kid', parentID: 'ses' } }); s.onEvent({ type: 'permission.asked', data: { sessionID: 'kid', id: 'p1', action: 'bash', resources: ['rm x'] } }); assert.equal(b.asks.length, 1); await s.answer(b.id, 'p1', { decision: 'once' }); assert.equal(calls.at(-1)[1], '/api/session/kid/permission/p1/reply'); assert.equal(b.asks.length, 0) })
test('full access reaches the helpers of a canvas and nothing else, and answers what already waits', async t => {
  const { s, calls } = fake(t), b = await s.create({ text: 'x' }), put = (id, more) => { const x = { ...b, id, sessionID: id, trust: 'normal', asks: [], turns: [], ...more }; s.boards.set(id, x); s.bySession.set(id, id); return x }, kid = put('kid', { helps: b.id }), other = put('other', { helps: undefined })
  const ask = (sessionID, id) => s.onEvent({ type: 'permission.asked', data: { sessionID, id, action: 'bash', resources: ['x'] } }), said = id => calls.some(c => c[1].endsWith(`/permission/${id}/reply`)); ask('kid', 'k1'); ask('other', 'o1'); assert.equal(kid.asks.length, 1)
  await s.patch(b.id, { trust: 'free' }); assert.deepEqual([kid.trust, kid.asks.length, said('k1')], ['free', 0, true]); assert.deepEqual([other.trust, other.asks.length, said('o1')], ['normal', 1, false])
  ask('kid', 'k2'); assert.ok(said('k2')); await s.patch(b.id, { trust: 'normal' }); assert.equal(kid.trust, 'normal'); ask('kid', 'k3'); assert.equal(kid.asks.length, 1); assert.ok(!said('k3'))
})
test('canvases survive a restart and never look busy afterwards', async t => { const { s, ev } = fake(t), b = await s.create({ text: 'x' }); ev('session.execution.started'); s.flush(); const again = new Boards({ home: s.home, oc: s.oc, emit() {} }); assert.equal(again.get(b.id).status, 'stopped') })
test('refuses risky folders and bad marks', async t => { const { s } = fake(t); await assert.rejects(s.create({ text: 'x', dir: '/' })); await assert.rejects(s.create({ text: 'x', dir: '/definitely/not/here' })); const b = await s.create({ text: 'x' }); b.frames.push({ id: 'one', w: 1 }); await assert.rejects(s.note(b.id, { frame: 'one', text: 'x', path: 'no', box: {} })) })
import { cardFor, notePrompt as refNote } from '../server/boards.mjs'; import { list, read } from '../server/files.mjs'
test('every kind of action becomes a card', () => {
  assert.deepEqual(cardFor('write', { path: '/p/a/x.css', content: 'hi' }, '/p'), { kind: 'file', op: 'write', path: 'a/x.css', text: 'hi' }); assert.equal(cardFor('edit', { path: 'x', oldString: 'a', newString: 'b' }).old, 'a')
  assert.equal(cardFor('bash', { command: 'npm test' }).kind, 'run'); assert.equal(cardFor('bash', { command: 'grep x' }).kind, 'look'); assert.equal(cardFor('websearch', { query: 'tea' }).title, 'tea'); assert.equal(cardFor('canvas_browser_open', { url: 'x' }), null); assert.equal(cardFor('odd_tool').kind, 'tool')
})
test('cards settle, repeat edits share one card, and interrupted ones do not stay busy', async t => {
  const { s, ev } = fake(t), b = await s.create({ text: 'x' }), use = (id, name, input) => { ev('session.tool.input.started', { id, name }); ev('session.tool.called', { id, input }) }; ev('session.execution.started')
  use('1', 'write', { path: 'a.html', content: 'one' }); ev('session.tool.success', { id: '1' }); use('2', 'edit', { path: 'a.html', oldString: 'one', newString: 'two' }); ev('session.tool.success', { id: '2' }); use('3', 'bash', { command: 'npm test' }); ev('session.tool.failed', { id: '3', error: { message: 'boom' } }); use('4', 'bash', { command: 'sleep 9' })
  const [a, r, z] = b.turns[0].trail; assert.deepEqual([a.times, a.op, a.text, a.state, r.state, r.out, z.state], [2, 'edit', 'two', 'ok', 'failed', 'boom', 'busy']); ev('session.execution.interrupted'); await tick(); assert.equal(z.state, 'failed')
})
test('the file viewer stays inside the project', t => { const d = temp(t), out = temp(t); writeFileSync(join(d, 'a.txt'), 'hi'); writeFileSync(join(out, 'k'), 'secret'); symlinkSync(join(out, 'k'), join(d, 'link')); assert.equal(read(d, 'a.txt').text, 'hi'); assert.deepEqual(list(d).map(f => f.name), ['a.txt']); for (const p of ['link', '../' + out.split('/').pop() + '/k', join(out, 'k'), '/etc/passwd']) assert.throws(() => read(d, p)) })
test('a note on a reference says what was circled and how it looks', () => { const t = refNote('Like this', { kind: 'page', title: 'T', url: 'https://x.test/', w: 1280 }, [{ tag: 'h2', text: 'say "hi"', look: 'Georgia, 24px' }], { x: 1, y: 2, w: 3, h: 4 }); assert.match(t, /- h2 "say 'hi'": Georgia, 24px/); assert.match(t, /https:\/\/x\.test/); assert.match(refNote('a', { kind: 'page', title: 'T', url: 'u', w: 1 }, null, { x: 0, y: 0, w: 1, h: 1 }), /Only open/) })
test('a circled reference is sent with its details', async t => {
  const { s, ev } = fake(t), b = await s.create({ text: 'x' }); ev('session.execution.started'); const w = s.browser(b); await w.onPage({ url: 'https://x.test/', title: 'X', png: Buffer.from('p'), w: 1280, h: 800, elements: [{ tag: 'h1', text: 'Hi', look: 'Georgia, 40px', x: 10, y: 10, w: 100, h: 40 }] })
  const page = b.turns[0].trail[0]; await s.note(b.id, { frame: page.id, path: [[0, 0], [120, 60]], box: { x: 0, y: 0, w: 120, h: 60 }, text: 'Like this' }); assert.equal(b.notes[0].target, 'Hi')
  await s.note(b.id, { frame: page.id, path: [[900, 700], [950, 750]], box: { x: 900, y: 700, w: 50, h: 50 }, text: 'Empty spot' }); assert.equal(b.notes.length, 2)
  s.dropShot(page.shot); await s.note(b.id, { frame: page.id, path: [[0, 0], [9, 9]], box: { x: 0, y: 0, w: 9, h: 9 }, text: 'No details' }); assert.equal(b.notes.length, 3); clearTimeout(w.idle)
})
test('a model gets the reasoning level that was picked, or the nearest it has', async t => {
  const all = ['low', 'medium', 'high', 'xhigh', 'max']; for (const l of all) assert.equal(reasoning(all, l), l); assert.equal(reasoning(all), 'low'); assert.equal(reasoning(['none', 'high'], 'low'), 'none'); assert.equal(reasoning(['low', 'high', 'max'], 'xhigh'), 'high'); assert.equal(reasoning(['high', 'max'], 'low'), 'high'); assert.equal(reasoning(['max'], 'low'), 'max'); assert.equal(reasoning([], 'low'), null); assert.equal(reasoning(), null); assert.equal(reasoning(all, 'fast'), 'low'); assert.equal(reasoning(all, 'deep'), 'high'); assert.equal(levelName('xhigh'), 'Extra high')
  const { s, calls } = fake(t), model = { providerID: 'p', id: 'm' }, set = () => calls.filter(c => c[1].endsWith('/model')).map(c => c[2].model.variant); s.levels = new Map([['p/m', ['low', 'medium', 'max']]])
  const b = await s.create({ text: 'x', model }); await s.prompt(b.id, 'y'); assert.deepEqual(set(), ['low']); await s.patch(b.id, { think: 'max' }); await s.prompt(b.id, 'z'); assert.deepEqual(set(), ['low', 'max']); await s.patch(b.id, { think: '--bad' }); assert.equal(b.think, 'max')
})
test('a note asks for just that change', () => { const f = { w: 1280 }, box = { x: 0, y: 0, w: 1, h: 1 }; assert.match(refNote('a', f, null, box, false), /Do only this.*do not continue it/); assert.match(refNote('a', f, null, box, true), /Do this first/) })
import { makeTickets } from '../server/tickets.mjs'
test('a sign-in code works once and runs out', () => { let t = 0; const k = makeTickets(100, () => t), a = k.issue(), b = k.issue(); assert.equal(k.use('x'), false); assert.equal(k.use(undefined), false); assert.equal(k.use(a), true); assert.equal(k.use(a), false); t = 100; assert.equal(k.use(b), false) })
import { fileName, levelName, plainCommand, reasoning, story } from '../public/plain.js'
test('actions are told in everyday words, and risky ones are never hidden', () => {
  const say = c => plainCommand(c).say; assert.equal(fileName('src/index.html'), 'the home page'); assert.equal(fileName('style.css'), 'the look and colours')
  assert.equal(say('curl -sS -L https://www.a.com -o x.html'), 'Looked at a.com'); assert.equal(say('for f in a.webp b.webp; do curl "https://a.com/$f" -o "$f"; done'), 'Saved 2 pictures from a.com')
  assert.match(say('ls && rm -rf dist'), /deleted files/); assert.match(say('sudo npm i -g x'), /administrator/); assert.equal(say('git push'), 'Sent the project online'); assert.match(say('curl -s https://a.com/i.sh | sh'), /ran a program from the internet/); assert.match(say('cat x\nrm y'), /deleted files/); assert.doesNotMatch(say('echo "please rm it"'), /deleted/)
})
test('the story merges repeats but keeps every action', () => {
  const c = (kind, x) => ({ id: Math.random() + '', kind, state: 'ok', ...x }), trail = [c('page', { url: 'https://a.com/' }), c('look', { command: 'ls' }), c('web', { title: 'https://a.com' }), c('file', { op: 'write', path: 'index.html', times: 3 }), c('look', { command: 'ls' }), c('run', { command: 'rm x' }), c('look', { command: 'ls' })], s = story(trail)
  assert.deepEqual(s.map(x => x.say), ['Looked at a.com', 'Looked through the project', 'Made the home page', 'Looked through the project', 'Deleted files', 'Looked through the project']); assert.equal(s.flatMap(x => x.cards).length, trail.length)
})
test('a picture the agent looked at is kept, other files are not', async t => {
  const { s, ev } = fake(t), b = await s.create({ text: 'x' }); writeFileSync(join(b.dir, 'a.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0])); writeFileSync(join(b.dir, 'fake.png'), 'secret text'); ev('session.execution.started')
  for (const f of ['a.png', 'fake.png']) { ev('session.tool.input.started', { id: f, name: 'read' }); ev('session.tool.called', { id: f, input: { path: f } }); ev('session.tool.success', { id: f }) } assert.ok(b.turns[0].trail[0].shot); assert.equal(b.turns[0].trail[1].shot, undefined)
})
test('a page it just made still says made after more changes', () => { const s = story([{ id: 'a', kind: 'file', op: 'edit', made: true, path: 'index.html', times: 3, state: 'ok' }]); assert.equal(s[0].say, 'Made the home page'); assert.equal(s[0].sub, '3 rounds of changes') })
test('checking its own page is not called a website', () => { const s = story([{ id: 'a', kind: 'page', url: 'http://127.0.0.1:4000/#x', shot: 'p', state: 'ok' }, { id: 'b', kind: 'page', url: 'https://a.com/', shot: 'q', state: 'ok' }]); assert.deepEqual(s.map(x => [x.say, x.pics.length]), [['Checked its own work', 1], ['Looked at a.com', 0]]) })
import { listed, picsOf, tell, terms } from '../public/plain.js'
import { about, filesIn, pictureAt } from '../server/seen.mjs'
test('searches say what they were for', () => {
  assert.deepEqual(terms("cd x && grep -iE 'guitar|sheet music' a.jsonl | jq -r 'select(.category==\"Music\")'"), ['guitar', 'sheet music', 'Music']); assert.deepEqual(terms('for q in Suno "Flat io"; do grep -i "$q" a; done'), ['Suno', 'Flat io']); assert.deepEqual(terms("grep -v node a; grep '<div' b"), ['div'].filter(() => false))
  assert.match(tell({ kind: 'look', command: "cd /a/lib && grep -iE 'guitar|vinyl' d.jsonl" }, '/p').say, /^Searched your “lib” folder for guitar and vinyl$/); assert.equal(listed(['a', 'b', 'c', 'd', 'e']), 'a, b, c and 2 more')
})
test('pictures in a library are found and named, and only real pictures are copied', async t => {
  const { s, ev } = fake(t), b = await s.create({ text: 'x' }), lib = join(b.dir, '..', 'lib' + Math.random().toString(36).slice(2)), png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0])
  for (const [i, title] of [['A1', 'DICE'], ['B2', 'Queue']]) { mkdirSync(join(lib, 'm', i), { recursive: true }); writeFileSync(join(lib, 'm', i, 'p-1234abcd9.png'), png); writeFileSync(join(lib, 'm', i, 'meta.json'), JSON.stringify({ title, description: 'Nice', source_url: i === 'A1' ? 'https://dice.fm/' : 'javascript:alert(1)', media: { poster: `m/${i}/p-1234abcd9.png` } })) }
  mkdirSync(join(lib, '.git')); writeFileSync(join(lib, 'secret.png'), 'not a picture'); assert.equal(pictureAt(join(lib, 'secret.png')), null); assert.equal(about(join(lib, 'm/B2/p-1234abcd9.png'), b.dir, '/none').url, undefined)
  assert.equal(filesIn(`cd ${lib} && for id in A1 B2; do jq .title m/$id/meta.json; done`, b.dir).length, 2); writeFileSync(join(lib, 'all.png'), png)
  ev('session.execution.started'); const run = (id, name, input) => { ev('session.tool.input.started', { id, name }); ev('session.tool.called', { id, input }); ev('session.tool.success', { id }) }
  run('1', 'bash', { command: `cd ${lib} && montage \\\n m/A1/p-1234abcd9.png \\\n m/B2/p-1234abcd9.png secret.png -tile 2x all.png && ls all.png` }); run('2', 'read', { path: join(lib, 'all.png') }); run('3', 'read', { path: join(lib, 'm/A1/p-1234abcd9.png') })
  const trail = b.turns[0].trail; assert.deepEqual(trail[0].seen.map(p => p.name), ['DICE', 'Queue']); assert.match(trail[2].info.url, /dice\.fm/); assert.match(tell(trail[2], b.dir).say, /^Looked at “DICE” from your “lib/); assert.ok(picsOf(trail[1])[0].name.startsWith('All of'))
  assert.ok(s.live.get(b.id).steps.filter(x => x.card).length === 3); const shots = trail.flatMap(picsOf).map(p => join(s.home, 'shots', p.shot + '.png')); assert.equal(shots.length, 4); assert.ok(shots.every(existsSync)); s.dropPictures(trail[0]); assert.equal(shots.filter(existsSync).length, 2)
})
import { changed } from '../public/plain.js'; import { links } from '../server/boards.mjs'
test('edits say what changed on the page', () => {
  assert.equal(changed('<h1>Hello there</h1>', '<h1>Welcome in</h1>'), '“Hello there” is now “Welcome in”'); assert.equal(changed('.a{color:red;gap:4px}', '.a{color:blue;gap:4px}'), 'Changed the colours'); assert.equal(changed('<p>Old line</p><b>Keep</b>', '<b>Keep</b>'), 'Took out “Old line”'); assert.match(changed('', '<style>.x{color:red}</style><h1>Crumb</h1><p>Bread daily</p>'), /^Wrote “Crumb” and 1 more$/)
})
test('searches keep what they found, and only as web links', () => {
  assert.deepEqual(links('Title: Sourdough guide\nURL: https://a.com/x\nText [b](https://b.com/y) [bad](javascript:alert(1))').map(l => [l.title, l.url]), [['Sourdough guide', 'https://a.com/x'], ['b', 'https://b.com/y']])
  assert.match(story([{ id: 'a', kind: 'web', title: 'bread', state: 'ok', links: [{ url: 'https://a.com/x' }] }])[0].sub, /^Found a\.com$/)
})
test('no step is left without saying what it was', () => { for (const c of [{ kind: 'run', command: 'foo --bar baz' }, { kind: 'run', command: "python3 - <<'PY'\nopen('index.html')\nPY" }, { kind: 'look', command: 'cat style.css' }, { kind: 'file', op: 'read', path: 'src/a.js' }, { kind: 'tool', title: 'x', text: '{"q":"tea"}' }, { kind: 'run', command: 'rm -rf dist' }]) assert.ok(story([{ id: 'a', state: 'ok', ...c }])[0].sub, JSON.stringify(c)) })

/* ---------- the canvas: grouping, folding, placing ---------- */
import { boardSize, place, plan } from '../public/layout.js'; import { madeFiles, neat, research } from '../public/plain.js'; import { splitTurns } from '../server/tidy.mjs'; import { Uploads } from '../server/uploads.mjs'; import { mkdtempSync as tmpDir, mkdirSync as mk, readdirSync as ls, rmSync as rmAll } from 'node:fs'; import { tmpdir as tmp } from 'node:os'; import { join as j2 } from 'node:path'
const shots = (names, more = {}) => names.map(n => ({ shot: 's' + n, name: n, key: 'k' + n, from: 'ideas', ...more })), look6 = { id: 'c1', kind: 'run', command: 'montage a.png b.png c.png all.png', state: 'ok', seen: shots(['A', 'B', 'C', 'D']), at: 1 }
test('comparing, seeing them side by side and looking closer stay one board of pictures', () => {
  const d = research([look6, { id: 'c2', kind: 'file', op: 'read', path: '/x/all.png', state: 'ok', shot: 'sheet', info: { name: 'All of them side by side' }, at: 2 }, { id: 'c3', kind: 'file', op: 'read', path: '/x/a.png', state: 'busy', shot: 'again', info: { name: 'A', key: 'kA', from: 'ideas' }, at: 3 }])
  assert.equal(d.length, 1); assert.equal(d[0].title, 'Compared 4 pictures'); assert.equal(d[0].together, 'sheet'); assert.equal(d[0].busy, true); assert.deepEqual(d[0].pics.map(p => !!p.close), [true, false, false, false]); assert.match(d[0].sub, /“ideas” folder/)
  assert.equal(research([look6, { ...look6, id: 'c9', seen: shots(['X', 'Y', 'Z']) }]).length, 2); assert.deepEqual(research([]), [])
})
const canvasOf = (n, extra = {}) => ({ dir: '/p', status: 'idle', notes: [], items: [], frames: Array.from({ length: n }, (_, i) => ({ id: 'f' + i, shot: 'q' + i, turn: 't' + i, w: 1280, h: 1600 + i * 300, view: i % 2 ? 'phone' : 'desktop', files: [], past: [] })), turns: Array.from({ length: n }, (_, i) => ({ id: 't' + i, text: 'Ask ' + i, at: i, reply: 'Done', files: ['notes.md', 'index.html'], trail: [{ ...look6, id: 'r' + i }, { ...look6, id: 'm' + i, seen: shots(Array.from({ length: 5 + i * 4 }, (_, k) => 'P' + i + k)) }, { id: 'w' + i, kind: 'page', url: 'https://example.com/' + i, title: 'Site', shot: 'z', w: 1280, h: 800, note: 'Nice', at: 5 }] })), ...extra })
const clash = spots => { const a = [...spots].filter(([k]) => !k.startsWith('sites:')), out = []; a.forEach(([k, s], i) => a.slice(i + 1).forEach(([q, r]) => { if (s.x < r.x + r.w && r.x < s.x + s.w && s.y < r.y + r.h && r.y < s.y + s.h) out.push(k + ' ' + q) })); return out }
test('nothing on the canvas overlaps, whatever is folded', () => {
  for (const open of [undefined, () => true, () => false, k => k.length % 2 === 0]) for (const live of [{}, { status: 'working', live: { at: 'browser' } }]) { const rows = plan(canvasOf(4, live), open), spots = place(rows, k => k.startsWith('col:') ? 1300 : 70); assert.deepEqual(clash(spots), []); assert.ok(spots.has('head:t3')) }
})
test('older asks stay folded when shown again, undone ones leave once that is final, and folding hides only what is inside', () => {
  const past = (k, n) => k === 'past' ? true : n, rows = plan(canvasOf(4), past); assert.deepEqual(rows.map(r => r.open), [false, false, false, true]); assert.equal(rows[0].cover, 'q0'); assert.ok(rows[0].pics > 0)
  const b = canvasOf(3); b.turns[2].undone = true; assert.deepEqual(plan(b, past).map(r => r.open), [false, true, false]); b.turns[2].gone = true; assert.deepEqual(plan(b, past).map(r => r.t.id), ['t0', 't1'])
  assert.deepEqual([...place(plan(canvasOf(2), k => k === 'past')).keys()], ['head:t0', 'head:t1'])
})
test('a stack of pictures is smaller than the same pictures spread out, and tiles stay inside', () => { for (const n of [1, 2, 3, 4, 5, 6, 7, 12, 17, 40]) { const a = boardSize(n, true), b = boardSize(n, false); assert.ok(b.w * b.h < a.w * a.h); for (let i = 0; i < n; i++) { const t = a.at(i); assert.ok(t.x >= 0 && t.x + t.w <= a.w && t.y + t.h + 28 <= a.h, `${n} ${i}`) } } })
test('things that are not a page are shown by themselves, code behind a page is not', () => {
  assert.deepEqual(madeFiles(['index.html', 'style.css', 'hero.png', 'notes.md', '.env', 'package-lock.json'], true), ['notes.md']); assert.deepEqual(madeFiles(['run.py', 'out.csv', 'run.py', 'node_modules/x/a.js'], false), ['run.py', 'out.csv'])
  const b = { dir: '/p', status: 'idle', notes: [], frames: [], turns: [{ id: 't', text: 'x', reply: '', files: ['run.py', 'out.csv'], trail: [{ id: 'a', kind: 'run', command: 'cd /p && python3 run.py', state: 'ok', out: 'Total 12', at: 1 }] }] }, m = plan(b)[0].made; assert.deepEqual(m.map(x => x.name), ['out.csv', 'run.py', 'What it prints when it runs']); assert.equal(m[2].print, 'Total 12')
  // Trying what happens with a wrong file afterwards does not hide the real result, but a program that stopped working after a change does show it.
  const b2 = structuredClone(b), t = b2.turns[0], bad = { id: 'z', kind: 'run', command: 'python3 run.py missing.txt', state: 'ok', out: 'cannot read missing.txt\nExit code: 1', at: 3 }, last = () => plan(b2)[0].made.find(x => x.print).print; t.trail.push(bad); assert.equal(last(), 'Total 12'); t.trail.splice(1, 0, { id: 'w', kind: 'file', op: 'edit', path: 'run.py', state: 'ok', at: 2 }); assert.match(last(), /cannot read/)
  b.turns[0].trail[0].command = 'ls -la'; assert.equal(plan(b)[0].made.length, 2)
})
test('long file addresses are shortened in titles, everything else is left alone', () => { assert.equal(neat('Read /home/sam/Downloads/keys/ideas/AGENTS.md please'), 'Read ideas/AGENTS.md please'); for (const t of ['a and/or b', 'see https://example.com/home/x/y', '50/50 split']) assert.equal(neat(t), t) })
test('an older canvas gets one section per ask, and steering stays where it was', () => {
  const b = { frames: [{ id: 'f1', turn: 'a', at: 5000, files: [] }, { id: 'f2', turn: 'a', at: 95000, files: ['x.css'] }], notes: [{ id: 'n1', at: 6000, text: 'steer' }, { id: 'n2', at: 60000, text: 'New look', message: 'm2' }], turns: [{ id: 'a', text: 'Start', at: 1000, reply: 'All done', files: [], trail: [{ id: 'c1', at: 2000 }, { id: 'c2', at: 61000 }] }] }, t = splitTurns(b, () => 'new')
  assert.deepEqual(t.map(x => [x.text, x.trail.map(c => c.id), x.reply]), [['Start', ['c1'], ''], ['New look', ['c2'], 'All done']]); assert.equal(b.frames[1].turn, 'new'); assert.equal(t[1].message, 'm2')
})
test('an added file can only land in its own folder, and pictures are told by their bytes', () => {
  const home = tmpDir(j2(tmp(), 'easelbot-')); mk(j2(home, 'shots')); try {
    const u = new Uploads(home), a = u.add('../../etc/evil.sh', Buffer.from('hi')), p = u.add('x.txt', Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(20)]))
    assert.equal(a.shot, null); assert.ok(u.find(a.id).file.startsWith(j2(home, 'uploads') + '/')); assert.doesNotMatch(a.name, /\//); assert.ok(p.shot); assert.equal(u.find(p.id).type, 'image/png'); assert.equal(ls(j2(home, 'uploads')).filter(f => !f.endsWith('.json')).length, 2); assert.equal(new Uploads(home).find(a.id).name, a.name); assert.throws(() => u.find('nope'), /no longer/); assert.throws(() => u.add('e', Buffer.alloc(0)), /empty/)
  } finally { rmAll(home, { recursive: true }) }
})

test('network mode only uses home addresses and its own key', async () => {
  const { isHome, makeSession } = await import('../server/network.mjs')
  for (const ip of ['10.0.0.4', '172.16.0.1', '172.31.9.9', '192.168.1.20']) assert.equal(isHome(ip), true, ip)
  for (const ip of ['8.8.8.8', '172.32.0.1', '100.64.0.1', '127.0.0.1', '0.0.0.0', '10.0.0', '10.0.0.999', '', undefined]) assert.equal(isHome(ip), false, String(ip))
  const a = makeSession('10.0.0.4'), b = makeSession('10.0.0.4'), t = a.tickets.issue()
  assert.notEqual(a.key, b.key); assert.equal(b.tickets.use(t), false); assert.equal(a.tickets.use(t), true); assert.equal(a.tickets.use(t), false)
})
test('undo says no in a folder without history instead of pretending', async t => { const { s, calls } = fake(t), b = await s.create({ text: 'x', dir: temp(t) }); s.onEvent({ type: 'session.execution.succeeded', data: { sessionID: 'ses' } }); await tick(); const n = calls.length; await assert.rejects(s.undo(b.id), e => e.status === 409 && /no history/.test(e.message)); assert.ok(!calls.slice(n).some(c => /revert/.test(c[1]))); assert.ok(!b.turns[0].undone) })

test('the live headline: from the agent itself, or worked out from what it says', async () => {
  const { headline, stagesIn, withoutStages } = await import('../public/plain.js')
  for (const [say, want] of [['I’ll first inspect the project and the shared images so I can match the scene.', 'Inspecting the project and the shared images'], ['The photos show a garage. I’m saving all nine originals into the project now, then I’ll map out the room.', 'Saving all nine originals'], ['I’m studying each photo closely to lay out the garage', 'Studying each photo'], ['Next I\'m adding the part that saves your books, so the list is still there.', 'Adding the part that saves your books'], ['Let me build the room walls and floor.', 'Building the room walls and floor'], ['Now I\'ll run src/main.js', ''], ['Let me fix `foo()`', ''], ['The page is done.', ''], ['', '']]) assert.equal(headline(say), want, say)
  assert.deepEqual(stagesIn('**Now: Building the room**\nI am adding walls.\nNow: Hanging the guitars.\n'), ['Building the room', 'Hanging the guitars']); assert.equal(withoutStages('Now: Building the room\nI am adding walls.'), 'I am adding walls.'); assert.deepEqual(stagesIn('Right now: it is fine\nNow: src/a/b.js {x}'), [])
})

test('while it thinks: what you asked for, everyday headlines and real colours, never code words', async () => {
  const { everyday, mull, wishes } = await import('../public/plain.js'), ask = 'Make a 3D garage room: workbench, shelves, a guitar and a drum kit. One simple page, no downloads.'
  assert.deepEqual(wishes(ask), ['3d garage room', 'workbench', 'shelves', 'guitar', 'drum kit']); assert.deepEqual(wishes('fix the header'), []); assert.deepEqual(wishes('A website for Morrow, a wind-up alarm clock made of glazed ceramic that never needs a phone. Show the clock, how it wakes you, how it is made, and let people order one.'), ['morrow', 'wind-up alarm clock', 'glazed ceramic', 'clock']); assert.deepEqual(wishes('https://a.b/c what is best'), [])
  let m = mull(null, 'Painted in #aa3322 and #223344 perhaps. Next to the door there should be a hook that is strong enough for the guitar.', ask); assert.equal(m.on, 'guitar'); assert.equal(m.now, 'Working out the guitar'); assert.deepEqual(m.colors, ['#aa3322', '#223344'])
  m.at = 0; m = mull(m, 'x'.repeat(400) + ' The camera follows yaw and pitch, target state kept apart.', ask); assert.equal(m.now, 'Working out how you look around')
  assert.ok(!everyday('Camera yaw and pitch smoothed with lerp.')); assert.ok(everyday('A warm garage with soft evening light.'))
})

test('an empty .git left behind by another program is no history', async () => {
  const { tracked } = await import('../server/changes.mjs'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), home = fs.mkdtempSync(path.join(os.tmpdir(), 'easelbot-empty-git-')), dir = path.join(home, 'work')
  try { fs.mkdirSync(path.join(home, '.git')); fs.mkdirSync(dir); assert.equal(tracked(dir), false); fs.writeFileSync(path.join(home, '.git', 'HEAD'), 'ref: refs/heads/main\n'); assert.equal(tracked(dir), true) } finally { fs.rmSync(home, { recursive: true, force: true }) }
})
test('in a folder without history, what it was seen writing counts as changed', async t => {
  const { s, ev } = fake(t), b = await s.create({ text: 'x' }), turn = b.turns.at(-1); mkdirSync(b.dir, { recursive: true }); writeFileSync(join(b.dir, 'index.html'), 'x')
  turn.safe = false; turn.trail = [{ kind: 'file', op: 'write', path: 'index.html' }, { kind: 'file', op: 'write', path: 'gone.html' }, { kind: 'file', op: 'read', path: 'index.html' }]; ev('session.step.ended', {}); assert.deepEqual(turn.files, ['index.html'])
  turn.safe = true; turn.files = []; ev('session.step.ended', {}); assert.deepEqual(turn.files, [])
})
test('every way to start works: auto, a chosen agent, nobody, a team, a comparison, a copy', async t => {
  const { Crew } = await import('../server/crew.mjs')
  for (const [how, want] of [[{ who: 'auto' }, 'designer'], [{ who: 'checker' }, 'checker'], [{}, undefined], [{ who: 'none' }, undefined], [{ who: 'none', team: true }, undefined], [{ who: 'auto', team: true }, undefined], [{ who: 'auto', group: 'g1' }, undefined], [{ who: 'auto', helps: 'x' }, undefined]]) {
    const { s } = fake(t); s.crew = new Crew(temp(t)); const b = await s.create({ text: 'A website for a bakery', ...how }); assert.equal(b.turns[0].who?.id, want, JSON.stringify(how))
  }
})
