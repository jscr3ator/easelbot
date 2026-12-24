import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer, get, Server } from 'node:http'
import { once } from 'node:events'
import { gzipSync, brotliCompressSync, deflateSync } from 'node:zlib'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { Studio } from '../server/studio.mjs'
import { accept } from '../server/socket.mjs'
import { refuse } from '../server/people.mjs'

function setup(t) {
  const home = mkdtempSync(resolve('.studio-test-')), dir = join(home, 'one'), frame = join(home, 'stand-in.js')
  const b = { id: 'one', dir }, other = { id: 'two', dir: join(home, 'two') }
  mkdirSync(dir); mkdirSync(other.dir)
  writeFileSync(frame, 'window.frameLoaded = true')
  const shots = [], boards = { get: id => id === b.id ? b : other, live: new Map(), capture: board => shots.push(board.id) }
  const studio = new Studio(boards, frame)
  t.after(() => { studio.close(); rmSync(home, { recursive: true, force: true }) })
  const act = (action, changes, id = b.id) => studio.act(id, { do: action, changes })
  const put = (path, s) => writeFileSync(join(dir, path), s), read = path => readFileSync(join(dir, path), 'utf8')
  return { home, dir, b, other, studio, shots, boards, act, put, read }
}

const rule = (id, before, after, extra) => ({ kind: 'rule', id, sheet: 'main.css', selector: '.box', property: 'color', before, after, ...extra })
const text = (id, before, after, path = 'index.html') => ({ kind: 'text', id, before, after, path })
const token = (id, name, before, after) => ({ kind: 'token', id, name, before, after })

test('CSS locations survive comments, nesting, at rules, duplicate selectors and CRLF', async t => {
  const { act, put, read, b, shots } = setup(t)
  const css = [
    '/* } .box{ */ @charset "utf-8";@layer base,ui;',
    '@layer base{html{--ink: #123;--gap:8px;--twice:1}:root{--twice:2}}',
    '.box{color:blue;background:var(--ink)}',
    '@media (min-width:600px){:root{--ink:pink}@layer ui{.box{color:green;&:hover{color:gold}}}}',
    '.box{content:"😺; } \\" var(--ink)"; color: red; color:/* { */#fff /* } */ !important; margin:var(--gap)}',
    '.empty{}'
  ].join('\r\n')
  put('main.css', css)
  const opened = await act('open')
  assert.deepEqual(opened.tokens.find(x => x.name === '--ink'), { name: '--ink', file: 'main.css', value: '#123', kind: 'color', uses: 1 })
  assert.equal(opened.tokens.find(x => x.name === '--gap').kind, 'size')
  const media = '(min-width: 600px)'
  const out = await act('save', [
    token(1, '--ink', '#123', '#456'), rule(2, '#fff', 'teal'), rule(3, 'green', 'plum', { media }),
    rule(4, 'gold', 'red', { selector: '&:hover', media }), rule(5, '', 'lime', { selector: '.empty' }),
    rule(6, 'blue', 'red'), token(7, '--twice', '2', '3'), rule(8, 'green', 'red', { media: 'print' })
  ])
  assert.deepEqual(out.saved, [1, 2, 3, 4, 5])
  assert.deepEqual(out.ask.map(x => x.id), [6, 7, 8])
  assert.equal(read('main.css'), css.replace('#123', '#456').replace('#fff', 'teal').replace('green', 'plum').replace('gold', 'red').replace('.empty{}', '.empty{color:lime;}'))
  assert.match(b.heard[0], /^The person changed by hand: .*main.css/)
  assert.deepEqual(shots, ['one'])
  assert.equal((await act('undo')).redo, 1)
  assert.equal(read('main.css'), css)
  assert.equal((await act('redo')).undo, 1)
  assert.ok(read('main.css').includes('teal'))
})

test('one decoded text node, one image and numbered inline style, with exact surrounding bytes', async t => {
  const { act, put, read } = setup(t)
  const src = '<style>p{color:red}</style>\r\n<STYLE>p{color:blue}</STYLE>'
    + '<!-- Öl &amp; 😺 --><script>Öl & 😺</script><style>Öl & 😺</style>'
    + '<p title="a > b" data-x="Öl & 😺">\r\n  &Ouml;l &amp; &#x1F63A;  </p><b>Hi</b><i>Hi</i><img alt="a >" src=old.png>'
  put('index.html', src); put('new.png', 'image')
  const result = await act('save', [
    text(1, 'Öl & 😺', 'München <3 & 😺'), text(2, 'Hi', 'Bye'), text(3, 'a > b', 'test'),
    rule(4, 'blue', 'green', { sheet: 'index.html#style1', selector: 'p' }),
    { id: 5, kind: 'image', path: 'index.html', before: 'old.png', after: 'new.png' },
    { id: 6, kind: 'image', path: 'index.html', before: 'old.png', after: 'missing.png' }
  ])
  assert.deepEqual(result.saved, [1, 4, 5])
  assert.equal(read('index.html'), src.replace('&Ouml;l &amp; &#x1F63A;', 'München &lt;3 &amp; 😺').replace('blue', 'green').replace('old.png', '"new.png"'))
  await act('undo')
  assert.equal(read('index.html'), src)
})

test('only known files and safe values, including a link swapped before undo', async t => {
  const { act, put, read, home, dir } = setup(t)
  execFileSync('git', ['init', '-q'], { cwd: dir })
  put('.gitignore', 'generated.css\n')
  const css = '.box{color:red}'
  put('../outside.css', css); put('main.css', css); put('generated.css', css); put('.secret.css', css)
  symlinkSync(join(home, 'outside.css'), join(dir, 'link.css'))
  for (const name of ['dist', 'node_modules', '.private']) { mkdirSync(join(dir, name)); put(name + '/a.css', css) }
  const paths = ['../outside.css', 'link.css', 'generated.css', '.secret.css', 'dist/a.css', 'node_modules/a.css', '.private/a.css', '/main.css', 'x/../main.css']
  const values = ['{', '}', ';', '<', 'url(//bad.example/a)', 'URL( "https://bad.example" )', 'expression(x)', 'u\\72l(//bad)', '/*', 'x'.repeat(301)]
  const result = await act('save', [...paths.map(sheet => rule(sheet, 'red', 'blue', { sheet })), ...values.map(v => rule(v, 'red', v))])
  assert.equal(result.ask.length, paths.length + values.length)
  assert.equal(read('../outside.css'), css)
  assert.equal((await act('save', [rule(1, 'red', 'blue')])).undo, 1)
  rmSync(join(dir, 'main.css')); symlinkSync(join(home, 'outside.css'), join(dir, 'main.css'))
  await assert.rejects(act('undo'), { status: 409 })
  assert.equal(read('../outside.css'), css)
})

test('history checks every file before writing, and stays separate from the other board', async t => {
  const { act, put, read, b, boards } = setup(t)
  put('index.html', '<i>One</i>'); put('main.css', '.box{color:red}')
  const changes = [text(1, 'One', 'Two'), rule(2, 'red', 'blue')]
  boards.live.set(b.id, {})
  await assert.rejects(act('save', changes), { status: 409, message: 'Wait until the agent is done, then save.' })
  boards.live.clear()
  await act('save', changes)
  assert.equal((await act('undo', null, 'two')).redo, 0)
  put('main.css', 'someone else')
  await assert.rejects(act('undo'), { status: 409 })
  assert.equal(read('index.html'), '<i>Two</i>')
  put('main.css', '.box{color:blue}')
  await act('undo')
  put('index.html', 'different')
  await assert.rejects(act('redo'), { status: 409 })
  assert.equal(read('main.css'), '.box{color:red}')
})

test('framework changes need one unambiguous source text node', async t => {
  const { act, put, read } = setup(t)
  put('app.tsx', 'export default () => <p>One</p>')
  put('other.vue', '<template><p>One</p></template>')
  put('main.css', '.box{color:red}')
  const changes = [text(1, 'One', 'Two'), rule(2, 'red', 'blue')]
  assert.equal((await act('save', changes)).ask.length, 2)
  put('other.vue', '<template><p>Three</p></template>')
  assert.deepEqual((await act('save', changes)).saved, [1])
  assert.equal(read('app.tsx'), 'export default () => <p>Two</p>')
})

test('even a guest allowed to run their own agent cannot use any studio action', () => {
  const board = { id: '0123456789abcdef' }
  for (const role of ['watch', 'comment', 'ask']) for (const action of ['open', 'save', 'undo', 'redo', 'close']) {
    const guest = { role, boards: [board.id], own: true }
    assert.ok(refuse(guest, 'POST', '/api/boards/' + board.id + '/studio', { board, do: action }))
  }
})

test('two loopback proxies inject HTML only, forward upgrades and close on shutdown', { timeout: 5000 }, async t => {
  const { b, other, act, studio } = setup(t)
  const html = '<!doctype html><head><!-- </head> --><script>let x="</head>"</script>'
    + '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'"></head><body>Grüße 😺</body>'
  const tag = '<script src="/__easelbot/frame.js"></script>'
  const compressed = { '/gzip': gzipSync, '/br': brotliCompressSync, '/deflate': deflateSync }
  const dev = createServer((q, r) => {
    if (q.url === '/asset') return r.writeHead(200, { 'content-type': 'image/png' }).end(Buffer.from([0, 255, 123]))
    r.setHeader('content-security-policy', "default-src 'none'")
    r.setHeader('x-frame-options', 'DENY')
    r.setHeader('content-type', 'text/html; charset=utf-8')
    if (compressed[q.url]) {
      const data = compressed[q.url](html)
      r.setHeader('content-encoding', q.url.slice(1))
      r.setHeader('content-length', data.length)
      return r.end(data)
    }
    if (q.url === '/other') return r.end('<body class="x">Two</body>')
    const data = Buffer.from(html)
    r.write(data.subarray(0, data.length - 9))
    r.end(data.subarray(data.length - 9))
  })
  dev.on('upgrade', (q, socket) => accept(q, socket, (first, client) => { client.send({ path: q.url, first }); return true }))
  dev.listen(0, '127.0.0.1')
  await once(dev, 'listening')
  t.after(() => { dev.close(); dev.closeAllConnections() })
  b.previewURL = 'http://127.0.0.1:' + dev.address().port + '/'
  other.previewURL = b.previewURL + 'other'
  const [a, z] = await Promise.all([act('open'), act('open', null, other.id)])
  assert.notEqual(new URL(a.url).port, new URL(z.url).port)
  assert.notEqual(a.token, z.token)
  assert.equal(await (await fetch(z.url)).text(), '<body class="x">' + tag + 'Two</body>')
  assert.equal(await (await fetch(a.url + '__easelbot/frame.js')).text(), 'window.frameLoaded = true')
  const original = await fetch(b.previewURL)
  assert.equal(original.headers.get('x-frame-options'), 'DENY')
  assert.equal(await original.text(), html)
  for (const path of ['', 'gzip', 'br', 'deflate']) {
    const res = await fetch(a.url + path)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    for (const h of ['content-encoding', 'x-frame-options']) assert.equal(res.headers.get(h), null)
    assert.match(res.headers.get('content-security-policy'), /^frame-ancestors [^;]*$/) // the page's own rules are gone, only who may frame it is left
    assert.equal(await res.text(), html.slice(0, html.indexOf('<meta')) + tag + '</head><body>Grüße 😺</body>')
  }
  assert.deepEqual(Buffer.from(await (await fetch(a.url + 'asset')).arrayBuffer()), Buffer.from([0, 255, 123]))
  const [denied] = await once(get(a.url, { headers: { host: 'elsewhere.test' } }), 'response')
  denied.resume()
  assert.equal(denied.statusCode, 403)
  const socket = new WebSocket(a.url.replace('http:', 'ws:') + 'hot?x=1')
  await once(socket, 'open')
  socket.send(JSON.stringify('hello'))
  const [reply] = await once(socket, 'message')
  assert.deepEqual(JSON.parse(reply.data), { path: '/hot?x=1', first: 'hello' })
  await act('close')
  assert.equal((await act('open')).url, a.url)
  const closed = once(socket, 'close')
  studio.close()
  await closed
  for (const url of [a.url, z.url]) await assert.rejects(fetch(url))
})

test('plain folders refuse hidden and linked files and close after a minute', async t => {
  const { act, put, home, dir } = setup(t)
  put('index.html', '<body>Hello</body>')
  put('.private', 'secret')
  put('../outside', 'private')
  symlinkSync(join(home, 'outside'), join(dir, 'leak'))
  symlinkSync(join(dir, '.private'), join(dir, 'alias'))
  // The ordinary preview server normally requests a stable port.
  const listen = Server.prototype.listen
  t.mock.method(Server.prototype, 'listen', function (port, ...args) {
    if (port !== 0) t.after(() => { this.close(); this.closeAllConnections() })
    return listen.call(this, 0, ...args)
  })
  const { url } = await act('open')
  assert.equal(await (await fetch(url)).text(), '<body><script src="/__easelbot/frame.js"></script>Hello</body>')
  for (const path of ['.private', 'alias', 'leak', '%2eprivate']) assert.equal((await fetch(url + path)).status, 404)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  await act('close')
  t.mock.timers.tick(59999)
  assert.equal((await fetch(url)).status, 200)
  t.mock.timers.tick(1)
  await new Promise(ok => setImmediate(ok))
  await assert.rejects(fetch(url))
})

test('paths in a public folder, encoded whitespace and selectors with quoted spaces', async t => {
  const { dir, put, read, act } = setup(t)
  mkdirSync(join(dir, 'public'))
  put('public/index.html', '<p>&nbsp; Hello &#32;</p>')
  put('public/main.css', '.a>.b[data-x="a  b"]{color:red}.a>.b[data-x="a b"]{color:red}')
  put('main.css', '.a>.b[data-x="a  b"]{color:red}')
  const { saved } = await act('save', [
    text('hello', 'Hello', 'Hi', '/'),
    rule('attrs', 'red', 'green', { selector: '.a > .b[data-x="a  b"]' })
  ])
  assert.deepEqual(saved, ['hello', 'attrs'])
  assert.equal(read('public/index.html'), '<p>&nbsp; Hi &#32;</p>')
  assert.equal(read('public/main.css'), '.a>.b[data-x="a  b"]{color:green}.a>.b[data-x="a b"]{color:red}')
  assert.equal(read('main.css'), '.a>.b[data-x="a  b"]{color:red}')
})

test('inline tokens, nested media declarations, and a new save after undo', async t => {
  const { put, read, act } = setup(t)
  put('page.htm', '<style>:root{--font:"Times New Roman"} .a{font-family:var(--font);@media print{color:red}}</style>')
  const { tokens } = await act('open')
  assert.deepEqual(tokens, [{ file: 'page.htm', name: '--font', value: '"Times New Roman"', kind: 'font', uses: 1 }])
  const edit = rule(1, 'red', 'green', { sheet: 'page.htm#style-0', selector: '.a', media: 'print' })
  assert.deepEqual((await act('save', [edit])).saved, [1])
  assert.ok(read('page.htm').includes('@media print{color:green}'))
  await act('undo')
  const changed = await act('save', [token(2, '--font', '"Times New Roman"', 'Arial')])
  assert.equal(changed.redo, 0)
  assert.deepEqual(changed.saved, [2])
  assert.ok(read('page.htm').includes('--font:Arial'))
})

test('JSX strings inside attributes and expressions stay untouched', async t => {
  const { put, read, act } = setup(t)
  const src = `export default () => <div title={'<b>Wrong</b>'}>{'<b>Also wrong</b>'}<i>Right</i></div>`
  put('app.jsx', src)
  const { saved } = await act('save', [text(1, 'Wrong', 'Oops'), text(2, 'Also wrong', 'Oops'), text(3, 'Right', 'Yes')])
  assert.deepEqual(saved, [3])
  assert.equal(read('app.jsx'), src.replace('Right', 'Yes'))
})

test('shutdown during open leaves no listener', async t => {
  const { b, studio, act } = setup(t)
  b.previewURL = 'http://127.0.0.1:0/'
  const pending = act('open')
  studio.close()
  await assert.rejects(pending, { status: 409 })
})

test('only Easelbot itself may show the page in a frame', async t => {
  const { createServer } = await import('node:http')
  const site = createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html', 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'" }).end('<!doctype html><title>Hi</title><p>Hi'))
  await new Promise(ok => site.listen(0, '127.0.0.1', ok)); const dir = mkdtempSync(join(tmpdir(), 'easelbot-frame-'))
  const { Studio } = await import('../server/studio.mjs'), b = { id: 'a', dir, status: 'ready', previewURL: `http://127.0.0.1:${site.address().port}/` }, s = new Studio({ get: () => b, reserved: () => [] }, undefined, 4321)
  t.after(() => { s.close(); site.close(); rmSync(dir, { recursive: true, force: true }) })
  const r = await fetch((await s.act('a', { do: 'open' })).url)
  assert.equal(r.headers.get('content-security-policy'), "frame-ancestors 'self' http://localhost:4321 http://127.0.0.1:4321"); assert.equal(r.headers.get('x-frame-options'), null)
})

test('a leftover .git above the project does not stop you from changing it', async t => {
  const home = mkdtempSync(join(tmpdir(), 'easelbot-stray-')), dir = join(home, 'site'); mkdirSync(join(home, '.git')); mkdirSync(dir); writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Hi</title><p>Hello there</p>')
  const b = { id: 'a', dir, status: 'ready' }, s = new Studio({ get: () => b, reserved: () => [], capture: async () => {}, touch() {}, save() {} }); t.after(() => { s.close(); rmSync(home, { recursive: true, force: true }) })
  assert.equal((await s.act('a', { do: 'open' })).files.length, 1)
  assert.deepEqual((await s.act('a', { do: 'save', changes: [{ id: 'x', kind: 'text', path: 'index.html', before: 'Hello there', after: 'Good evening' }] })).saved, ['x'])
  assert.match(readFileSync(join(dir, 'index.html'), 'utf8'), /<p>Good evening<\/p>/)
})

test('the same words twice: the one you meant is changed, and only when page and file agree', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'easelbot-twice-')), file = join(dir, 'index.html'), page = '<!doctype html><title>Hi</title><nav><a href="#p">Profile</a></nav><section id="p"><h2>Profile</h2></section>'; writeFileSync(file, page)
  const b = { id: 'a', dir, status: 'ready' }, s = new Studio({ get: () => b, reserved: () => [], capture: async () => {}, touch() {}, save() {} }); t.after(() => { s.close(); rmSync(dir, { recursive: true, force: true }) }); await s.act('a', { do: 'open' })
  const change = { id: 'x', kind: 'text', path: 'index.html', before: 'Profile', after: 'The rider' }
  for (const wrong of [{}, { nth: 1, count: 3, tag: 'h2' }, { nth: 0, count: 2, tag: 'h2' }]) assert.equal((await s.act('a', { do: 'save', changes: [{ ...change, ...wrong }] })).ask.length, 1)
  assert.equal(readFileSync(file, 'utf8'), page)
  assert.deepEqual((await s.act('a', { do: 'save', changes: [{ ...change, nth: 1, count: 2, tag: 'h2' }] })).saved, ['x'])
  assert.equal(readFileSync(file, 'utf8'), page.replace('<h2>Profile', '<h2>The rider'))
})

test('deleting takes out exactly one element, and only when the page and the file agree on which', async t => {
  const { act, put, read } = setup(t), cut = (id, tag, more = {}) => ({ id, kind: 'remove', path: 'index.html', before: '', after: 'Delete', tag, mark: '', cls: '', nth: 0, count: 1, said: '', ...more })
  const only = async (src, c) => { put('index.html', src); const r = await act('save', [c]); const now = read('index.html'); return r.saved.length ? now : (assert.equal(now, src), null) }
  assert.equal(await only('<p>a <b class=" x  y ">b</b> c</p>', cut(1, 'b', { cls: 'x y' })), '<p>a  c</p>')
  assert.equal(await only('<div>\r\n  <img src="a>b.png">\r\n  <i>c</i>\r\n</div>', cut(2, 'img')), '<div>\r\n  <i>c</i>\r\n</div>')
  // Comments, scripts and templates only look like elements.
  assert.equal(await only('<!-- <i>1</i> --><script>"<i>1</i>"</script><template><i>1</i></template><i>1</i>', cut(3, 'i')), '<!-- <i>1</i> --><script>"<i>1</i>"</script><template><i>1</i></template>')
  assert.equal(await only('<ul><li>a<li>b<li>c</ul>', cut(4, 'li', { nth: 1, count: 3, said: 'b' })), '<ul><li>a<li>c</ul>')
  assert.equal(await only('<p>one<div>two</div>', cut(5, 'p')), '<div>two</div>')
  assert.equal(await only('<a><svg id="s"><g><path d="M0"/><circle r="1"></g></svg></a>', cut(6, 'svg', { mark: 's' })), '<a></a>')
  const twice = '<i>a</i><i>b</i>'
  assert.equal(await only(twice, cut(7, 'i', { nth: 1, count: 2, said: 'b' })), '<i>a</i>')
  for (const c of [cut(8, 'i'), cut(8, 'i', { nth: 1, count: 2, said: 'a' }), cut(8, 'i', { nth: 2, count: 2 }), cut(8, 'i', { nth: -1, count: 2 }), cut(8, 'i', { nth: 0, count: 2, said: 'a', path: '../index.html' }), cut(8, 'i', { nth: 0, count: 2, said: 'a', path: '.git/index.html' })]) assert.equal(await only(twice, c), null)
  for (const src of ['<b>never closed', '<section><b><div></b></div></section>', '<b><p><i><div>x</div></i></p></b>']) assert.equal(await only(src, cut(9, 'b')), null)
  assert.equal(await only('<html><body>a</body></html>', cut(10, 'body')), null)
  put('App.jsx', 'export default () => <i>a</i>'); assert.equal(await only('<div id="root"></div>', cut(11, 'div', { mark: 'root' })), null)
})

test('a deletion takes the changes inside it along, and undo brings all of it back', async t => {
  const { act, put, read } = setup(t), src = '<main>\n  <section id="a">\n    <h2>Hello</h2>\n  </section>\n  <p>Stay</p>\n</main>'
  put('index.html', src)
  const out = await act('save', [text(1, 'Hello', 'Bye'), { id: 2, kind: 'remove', path: 'index.html', before: '', after: 'Delete', tag: 'section', mark: 'a', cls: '', nth: 0, count: 1, said: 'Hello' }, text(3, 'Stay', 'Stayed'), { id: 4, kind: 'remove', path: 'index.html', before: '', after: 'Delete', tag: 'h2', mark: '', cls: '', nth: 0, count: 1, said: 'Hello' }])
  assert.deepEqual([...out.saved].sort(), [1, 2, 3, 4]); assert.equal(out.moved, true); assert.equal(read('index.html'), '<main>\n  <p>Stayed</p>\n</main>')
  assert.equal((await act('undo')).moved, true); assert.equal(read('index.html'), src)
})
