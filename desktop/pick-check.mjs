// Linux only: clicks through the system's real windows for picking a folder and a file, in the finished app. Needs xdotool and a window manager.
// Usage: node pick-check.mjs <the app's program file>. Pictures go to desktop/out/check.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from '../node_modules/playwright-core/index.mjs'
const shots = join(dirname(fileURLToPath(import.meta.url)), 'out/check'), tmp = mkdtempSync(join(tmpdir(), 'pick-')), folder = join(tmp, 'tea-shop'), wait = ms => new Promise(r => setTimeout(r, ms)), x = (...a) => { try { return execFileSync('xdotool', a, { encoding: 'utf8', timeout: 15000 }).trim() } catch { return '' } }
const until = async (f, what, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end;) { const r = await f(); if (r) return r; await wait(150) } throw new Error('Waited too long for ' + what) }, seen = () => x('search', '--onlyvisible', '--name', '.').split('\n').filter(Boolean), picture = n => { try { execFileSync('import', ['-window', 'root', join(shots, n + '.png')], { timeout: 15000 }) } catch (e) { console.log('no picture', e.message) } }
mkdirSync(shots, { recursive: true }); mkdirSync(join(folder, 'pages'), { recursive: true }); writeFileSync(join(folder, 'tea.txt'), 'Tea')
const app = await _electron.launch({ executablePath: resolve(process.argv[2]), args: ['--user-data-dir=' + join(tmp, 'user'), ...(process.env.INSTALLED ? [] : ['--no-sandbox'])], env: { ...process.env, EASELBOT_TEST: '1', EASELBOT_NO_GPU: '1', EASELBOT_NO_SANDBOX: process.env.INSTALLED ? '' : '1' }, timeout: 60000 })
try {
  const p = await app.firstWindow(); p.setDefaultTimeout(20000); await p.waitForURL(/^http:\/\/localhost:\d+\//, { timeout: 60000 }); await p.locator('#in-folder').waitFor(); await wait(1500)
  await app.evaluate(({ dialog }) => { const was = dialog.showOpenDialog; globalThis.gave = []; dialog.showOpenDialog = async (...a) => { const r = await was.apply(dialog, a); globalThis.gave.push(r); return r } }); const gave = async () => console.log('  it gave', JSON.stringify(await app.evaluate(() => globalThis.gave.at(-1))), '| said:', await p.locator('#toast').innerText())
  const problems = []
  /** `how`: the Enter key, or the mouse on the last button. */
  const real = async (button, path, name, how = 'Return') => {
    const old = new Set(seen()); await p.click(button); const w = await until(() => seen().find(i => !old.has(i)), 'the system’s window'); await wait(1200); x('windowactivate', '--sync', w); console.log('window:', x('getwindowname', w)); if (path) { x('type', '--delay', '60', path); await wait(700) } picture(name)
    for (let i = 0; i < 3 && seen().includes(w); i++) { if (path && how === 'mouse') { const [, l, t, W, H] = x('getwindowgeometry', '--shell', w).match(/X=(-?\d+)\s+Y=(-?\d+)\s+WIDTH=(\d+)\s+HEIGHT=(\d+)/).map(Number); console.log('  window at', l, t, W, H); x('mousemove', String(l + W - 80), String(t + H - 40)); await wait(150); x('mousemove', String(l + W - 51), String(t + H - 23)); await wait(250); x('click', '1') } else x('key', path ? 'Return' : 'Escape'); await wait(900); picture(name + '-' + (i + 1)) } await gave(); if (seen().includes(w)) { problems.push(name + ' stays open'); x('key', 'Escape'); await wait(500); x('key', 'Escape'); await wait(700) }
  }
  const tag = p.locator('#opts [data-key=folder]'), idle = () => p.locator('#in-folder:not([aria-busy])').waitFor()
  await real('#in-folder', null, 'system-folder'); await idle(); assert.equal(await tag.count(), 0); console.log('closing the real folder window changes nothing')
  for (const how of ['Return', 'mouse']) { await real('#in-folder', folder, 'system-folder-' + how, how); await tag.waitFor({ timeout: 5000 }).catch(() => { problems.push('picking a folder with ' + how) }); if (await tag.count()) { assert.equal(await tag.innerText(), 'tea-shop'); assert.equal(await tag.getAttribute('title'), folder); await tag.locator('button').click(); await until(async () => !await tag.count(), 'no folder') } }
 console.log('a folder picked in the real window is the one to work in')
  await real('#attach', null, 'system-file'); assert.equal(await p.locator('.gift').count(), 0); await real('#attach', join(folder, 'tea.txt'), 'system-file-typed'); await p.locator('.gift:not(.wait)').waitFor({ timeout: 6000 }); assert.equal(await p.locator('.gift').innerText(), 'tea.txt'); await p.screenshot({ path: join(shots, 'picked.png') }); await p.click('.gift button'); assert.equal(await p.locator('.gift').count(), 0); console.log('a file picked in the real window is attached, and can be taken off')
  assert.deepEqual(problems, [])
} catch (e) { picture('system-problem'); console.error(e); process.exitCode = 1 } finally { await app.close().catch(() => {}); process.exit() }
