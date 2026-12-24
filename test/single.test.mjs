// A page saved as one file has to work with nothing around it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { single } from '../server/single.mjs'
import { getBrowser } from '../server/shots.mjs'
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const make = files => { const d = mkdtempSync(join(tmpdir(), 'easelbot-one-')); for (const [n, t] of Object.entries(files)) { mkdirSync(join(d, n, '..'), { recursive: true }); writeFileSync(join(d, n), t) } return d }

test('styles, pictures and scripts that use each other all work from the one file', async () => {
  const d = make({ 'index.html': '<!doctype html><html><head><link rel="stylesheet" href="css/a.css"><script defer src="old.js"></script></head><body><img id="p" src="img/a.png"><b id="b">x</b><script type="module" src="/js/main.js"></script></body></html>', 'css/a.css': '@import "b.css";#b{background:url(../img/a.png)}', 'css/b.css': '#b{color:rgb(1,2,3)}', 'img/a.png': png, 'js/main.js': 'import { word } from "./word.js"; const m = await import("./late.js"); document.querySelector("#b").textContent = word + m.x', 'js/word.js': 'import "./late.js"; export const word = "</script>ok "', 'js/late.js': 'export const x = "late $&"', 'old.js': 'window.old = !!document.querySelector("#b")' })
  const r = single(d); assert.deepEqual([r.net, r.missing, r.pages], [[], [], []]); const out = join(make({ 'saved.html': r.html }), 'saved.html'); rmSync(d, { recursive: true })
  const b = await getBrowser(), c = await b.newContext({ offline: true }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto('file://' + out); await p.waitForFunction(() => document.querySelector('#b').textContent !== 'x', null, { timeout: 5000 })
  assert.deepEqual(await p.evaluate(() => { const e = document.querySelector('#b'), s = getComputedStyle(e); return [e.textContent, s.color, s.backgroundImage.startsWith('url("data:image/png'), document.querySelector('#p').naturalWidth, window.old] }), ['</script>ok late $&', 'rgb(1, 2, 3)', true, 1, true]); assert.deepEqual(errs, []); await b.close()
})
test('it never reaches outside the project or takes files with keys, and says what is not inside', () => {
  const o = make({ 'secret.txt': 'TOPSECRET' }), d = make({ 'index.html': '<img src="../../etc/hostname"><img src="link.png"><img src=".env"><link rel="stylesheet" href="https://fonts.example.com/x.css"><a href="about.html">About</a><img src="gone.png">', '.env': 'KEY=TOPSECRET', 'about.html': 'hi' }); symlinkSync(join(o, 'secret.txt'), join(d, 'link.png'))
  const r = single(d); assert.ok(!r.html.includes('TOPSECRET') && !r.html.includes(Buffer.from('TOPSECRET').toString('base64')) && !r.html.includes('base64')); assert.deepEqual(r.net, ['fonts.example.com']); assert.equal(r.missing.length, 4); assert.deepEqual(r.pages, ['about.html'])
  assert.throws(() => single(make({ 'a.py': '' })), /no page/); assert.throws(() => single(make({ 'index.html': '<script type="module" src="/src/main.tsx"></script>' })), /built/)
  assert.match(single(make({ 'index.html': '<script type="module" src="/src/main.tsx"></script>', 'dist/index.html': 'BUILT' })).html, /BUILT/)
})
