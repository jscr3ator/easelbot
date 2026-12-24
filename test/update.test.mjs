// The downloaded app keeps itself up to date: what it accepts, what it refuses, and what a person sees of it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawn } from 'node:child_process'
import { addToMenu } from '../desktop/menu.mjs'
import { Updater, clean, newer, wayOf } from '../desktop/update.mjs'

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
  // It was put in place, and yet the old version starts again: once more, and then the person is asked instead of trying for ever.
  const again = make(); await again.u.check(); assert.equal(again.last(), 'ready'); again.u.finish(); const c = make(); await c.u.check(); assert.equal(c.last(), 'page'); says.latest = latest('0.2.0'); await c.u.check(); assert.ok(!existsSync(join(d, 'updates')), 'nothing is left behind')
})
test('a download that breaks off goes on where it stopped, and one that stands still is given up', { skip }, async t => {
  const d = mkdtempSync(join(tmpdir(), 'easelbot-part-')), at = join(d, 'Easelbot.AppImage'), next = Buffer.alloc(900000, 'new '), asked = []; let mode = 'break'; writeFileSync(at, 'the old one')
  const s = createServer((q, r) => {
    if (q.url === '/latest.json') return r.end(JSON.stringify({ version: '0.3.0', files: { 'Easelbot-Linux.AppImage': { size: next.length, sha256: createHash('sha256').update(next).digest('hex') } } })); const from = Number(q.headers.range?.match(/^bytes=(\d+)-$/)?.[1] || 0); asked.push(from)
    if (mode === 'break') { r.writeHead(200, { 'content-length': next.length }); r.write(next.subarray(0, 300000), () => setTimeout(() => r.destroy(), 60)); return } if (mode === 'still') { r.writeHead(206, { 'content-range': `bytes ${from}-${next.length - 1}/${next.length}` }); return void r.write(next.subarray(from, from + 1000)) }
    if (mode === 'whole' || !from) { r.writeHead(200); return r.end(next) } r.writeHead(206, { 'content-range': `bytes ${from}-${next.length - 1}/${next.length}` }); r.end(next.subarray(from))
  }); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); t.after(() => { s.closeAllConnections(); s.close(); rmSync(d, { recursive: true, force: true }) })
  const heard = [], u = () => new Updater({ version: '0.2.0', dir: join(d, 'updates'), tell: x => heard.push(x), patience: 400, base: 'http://127.0.0.1:' + s.address().port, from: { platform: 'linux', arch: 'x64', env: { APPIMAGE: at }, execPath: '/x' } })
  assert.equal(await u().check(), false); assert.equal(heard.at(-1).state, 'failed'); const part = join(d, 'updates/0.3.0/Easelbot-Linux.AppImage.part'), have = statSync(part).size; assert.ok(have > 0 && have <= 300000)
  mode = 'still'; const from = Date.now(); assert.equal(await u().check(), false); assert.ok(Date.now() - from < 5000, 'it does not wait for ever'); assert.equal(asked.at(-1), have)
  mode = 'go on'; const more = statSync(part).size; assert.equal(await u().check(), true); assert.equal(asked.at(-1), more, 'only the rest was asked for'); assert.equal(heard.at(-1).state, 'ready'); assert.ok(heard.findLast(x => x.state === 'getting').percent >= 33)
  rmSync(join(d, 'updates/0.3.0'), { recursive: true }); mkdirSync(join(d, 'updates/0.3.0')); writeFileSync(part, 'rubbish'); assert.equal(await u().check(), false, 'a spoiled beginning is noticed'); assert.ok(!existsSync(part)); assert.equal(await u().check(), true)
  rmSync(join(d, 'updates/0.3.0'), { recursive: true }); mkdirSync(join(d, 'updates/0.3.0')); writeFileSync(part, next.subarray(0, 5000)); mode = 'whole'; assert.equal(await u().check(), true, 'a server that starts over is fine too')
})
test('a swap that can not be prepared changes nothing and may be tried again', { skip: skip || (process.getuid?.() === 0 && 'Root may write everywhere') }, async t => {
  const d = mkdtempSync(join(tmpdir(), 'easelbot-swap-')), at = join(d, 'Easelbot.AppImage'); writeFileSync(at, 'the old one'); t.after(() => rmSync(d, { recursive: true, force: true }))
  const u = new Updater({ version: '0.2.0', dir: join(d, 'updates'), tell() {}, from: { platform: 'linux', arch: 'x64', env: { APPIMAGE: at }, execPath: '/x' } }); mkdirSync(u.dir); u.ready = { version: '0.3.0', file: join(d, 'gone'), into: d }
  assert.throws(() => u.finish()); assert.equal(readFileSync(at, 'utf8'), 'the old one'); assert.equal(u.tried('0.3.0'), 0); assert.ok(!existsSync(at + '.new')); writeFileSync(join(u.dir, 'tried'), '0.3.0'); assert.equal(u.tried('0.3.0'), 1, 'the note of version 0.2.0 is understood')
})
test('a release needs every app', t => {
  const d = mkdtempSync(join(tmpdir(), 'easelbot-latest-')); t.after(() => rmSync(d, { recursive: true, force: true })); writeFileSync(join(d, 'Easelbot-Linux.AppImage'), 'x'); const go = (...more) => execFileSync(process.execPath, [new URL('../desktop/latest.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), d, '1.0.0', ...more], { stdio: 'pipe' })
  go(); assert.equal(JSON.parse(readFileSync(join(d, 'latest.json'), 'utf8')).version, '1.0.0'); assert.throws(() => go('all'), /Easelbot-Mac-x64\.dmg/)
})
test('an app that is already in the menu through another tool does not appear twice', { skip }, t => {
  const d = mkdtempSync(join(tmpdir(), 'easelbot-menu-')), icon = join(d, 'i.png'), note = join(d, 'note'), share = join(d, 'share'), apps = join(share, 'applications'); writeFileSync(icon, 'picture'); mkdirSync(apps, { recursive: true }); t.after(() => rmSync(d, { recursive: true, force: true }))
  writeFileSync(join(apps, 'appimage-easelbot.desktop'), '[Desktop Entry]\nName=Easelbot\nExec="/home/me/Applications/Easelbot.AppImage" %U\n'); addToMenu({ image: '/home/me/Applications/Easelbot.AppImage', icon, note, share }); assert.ok(!existsSync(join(apps, 'easelbot.desktop')))
  addToMenu({ image: '/home/me/Downloads/Easelbot.AppImage', icon, note, share }); assert.ok(existsSync(join(apps, 'easelbot.desktop')), 'that one is not listed yet')
})
test('the new version starts without the files the old one had open', { skip: process.platform !== 'linux' && 'Only Linux keeps the old one mounted' }, async t => {
  const d = mkdtempSync(join(tmpdir(), 'easelbot-files-')), at = join(d, 'my $app.AppImage'), out = join(d, 'open'); writeFileSync(at, `#!/bin/sh\nls /proc/$$/fd > '${out}.part'; mv '${out}.part' '${out}'\n`); chmodSync(at, 0o755)
  const fds = Array.from({ length: 9 }, () => openSync(at, 'r')); t.after(() => { fds.forEach(closeSync); rmSync(d, { recursive: true, force: true }) }); spawn('/bin/sh', ['-c', clean, 'easelbot-update', at], { stdio: ['ignore', 'ignore', 'inherit', ...fds] }) // more than a plain sh can count
  for (let i = 0; i < 100 && !existsSync(out); i++) await new Promise(r => setTimeout(r, 50)); assert.deepEqual(readFileSync(out, 'utf8').trim().split('\n').filter(n => Number(n) > 2 && ![10, 255].includes(Number(n))), [], 'a shell keeps its own script open as 10 or 255')
})
test('the Linux app puts itself in the app menu once, and leaves other entries alone', { skip }, t => {
  const d = mkdtempSync(join(tmpdir(), 'easelbot-menu-')), icon = join(d, 'i.png'), note = join(d, 'note'), share = join(d, 'share'), entry = join(share, 'applications/easelbot.desktop'), read = () => readFileSync(entry, 'utf8'); writeFileSync(icon, 'picture'); t.after(() => rmSync(d, { recursive: true, force: true }))
  assert.equal(addToMenu({ image: '/home/me/My $apps/100%/Easelbot.AppImage', icon, note, share }), true); assert.match(read(), /^Exec="\/home\/me\/My \\\\\$apps\/100%%\/Easelbot\.AppImage"$/m); assert.match(read(), /^TryExec=\/home\/me\/My \$apps\/100%\/Easelbot\.AppImage$/m); assert.equal(readFileSync(read().match(/^Icon=(.*)$/m)[1], 'utf8'), 'picture')
  rmSync(entry); assert.equal(addToMenu({ image: '/home/me/My $apps/100%/Easelbot.AppImage', icon, note, share }), false); assert.ok(!existsSync(entry), 'deleted stays deleted'); assert.equal(addToMenu({ image: '/b/E.AppImage', icon, note, share }), true); assert.match(read(), /Exec="\/b\/E/)
  writeFileSync(entry, 'my own'); addToMenu({ image: '/c/E.AppImage', icon, note, share }); assert.equal(read(), 'my own'); assert.equal(addToMenu({ image: '/x\nExec=evil', icon, note, share }), false)
})
