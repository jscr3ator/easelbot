// Browser extensions: found, really run, and kept apart from everything else.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ExtensionWindow, extensionBrowser, findExtension } from '../server/extension.mjs'
import { closeBrowser } from '../server/shots.mjs'
import { checksOf } from '../public/plain.js'
import { mainOf } from '../public/layout.js'

const make = files => { const d = mkdtempSync(join(tmpdir(), 'easelbot-xt-')); for (const [f, t] of Object.entries(files)) writeFileSync(join(d, f), typeof t === 'string' ? t : JSON.stringify(t)); return d }, no = !extensionBrowser() && 'no full Chromium here'
const popup = { manifest_version: 3, name: 'Counter', version: '1', permissions: ['activeTab', 'scripting', 'tabs'], action: { default_popup: 'popup.html' } }
const page = '<body style="width:240px"><b id="n"></b><button id="go">Turn it red</button><input id="i" placeholder="Name"><script src="popup.js"></script>', js = `const tab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0]; chrome.tabs.query({}).then(t => { n.textContent = t.length + ' tabs' }); go.onclick = async () => { await chrome.scripting.executeScript({ target: { tabId: (await tab()).id }, func: () => { document.body.style.background = 'red' } }); go.textContent = 'It is red' }`
test.after(closeBrowser)

test('an extension is found by its manifest, a web app is not mistaken for one', () => {
  assert.equal(findExtension(make({ 'manifest.json': { name: 'A web app', start_url: '/' } })), null); const d = make({ 'manifest.json': popup }); assert.equal(findExtension(d), d); const o = make({}); mkdirSync(join(o, 'my-ext')); writeFileSync(join(o, 'my-ext', 'manifest.json'), JSON.stringify(popup)); assert.equal(findExtension(o), join(o, 'my-ext'))
})
test('its real button, popup and permissions work, and tabs are counted right', { skip: no }, async t => {
  const events = [], w = new ExtensionWindow({ dir: make({ 'manifest.json': popup, 'popup.html': page, 'popup.js': js }), send: e => events.push(e.type) }); t.after(() => w.close()); await w.open(); await w.click('icon'); assert.match(await w.read(), /1 tabs[\s\S]*Turn it red[\s\S]*No errors so far/)
  await w.click('p1'); assert.match(await w.read(), /It is red/); assert.equal(await w.page.evaluate(() => document.body.style.background), 'red'); await w.type('p2', 'Ada'); assert.match(await w.read(), /= "Ada"/)
  const s = await w.picture(); assert.ok(s.png.length > 9000); assert.ok(events.includes('cast') && events.includes('cursor')); const tmp = w.tmp; await w.hand({ do: 'click', x: 200, y: 400 }); assert.equal(w.popup, null); await w.hand({ do: 'click', x: 1249, y: 61 }); assert.ok(w.popup); await w.close(); assert.equal(existsSync(tmp), false)
})
test('a broken extension says why, and errors inside it are reported', { skip: no }, async t => {
  const a = new ExtensionWindow({ dir: make({ 'manifest.json': { ...popup, content_scripts: [{ matches: ['<all_urls>'], js: ['gone.js'] }] }, 'popup.html': page, 'popup.js': js }) }); t.after(() => a.close()); await assert.rejects(a.open(), /Chrome refused the extension.*gone\.js/)
  const b = new ExtensionWindow({ dir: make({ 'manifest.json': { ...popup, background: { service_worker: 'bg.js' }, content_scripts: [{ matches: ['<all_urls>'], js: ['c.js'] }] }, 'popup.html': page, 'popup.js': 'nothing.here()', 'c.js': 'setTimeout(() => missing.thing(), 50)', 'bg.js': 'console.error("bg is unhappy")' }) }); t.after(() => b.close()); await b.open(); await b.click('icon'); const r = await b.read(); assert.match(r, /In the popup: .*nothing is not defined/); assert.match(r, /On the page: .*missing is not defined/); assert.match(r, /bg is unhappy/)
})
test('it reaches nothing on this computer, and brings no files from outside the project', { skip: no }, async t => {
  let hits = 0; const s = createServer((q, r) => { hits++; r.end('private') }); await new Promise(r => s.listen(0, '127.0.0.1', r)); const at = `http://127.0.0.1:${s.address().port}/`, d = make({ 'manifest.json': { ...popup, host_permissions: ['<all_urls>'] }, 'popup.html': page, 'popup.js': `fetch('${at}').then(r => r.text()).then(x => { n.textContent = 'got ' + x }, () => { n.textContent = 'blocked' })` }); symlinkSync('/etc/hostname', join(d, 'link.txt'))
  const w = new ExtensionWindow({ dir: d }); t.after(() => { s.close(); return w.close() }); await w.open([at, 'file:///etc/hostname', 'chrome://version']); assert.equal(existsSync(join(w.copy, 'link.txt')), false); await w.click('icon'); assert.doesNotMatch(await w.read(), /got private/); assert.equal(hits, 0)
})
test('test runs become a list of checks, and the tool is started, not its tests', () => {
  assert.deepEqual(checksOf({ command: 'npm test', out: 'TAP\nok 1 - adds notes\nnot ok 2 - deletes a note\n# pass 1\n# fail 1' }), { good: 1, bad: 1, list: [{ name: 'Deletes a note', ok: false }, { name: 'Adds notes', ok: true }] }); assert.deepEqual(checksOf({ command: 'python3 -m unittest -v', out: 'test_empty_folder (t.T.test_empty_folder) ... ok\n\nRan 1 test in 0.1s\n\nOK' }), { good: 1, bad: 0, list: [{ name: 'Empty folder', ok: true }] }); assert.equal(checksOf({ command: 'pytest -q', out: '.... 4 passed in 0.02s' }).good, 4); assert.equal(checksOf({ command: 'python3 app.py', out: '3 passed' }), null)
  assert.equal(mainOf(['find.py', 'test_find.py']), 'find.py'); assert.equal(mainOf(['server.js', 'util.js', 'server.test.js']), 'server.js'); assert.equal(mainOf(['a.md']), undefined)
})
test('a page with its own server gets that server, on a free port, and the newest version of it', async t => {
  const { needsServer, restartDev, serverFile, startDev, stopAllDev } = await import('../server/preview.mjs'), code = v => `require('http').createServer((q, r) => r.end('version ${v}')).listen(process.env.PORT)`
  const d = make({ 'server.js': code(1), 'index.html': '<script>fetch("/votes")</script>' }); assert.equal(serverFile(d).file, 'server.js'); assert.equal(needsServer(d), true); assert.equal(needsServer(make({ 'server.js': code(1), 'index.html': '<h1>Hi</h1>' })), false); assert.equal(needsServer(make({ 'index.html': '<script>fetch("/votes")</script>' })), false)
  t.after(() => stopAllDev()); const get = async u => (await fetch(u)).text(); assert.equal(await get(await startDev(d)), 'version 1'); writeFileSync(join(d, 'server.js'), code(2)); assert.equal(await get(await restartDev(d)), 'version 2')
  await assert.rejects(startDev(make({ 'server.js': "require('http').createServer(); throw new Error('no luck')" })), /did not start.*no luck/)
})
test('what it changes further down the page is brought into view and told', { skip: no }, async t => {
  const w = new ExtensionWindow({ dir: make({ 'manifest.json': popup, 'popup.html': page, 'popup.js': `go.onclick = async () => { const [x] = await chrome.tabs.query({ active: true, currentWindow: true }); await chrome.scripting.executeScript({ target: { tabId: x.id }, func: () => { const m = document.createElement('mark'); m.textContent = 'Found it'; document.body.append(m) } }) }` }) }); t.after(() => w.close()); assert.equal(w.ready, false); await w.open(); assert.equal(w.ready, true); await w.click('icon'); await w.read(); assert.match(await w.click('p1'), /one element was added.*Found it.*scrolled there/); assert.ok(await w.page.evaluate(() => scrollY) > 0)
})
test('agents are told the names their tools really have', async () => { const { toolNames } = await import('../server/tools.mjs'); assert.equal(toolNames('use canvas_extension_open, then canvas_app_click on the canvas'), 'use mcp__canvas__extension_open, then mcp__canvas__app_click on the canvas'); assert.equal(toolNames(undefined), '') })
test('running tests is called checking, whichever tool does it', async () => { const { plainCommand } = await import('../public/plain.js'); for (const c of ['python3 -m unittest -v test_dupefind 2>&1 | tail -20', 'go test ./...', 'cargo test', 'npm test', 'pytest -q']) assert.equal(plainCommand(c, '/p').say, 'Checked that everything works', c) })
