// Research, talking, writing, data: every kind of request gets a fitting view.
import test from 'node:test'; import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { Boards, cardFor, links } from '../server/boards.mjs'; import { gone, Peek, searchPage, useless } from '../server/peek.mjs'; import { closeBrowser } from '../server/shots.mjs'; import { place, plan } from '../public/layout.js'; import { plainCommand, story } from '../public/plain.js'
const board = (turn, more) => ({ dir: '/p', frames: [], notes: [], items: [], status: 'idle', turns: [{ id: 'a', text: 'x', files: [], trail: [], at: 1, reply: 'ok', ...turn }], ...more }), web = (title, more) => ({ id: title, kind: 'web', title, state: 'ok', at: 1, ...more })
const apart = s => { const l = [...s].filter(([k]) => !k.startsWith('head')); for (const [k, a] of l) for (const [m, c] of l) if (k < m) assert.ok(a.x + a.w <= c.x || c.x + c.w <= a.x || a.y + a.h <= c.y || c.y + c.h <= a.y, `${k} on ${m}`) }

test('a search is one card with everything it asked and found', () => {
  const r = plan(board({ trail: [web('octopus sleep'), web('octopus dreams', { state: 'busy' }), web('https://a.com/x')], sites: [{ url: 'https://a.com/x', state: 'ok', shot: 's1' }] }, { status: 'working' }))[0], f = r.apps[0]
  assert.equal(r.apps.length, 1); assert.equal(f.finds, true); assert.deepEqual(f.asks, ['octopus sleep', 'octopus dreams']); assert.equal(r.slot, false); assert.equal(r.pics, 1); assert.equal(r.cover, 's1'); assert.equal(plan(board({ trail: [web('q', { state: 'busy' })] }, { status: 'working' }))[0].apps[0].state, 'busy')
})
test('pinned pictures come first and before what it found, on nothing', () => {
  const page = (id, note) => ({ id, kind: 'page', url: 'https://e.com/' + id, title: 'T', shot: id, w: 1280, h: 800, note, at: 1, state: 'ok' }), rows = plan(board({ trail: [web('chairs'), page('p1', ''), page('p2', 'Soft')], sites: [{ url: 'https://a.com', state: 'no' }] })), s = place(rows, k => k.startsWith('app:') ? 420 : k.startsWith('col:') ? 300 : 0)
  assert.deepEqual(rows[0].pages.map(p => p.id), ['p2', 'p1']); assert.ok(s.get(rows[0].apps[0].key).y > s.get('p2').y + s.get('p2').h); apart(s)
})
test('talking gets a wide, easy column, one finished file gets a big one', () => {
  const t = plan(board({ reply: 'Hello' })); assert.equal(t[0].talk, true); assert.equal(place(t).get('col:a').w, 640); const d = plan(board({ files: ['plan.md'], trail: [{ id: 'f', kind: 'file', op: 'write', path: 'plan.md', state: 'ok', at: 1 }] })), s = place(d, k => k.startsWith('col:') ? 300 : 0); assert.equal(d[0].lone, true); assert.equal(s.get(d[0].made[0].key).w, 640); apart(s)
  const two = plan(board({ files: ['a.md', 'b.md'] })); assert.equal(two[0].lone, false); apart(place(two, k => k.startsWith('col:') ? 300 : 0))
})
test('search answers are read in every shape they come in', () => {
  assert.deepEqual(links('Links: [{"title":"Octopus \\"dreams\\"","url":"https://a.com/x"},{"title":"b.com","url":"https://b.com/y"}]'), [{ url: 'https://a.com/x', title: 'Octopus "dreams"' }, { url: 'https://b.com/y', title: 'b.com' }]); assert.equal(links('[Good](https://c.com/z)')[0].title, 'Good')
})
test('websites are kept once, one per place for a search, and none is opened in careful mode', async () => {
  const b = { id: 'b', trust: 'normal' }, turn = {}, seen = [], self = { boards: new Map(), touch() {}, peek: { look: async u => { seen.push(u); return null } } }, go = (l, how, n) => Boards.prototype.found.call(self, b, turn, l.map(url => ({ url })), how, n)
  go(['https://a.com/1', 'https://a.com/2', 'https://www.google.com/search?q=x', 'https://b.com/'], 'found'); assert.deepEqual(turn.sites.map(s => s.url), ['https://a.com/1', 'https://b.com/']); go(['https://www.a.com/1/'], 'read'); assert.equal(turn.sites.length, 2); assert.equal(turn.sites[0].how, 'read')
  go(['https://c.com/?secret=1', 'https://d.com/page'], 'source'); assert.ok(!seen.some(u => /secret/.test(u))); assert.ok(seen.includes('https://d.com/page')); b.trust = 'careful'; const n = seen.length; go(['https://e.com'], 'read'); assert.equal(seen.length, n); go(Array.from({ length: 30 }, (_, i) => `https://s${i}.com`), 'found', 30); assert.equal(turn.sites.length, 12); const none = {}; Boards.prototype.found.call(self, b, none, [{ url: 'nope' }], 'found'); assert.equal(none.sites, undefined)
})
test('pictures of websites never come from this computer, and robot checks are not kept', async t => {
  let hits = 0; const s = createServer((q, r) => { hits++; r.end('<title>Secret</title>' + 'private words '.repeat(30)) }); await new Promise(r => s.listen(0, '127.0.0.1', r)); const p = new Peek(); t.after(async () => { p.stop(); s.close(); await closeBrowser() })
  for (const u of [`http://127.0.0.1:${s.address().port}/`, `http://localhost:${s.address().port}/`, 'http://192.168.1.1/', 'file:///etc/passwd']) assert.equal(await p.look(u), null); assert.equal(hits, 0); assert.ok(useless('Just a moment...', 'x'.repeat(99))); assert.ok(gone(404)); assert.ok(gone(200, 'Page not found | Site')); assert.ok(!gone(403)); assert.ok(!gone(200, '404 ways'.slice(4))); assert.ok(useless('Page', '')); assert.ok(useless('Access to this page has been denied', 'x'.repeat(99))); assert.ok(!useless('Octopus', 'x'.repeat(99))); assert.ok(searchPage('https://www.google.com/search?q=a')); assert.ok(!searchPage('https://google.com.evil.com/search')); assert.ok(!searchPage('https://a.com/search'))
})
test('commands are told as what they do', () => {
  const c = cardFor('bash', { command: "cat > index.html <<'EOF'\n<h1>Hi</h1>\nEOF" }, '/p'); assert.deepEqual([c.kind, c.op, c.path, c.text], ['file', 'write', 'index.html', '<h1>Hi</h1>']); assert.notEqual(cardFor('bash', { command: "cat > ../x <<'E'\na\nE" }, '/p').kind, 'file'); assert.equal(cardFor('bash', { command: 'cat a.txt' }, '/p').kind, 'look')
  assert.doesNotMatch(plainCommand('find . -path ./.git -prune -o -type f -print | head', '/p').say, /computer has/); const [s] = story([{ id: 'l', kind: 'look', title: 'rg --files -g x.csv', command: 'rg --files -g x.csv', state: 'failed', out: 'Exit code: 1', at: 1 }], '/p'); assert.equal(s.state, 'ok'); assert.match(s.sub, /Nothing like that/)
})
