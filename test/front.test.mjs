import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { frontOf, madeAlone, pageAt, resolvePreview, restartDev, serveFolder, startDev, stopAllDev } from '../server/preview.mjs'
import { closeBrowser, takeShot } from '../server/shots.mjs'

const made = [], project = (t, files) => { const dir = mkdtempSync(join(tmpdir(), 'easelbot-front-')); made.push(dir); for (const [f, s] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), s) } return dir }
const get = (url, headers = {}) => fetch(url, { redirect: 'manual', headers: { accept: 'text/html', ...headers } }).then(async r => ({ status: r.status, text: await r.text(), to: r.headers.get('location') }))
const server = body => `require('http').createServer((q,r)=>{${body}}).listen(process.env.PORT,'127.0.0.1')`
// The servers stop first: Windows does not delete a folder that a program still runs in.
test.after(async () => { stopAllDev(); await closeBrowser(); for (const dir of made) rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) })

test('links without .html work, folders keep their own files, and a missing page says so kindly', async t => {
  const dir = project(t, { 'index.html': '<h1>Front</h1>', 'about.html': '<h1>About</h1>', 'shop/index.html': '<h1>Shop</h1>', '.env': 'SECRET', 'index.htmlx/a.txt': 'x' }), url = await serveFolder(dir)
  assert.match((await get(url + 'about')).text, /About/)
  const shop = await get(url + 'shop?a=1'); assert.deepEqual([shop.status, shop.to], [302, '/shop/?a=1'])
  assert.match((await get(url + 'shop/')).text, /Shop/)
  const gone = await get(url + 'nothing'); assert.equal(gone.status, 404); assert.match(gone.text, /not made yet/)
  const hidden = await get(url + '.env'); assert.equal(hidden.status, 404); assert.doesNotMatch(hidden.text, /SECRET/)
  assert.deepEqual(pageAt(dir, '//shop'), { to: '/shop/' }) // never an address somewhere else
})

test('a finished app draws every address from its front page', async t => {
  const dir = project(t, { 'dist/index.html': '<h1>App</h1>' }), url = await serveFolder(join(dir, 'dist'))
  assert.match((await get(url + 'settings/me')).text, /App/); const lost = await get(url + 'data.json', { accept: '*/*' }); assert.deepEqual([lost.status, lost.text], [404, '']); assert.equal((await get(url + 'lost.js')).status, 404); assert.equal((await get(url + 'data', { accept: '*/*' })).status, 404)
})

test('a server that only answers questions is shown with its page in front', async t => {
  const dir = project(t, { 'server.js': server(`if(q.url==='/api/tea')return r.end('mint '+q.method+' '+(q.headers.origin||''));r.writeHead(404);r.end('Not found')`), 'index.html': '<h1>Tea</h1>', '.env': 'SECRET' })
  const own = await startDev(dir), url = await frontOf(dir, own); assert.notEqual(url, own); assert.equal(await frontOf(dir, url), url)
  assert.match((await get(url)).text, /Tea/); assert.equal((await get(url + 'api/tea')).text, 'mint GET ')
  const post = await fetch(url + 'api/tea', { method: 'POST', headers: { origin: new URL(url).origin } }); assert.equal(await post.text(), 'mint POST ' + new URL(own).origin)
  assert.equal((await fetch(url + 'api/tea', { method: 'POST', headers: { origin: 'https://evil.example' } })).status, 403)
  const other = await new Promise(ok => request(url + 'api/tea', { headers: { host: 'evil.example' } }, r => ok(r.statusCode)).end()); assert.equal(other, 404)
  assert.doesNotMatch((await get(url + '.env')).text, /SECRET/)
})

test('a server with no page at all is said to have none, and one with a page is left alone', async t => {
  const none = project(t, { 'server.js': server(`r.writeHead(404);r.end('Not found')`) }), some = project(t, { 'server.js': server(`r.setHeader('content-type','text/html');r.end('<h1>Mine</h1>')`), 'index.html': 'other' })
  assert.equal(await frontOf(none, await startDev(none)), null); const url = await startDev(some); assert.equal(await frontOf(some, url), url)
})

test('a server that starts again is the new one, at the address it had', async t => {
  const page = x => server(`r.setHeader('content-type','text/html');r.end('<h1>${x}</h1>')`), dir = project(t, { 'server.js': page('Old') }), url = await startDev(dir); assert.match((await get(url)).text, /Old/)
  writeFileSync(join(dir, 'server.js'), page('New')); assert.equal(await restartDev(dir), url); assert.match((await get(url)).text, /New/)
})

test('a page that is not called index is found, parts of other programs are not', async t => {
  const dir = project(t, { 'menu.html': '<h1>Menu</h1>', 'site/index.html': '<h1>Site</h1>', 'templates/mail.html': 'x', 'ext/manifest.json': '{"manifest_version":3}', 'ext/ui/popup.html': 'x' }), b = (...files) => ({ dir, turns: [{ files }] })
  assert.match((await get((await resolvePreview(b('menu.html'))).url)).text, /Menu/); assert.match((await get((await resolvePreview(b('site/index.html'))).url)).text, /Site/)
  assert.equal(madeAlone(b('templates/mail.html', 'ext/ui/popup.html', '../x.html')), null)
})

test('a page that scrolls inside a part of itself is pictured whole', async t => {
  const rows = Array.from({ length: 60 }, (_, i) => `<p style="height:40px;margin:0">Row ${i}</p>`).join('')
  const dir = project(t, { 'app.html': `<style>*{box-sizing:border-box}body{margin:0;height:100vh;display:flex;overflow:hidden}nav{width:200px;background:#eee}main{flex:1;overflow-y:auto}</style><nav>Menu</nav><main>${rows}</main>`,
    'abs.html': `<style>body{margin:0}#a{position:fixed;inset:0;overflow:auto}</style><div id="a">${rows}</div>`,
    'snap.html': `<style>body{margin:0}main{height:100vh;overflow-y:scroll;scroll-snap-type:y mandatory}section{height:100%}</style><main><section>A</section><section>B</section><section>C</section></main>`,
    'over.html': `<style>body{margin:0;height:100vh;overflow:hidden}h1{height:60px;margin:0}main{height:100vh;overflow-y:auto}</style><h1>Tall</h1><main>${rows}</main>`,
    'half.html': `<style>*{box-sizing:border-box}body{margin:0;height:100vh;display:grid;grid-template-columns:5fr 4fr;overflow:hidden}ul{margin:0;overflow-y:auto}</style><h1>Tea</h1><ul>${rows}</ul>`,
    'menu.html': `<style>*{box-sizing:border-box}body{margin:0;height:100vh;display:grid;grid-template-columns:300px 1fr;overflow:hidden}ul{margin:0;overflow-y:auto}</style><ul>${rows}</ul><h1>Tea</h1>`,
    'plain.html': `<style>body{margin:0}</style>${rows}`, 'short.html': '<h1>Short</h1>' }), url = await serveFolder(dir)
  const tall = async f => { const s = await takeShot(url + f); return [s.height, s.elements.filter(e => /^Row/.test(e.text) && e.tag === 'p').length] }
  assert.deepEqual(await tall('app.html'), [2400, 60]); assert.deepEqual(await tall('abs.html'), [2400, 60]); assert.deepEqual(await tall('over.html'), [2460, 60]); assert.deepEqual(await tall('half.html'), [2400, 60]); assert.equal((await tall('menu.html'))[0], 800); assert.deepEqual(await tall('plain.html'), [2400, 60])
  assert.equal((await tall('snap.html'))[0], 2400); assert.equal((await tall('short.html'))[0], 800)
})
