// The downloaded app keeps itself up to date: what it accepts, what it refuses, and what a person sees of it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Updater, newer, wayOf } from '../desktop/update.mjs'

test('versions are compared as numbers', () => { for (const [a, b, is] of [['0.10.0', '0.9.9', true], ['1.0.0', '0.99.99', true], ['0.2.0', '0.2.0', false], ['0.2.1', '0.3.0', false]]) assert.equal(newer(a, b), is, a + ' ' + b) })
const skip = process.platform === 'win32' && 'Uses Linux and Mac paths'
test('only a copy that can be replaced is replaced', { skip }, t => {
  const d = mkdtempSync(join(tmpdir(), 'easelbot-way-')); t.after(() => rmSync(d, { recursive: true, force: true })); const image = join(d, 'E.AppImage'), exe = join(d, 'Easelbot.exe'), bundle = join(d, 'Easelbot.app/Contents/MacOS'); writeFileSync(image, ''); mkdirSync(bundle, { recursive: true })
  assert.equal(wayOf({ platform: 'linux', env: { APPIMAGE: image }, exe }).at, image); assert.equal(wayOf({ platform: 'linux', env: {}, exe: '/opt/Easelbot/easelbot' }), null)
  assert.equal(wayOf({ platform: 'win32', env: {}, exe }), null); writeFileSync(join(d, 'Uninstall Easelbot.exe'), ''); assert.equal(wayOf({ platform: 'win32', env: {}, exe }).how, 'installer')
  assert.equal(wayOf({ platform: 'darwin', arch: 'x64', env: {}, exe: bundle + '/Easelbot' }).file, 'Easelbot-Mac-x64.dmg'); for (const at of ['/Volumes/Easelbot', '/private/var/folders/x/AppTranslocation/1/d']) assert.equal(wayOf({ platform: 'darwin', arch: 'arm64', env: {}, exe: at + '/Easelbot.app/Contents/MacOS/Easelbot' }), null)
})
test('a new version is downloaded, checked and put in place; anything else is refused', { skip }, async t => {
  const d = mkdtempSync(join(tmpdir(), 'easelbot-up-')), at = join(d, 'Easelbot.AppImage'), next = Buffer.from('the new one'), says = {}, asked = []; let give = next; writeFileSync(at, 'the old one'); chmodSync(at, 0o755)
  const s = createServer((q, r) => { asked.push(q.url); q.url === '/latest.json' ? r.end(JSON.stringify(says.latest)) : r.end(give) }); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); t.after(() => { s.close(); rmSync(d, { recursive: true, force: true }) })
  const latest = (version, b = next) => ({ version, files: { 'Easelbot-Linux.AppImage': { size: b.length, sha256: createHash('sha256').update(b).digest('hex') } } }), make = () => { const heard = [], u = new Updater({ version: '0.2.0', dir: join(d, 'updates'), tell: x => heard.push(x), base: 'http://127.0.0.1:' + s.address().port, from: { platform: 'linux', arch: 'x64', env: { APPIMAGE: at }, execPath: '/x' } }); return { u, heard, last: () => heard.at(-1).state } }
  says.latest = latest('0.2.0'); let a = make(); await a.u.check(); assert.equal(a.last(), 'none'); says.latest = latest('0.1.9'); await a.u.check(); assert.equal(a.last(), 'none')
  for (const v of ['../../x', '0.3', 3, '0.3.0-rc']) { says.latest = latest(v); await a.u.check(); assert.equal(a.last(), 'failed', String(v)) }
  says.latest = latest('0.3.0'); for (const bad of ['the bad one', 'much longer than it said', 'x']) { give = Buffer.from(bad); a = make(); await a.u.check(); assert.equal(a.last(), 'failed', bad); a.u.finish(); assert.equal(readFileSync(at, 'utf8'), 'the old one') }
  give = next; a = make(); await a.u.check(); assert.deepEqual(a.heard.at(-1), { state: 'ready', version: '0.3.0' }); assert.equal(readFileSync(at, 'utf8'), 'the old one', 'nothing changes while it runs')
  const n = asked.length, b = make(); await b.u.check(); assert.equal(b.last(), 'ready'); assert.deepEqual(asked.slice(n), ['/latest.json'], 'it is not downloaded twice')
  a.u.finish(); assert.equal(readFileSync(at, 'utf8'), 'the new one'); assert.ok(statSync(at).mode & 0o100); assert.deepEqual(readdirSync(d).sort(), ['Easelbot.AppImage', 'updates'])
  // It was put in place, and yet the old version starts again: then the person is asked, instead of trying for ever.
  const c = make(); await c.u.check(); assert.equal(c.last(), 'page'); says.latest = latest('0.2.0'); await c.u.check(); assert.ok(!existsSync(join(d, 'updates')), 'nothing is left behind')
})
