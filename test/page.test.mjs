import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { pageOf } from '../server/preview.mjs'
import { closeBrowser, takeShot } from '../server/shots.mjs'
test('a code file is never taken for the page', () => { const o = 'http://127.0.0.1:20022'; for (const p of ['/vendor/addons/environments/RoomEnvironment.js', '/src/game.js', '/data.json', '/styles.css', '/api/state']) assert.equal(pageOf(o + p), o + '/', p); for (const p of ['/', '/shop', '/about.html', '/admin/users']) assert.equal(pageOf(o + p), o + p, p); assert.equal(pageOf(null), null) })
test('pictures are taken of pages, not of code, data or missing addresses', async () => {
  const s = createServer((q, r) => { const t = { '/': 'text/html', '/a.js': 'text/javascript', '/list': 'application/json', '/plain': 'text/plain' }[q.url]; r.writeHead(t ? 200 : 404, { 'content-type': t || 'text/html' }); r.end(t === 'text/html' ? '<h1>Hi</h1>' : '{"a":1}') }); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); const o = `http://127.0.0.1:${s.address().port}`
  try { assert.ok((await takeShot(o + '/')).png.length > 500); for (const p of ['/a.js', '/list', '/plain', '/gone']) await assert.rejects(takeShot(o + p), e => e.noPage === true, p) } finally { s.close(); await closeBrowser() }
})
test('the picture shows the page, not its loading screen', async () => {
  const s = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<style>body{margin:0}#loading{position:fixed;inset:0;background:#000;color:#fff}</style><h1>The room</h1><div id=loading>Loading 40%</div><script>setTimeout(() => loading.remove(), 2500)</script>') }); await new Promise(ok => s.listen(0, '127.0.0.1', ok))
  try { const { elements } = await takeShot(`http://127.0.0.1:${s.address().port}/`); assert.ok(!elements.some(e => /Loading/.test(e.text))); assert.ok(elements.some(e => e.text === 'The room')) } finally { s.close(); await closeBrowser() }
})
