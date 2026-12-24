// The browser for pictures: one that can not start is passed over, and the work never waits for one that is still being fetched.
import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { Boards } from '../server/boards.mjs'
import { withoutOpenCode } from '../server/opencode.mjs'
import { findBrowser } from '../server/shots.mjs'

const tmp = t => { const d = mkdtempSync(join(tmpdir(), 'easelbot-b-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d }
test('a browser that can not start is passed over for the next one', { skip: process.platform !== 'linux' || !findBrowser() ? 'Uses the Linux folders' : false }, t => {
  const d = tmp(t), good = findBrowser(), cache = join(d, '.cache/ms-playwright'), put = (name, done, code) => { const at = join(cache, name, 'chrome-headless-shell-linux64'); mkdirSync(at, { recursive: true }); writeFileSync(join(at, 'chrome-headless-shell'), code); chmodSync(join(at, 'chrome-headless-shell'), 0o755); if (done) writeFileSync(join(cache, name, 'INSTALLATION_COMPLETE'), '') }
  put('chromium_headless_shell-9999', false, '#!/bin/sh\necho half >> ' + join(d, 'ran')); put('chromium_headless_shell-9998', true, '#!/bin/sh\necho broken >> ' + join(d, 'ran') + '\nexit 1'); put('chromium_headless_shell-0001', true, `#!/bin/sh\nexec "${good}" "$@"`)
  const code = `const { getBrowser, closeBrowser, findBrowser } = await import(${JSON.stringify(new URL('../server/shots.mjs', import.meta.url).href)}); const b = await getBrowser(); console.log('works', b.isConnected(), findBrowser().includes('0001')); await closeBrowser(); process.exit(0)`
  const { stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, HOME: d, EASELBOT_HOME: join(d, 'data'), PLAYWRIGHT_BROWSERS_PATH: join(d, 'none'), EASELBOT_BROWSER: '', EASELBOT_NO_GPU: '1' }, encoding: 'utf8', timeout: 40000 }); assert.match(stdout, /works true true/, stderr)
  assert.equal(spawnSync('cat', [join(d, 'ran')], { encoding: 'utf8' }).stdout, 'broken\n', 'a half installed one is not even tried')
})
test('work does not wait for a browser that is still on its way, and the picture follows', async t => {
  const home = tmp(t), boards = new Boards({ home, oc: withoutOpenCode(), emit() {} }); let shot = 0, missing = true; boards.needBrowser = () => missing; boards.shoot = async () => { shot++ }; const b = { id: 'a'.repeat(16), dir: home, turns: [], frames: [], notes: [], asks: [], items: [] }; boards.boards.set(b.id, b); boards.touch = () => {}
  await boards.capture(b); await boards.capture(b); assert.equal(shot, 0); boards.browserHere('No internet'); assert.equal(b.shotError, 'No internet'); assert.equal(shot, 0); missing = false; boards.browserHere(); await boards.shots.get(b.id)?.now; assert.equal(shot, 1); assert.equal(b.shotError, null); boards.browserHere(); assert.equal(shot, 1)
})
test('a first request without any AI leaves no empty project behind', async t => {
  const home = tmp(t), boards = new Boards({ home, oc: withoutOpenCode(), emit() {} }); for (let i = 0; i < 2; i++) await assert.rejects(boards.create({ text: 'Tea shop' }), /OpenCode/); assert.deepEqual(existsSync(join(home, 'projects')) ? readdirSync(join(home, 'projects')) : [], [])
})
test('the letters of a deleted note are forgotten', async t => {
  const home = tmp(t), boards = new Boards({ home, oc: withoutOpenCode(), emit() {} }), b = { id: 'b'.repeat(16), dir: home, turns: [], frames: [], notes: [], asks: [], items: [{ id: 'n1', text: 'Hi', ver: 0 }] }; boards.boards.set(b.id, b); boards.touch = () => {}
  assert.ok(boards.typeNote(b.id, 'n1', 0, { at: 2, del: 0, ins: '!' })); assert.equal(boards.typing.size, 1); boards.dropItem(b.id, 'n1'); assert.equal(boards.typing.size, 0); assert.equal(boards.typed.size, 0)
})
