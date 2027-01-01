// Add-ons: what they say about themselves, the box they run in, the websites they may read and the answers they get.
import test from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Addons, aboutOf, box, boxed, reach, shaped, wantsPage } from '../server/addons.mjs'
const folder = (t, files) => { const d = mkdtempSync(join(tmpdir(), 'addon-')); t.after(() => rmSync(d, { recursive: true, force: true })); for (const [f, x] of Object.entries(files)) writeFileSync(join(d, f), x); return d }
test('odd things in addon.json are left out, and broken ones are named', t => {
  const m = aboutOf(folder(t, { 'addon.json': JSON.stringify({ name: ' My  page ', as: 'window', width: 99999, icon: '<b>', sites: ['https://API.github.com/x', 'localhost', '127.0.0.1', 'a b', 5], ai: 'yes', canvas: true }) }))
  assert.deepEqual(m, { name: 'My page', about: '', as: 'page', width: 720, icon: 'puzzle', sites: ['api.github.com'], ai: false, canvas: true }); assert.match(aboutOf(folder(t, { 'addon.json': '{name:' })).wrong, /not valid/)
})
test('what it saved can not break out of its page', () => {
  const h = boxed('<html><head><title>x</title></head></html>', { data: { a: '</script><script>alert(1)</script>$&' } }); assert.equal(h.match(/<script>/g).length, 1); assert.ok(h.includes('$&')); assert.ok(h.indexOf('__easel') < h.indexOf('<title>'))
  for (const p of ["default-src 'none'", "connect-src 'none'", 'sandbox allow-scripts']) assert.ok(box.includes(p)); assert.doesNotMatch(box, /same-origin|https:|top-navigation/)
})
test('it reads only from websites it named, never from this computer or the network at home', async () => {
  await assert.rejects(reach('https://other.example/', ['api.github.com']), e => e.status === 403 && /other\.example is not in/.test(e.message)); await assert.rejects(reach('file:///etc/passwd', []), /Only web addresses/); await assert.rejects(reach('https://a:b@api.github.com/', ['api.github.com']), /can not be read/)
  for (const u of ['http://localhost/', 'http://127.0.0.1/', 'http://192.168.0.1/', 'http://169.254.169.254/']) await assert.rejects(reach(u, [new URL(u).hostname]), /private network/)
})
test('an answer is put in the shape that was asked for', () => {
  assert.deepEqual(shaped('Here:\n```json\n{"names":["A",2,null],"n":"4"}\n```', { names: [''], n: 0, note: '' }), { names: ['A', '2'], n: 4, note: '' }); assert.deepEqual(shaped('[{"t":"x"}]', [{ t: '', ok: false }]), [{ t: 'x', ok: false }]); assert.equal(shaped('I can not', { a: '' }), null)
  assert.ok(wantsPage('make me a seperate page for my ui catalogue')); assert.ok(!wantsPage('github stars card'))
})
test('nothing outside is given before the person allowed it, and never more than was asked for', async t => {
  const home = folder(t, {}), said = [], b = { boards: new Map([['tea', { id: 'tea', title: 'Tea', turns: [{ text: 'A tea shop' }], frames: [], model: { id: 'm' }, dir: home }]]) }, a = new Addons({ home, boards: b, emit: m => said.push(m), think: async () => 'Hello' }), dir = folder(t, { 'index.html': '<!doctype html><head><title>x</title></head><p>Hi</p>', 'addon.json': JSON.stringify({ name: 'Hi', as: 'card', ai: true, sites: ['api.github.com'] }) })
  a.list.push({ id: 'one', key: 'k'.repeat(32), dir, at: 1, allow: { sites: [], ai: false, canvas: false } }); await assert.rejects(a.run('one', 'save', { key: 'a', value: 1 }), /Add it first/); assert.equal(a.page('k'.repeat(32)), null); a.keep('one')
  await assert.rejects(a.run('one', 'ask', { words: 'x' }), e => e.need?.what === 'ai'); await assert.rejects(a.run('one', 'get', { url: 'https://api.github.com/' }), e => e.need?.site === 'api.github.com'); await assert.rejects(a.run('one', 'canvas', { from: 'tea' }), /did not say so/); assert.throws(() => a.allow('one', { what: 'canvas' }), /never said/); assert.throws(() => a.allow('one', { what: 'site', site: 'evil.example' }), /never said/)
  a.allow('one', { what: 'ai' }); for (let n = 0; n < 8; n++) assert.equal((await a.run('one', 'ask', { words: 'x' })).value, 'Hello'); await assert.rejects(a.run('one', 'ask', { words: 'x' }), /a lot just now/)
  await a.run('one', 'save', { key: '__proto__', value: { x: 1 } }); await a.run('one', 'save', { key: 'l', value: [1] }); assert.equal({}.x, undefined); assert.match(a.page('k'.repeat(32)), /"l":\[1\]/); assert.ok(!('dir' in a.all()[0])); assert.equal(new Addons({ home, boards: b, emit() {} }).list.length, 1)
  writeFileSync(join(dir, 'index.html'), '<p>Changed</p>'); assert.match(a.page('k'.repeat(32)), /Hi/, 'the added one stays as it was'); a.keep('one'); assert.match(a.page('k'.repeat(32)), /Changed/); await a.remove('one'); assert.equal(a.page('k'.repeat(32)), null)
})
test('the try-out finds a dead button and a missing function, and lets a button that renames itself be', async t => {
  const { tryOut } = await import('../server/addons.mjs'), { closeBrowser } = await import('../server/shots.mjs'); t.after(() => closeBrowser?.())
  const go = body => tryOut(folder(t, { 'addon.json': '{"name":"X","as":"card"}', 'easel.js': readFileSync(new URL('../server/addon/easel.js', import.meta.url), 'utf8'), 'easel.css': '', 'index.html': `<!doctype html><html><head><script src="easel.js"></script></head><body><main>${body}</main></body></html>` }))
  const [file, fine, dead, gone] = await Promise.all([go('<input type="file" id="f" hidden aria-label="File"><button onclick="f.click()">Choose a picture</button>'), go('<button onclick="this.textContent=1">Count</button>'), go('<button>Nothing</button>'), go('<button onclick="nope()">Go</button>')])
  assert.deepEqual(file, []); assert.deepEqual(fine, []); assert.match(dead.join(), /Pressing “Nothing” does nothing/); assert.match(gone.join(), /After pressing “Go”: nope is not defined/)
})
