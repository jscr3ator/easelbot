import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, symlinkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { closeBrowser, getBrowser, findBrowser } from '../server/shots.mjs'

process.env.EASELBOT_RELAY ??= '' // tests never talk to the website that is really online
export const message = '<b>شاي</b> 🍵'
export async function until(check, label = 'expected change', timeout = 9000) {
  const end = Date.now() + timeout
  do { const r = await check(); if (r) return r; await wait(40) } while (Date.now() < end)
  assert.fail('Timed out waiting for ' + label)
}
export async function flow(t, { count = 0, terminal = false, more = {}, line = false, ...options } = {}) {
  const home = mkdtempSync(resolve('.flow-')), errors = [], bin = join(home, 'bin')
  mkdirSync(bin)
  for (const name of ['git', 'sh', 'bash', 'env']) symlinkSync('/usr/bin/' + name, join(bin, name))
  symlinkSync(process.execPath, join(bin, 'node'))
  const script = (name, code) => writeFileSync(join(bin, name), '#!/bin/sh\n' + code + '\n', { mode: 0o755 })
  if (terminal) script('opencode', `exec "${process.execPath}" "${resolve('test/flow-terminal.mjs')}" "$@"`)
  script('codex', `exec "${process.execPath}" "${resolve('test/flow-agent.mjs')}"`)
  script('gemini', `exec "${process.execPath}" "${resolve('test/fake-acp.mjs')}"`)
  script('xdg-open', 'echo "$1" > "$EASELBOT_HOME/opened"')
  if (count) writeFileSync(join(home, 'canvases.json'), JSON.stringify({ folders: [], boards: Array.from({ length: count }, (_, i) => ({
    id: i.toString(16).padStart(16, '0'), dir: join(home, 'projects', String(i)), title: 'Tea ' + i, status: 'idle', created: i + 1, updated: i + 1,
    turns: [{ id: 't' + i, text: i === 7 ? message : 'Tea ' + i, at: i + 1, files: [], trail: [], reply: 'Done' }], frames: [], asks: [], items: [], notes: []
  })) }))
  let child, base, key, stderr = '', quiet = 0
  async function stop() { quiet = Infinity
    if (child?.exitCode === null && !child.signalCode) { const exit = once(child, 'exit'); child.kill(); await exit }
  }
  t.after(async () => { await closeBrowser(); await stop(); rmSync(home, { recursive: true, force: true }); assert.deepEqual(errors, [], stderr + '\n' + errors.join('\n')) })
  async function start() {
    const env = { ...process.env, EASELBOT_HOME: home, GIT_CEILING_DIRECTORIES: home, XDG_RUNTIME_DIR: home, XDG_CONFIG_HOME: home, XDG_CACHE_HOME: home, XDG_DATA_HOME: home, HOME: home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', EASELBOT_APP: '', EASELBOT_NEWS: 'off', EASELBOT_BROWSER: findBrowser(), PORT: base ? new URL(base).port : '0', PATH: bin, FAKE_SAID: join(home, 'said'), ...more }
    child = spawn(process.execPath, ['--import', './test/flow-local.mjs', 'server/index.mjs'], { env, ...(line && { stdio: ['pipe', 'pipe', 'pipe', 'ipc'] }) }); if (line) child.on('message', line.hear)
    let output = ''
    child.stdout.on('data', d => { output += d }); child.stderr.on('data', d => { stderr += d })
    await until(() => { if (child.exitCode !== null) throw Error(stderr); return output.includes('Easelbot is ready') }, 'server')
    base = 'http://127.0.0.1:' + output.match(/localhost:(\d+)/)[1]
    key = readFileSync(join(home, 'access-key'), 'utf8').trim()
  }
  const restart = async () => { await start(); quiet = Date.now() + 3000 }
  await start()
  const browser = await getBrowser()
  async function visit(url = base + '/#' + key, context) {
    const ctx = context || await browser.newContext({ viewport: { width: 1024, height: 768 }, ...options })
    if (!context) ctx.on('page', page => {
      page.setDefaultTimeout(6000)
      page.on('pageerror', e => errors.push(e.stack || e.message))
      page.on('console', m => { if (m.type() === 'error' && !(Date.now() < quiet && /ERR_CONNECTION_REFUSED/.test(m.text()))) errors.push(m.text() + ' ' + m.location().url) })
    })
    const page = await ctx.newPage()
    await Promise.all([page.waitForResponse(r => r.url().endsWith('/api/models')), page.goto(url)])
    await page.waitForSelector('#who b', { state: 'attached' })
    return page
  }
  const p = await visit(), calls = () => existsSync(join(home, 'calls')) ? readFileSync(join(home, 'calls'), 'utf8').trim().split('\n').map(JSON.parse) : []
  const state = async () => (await p.request.get(base + '/api/state', { headers: { authorization: 'Bearer ' + key } })).json()
  const board = async (check = () => true) => until(async () => (await state()).boards.find(check), String(check))
  const send = async text => { await p.fill('#text', text); await p.click('#send'); await p.waitForSelector('#title:visible') }
  const shot = async (name, page = p) => { if (process.env.FLOW_SHOTS) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: 'data/flow/' + name + '.png', animations: 'disabled' }) } }
  return { get base() { return base }, get key() { return key }, get pid() { return child.pid }, home, p, calls, state, board, send, shot, visit, stop, start: restart, errors, prompts: () => calls().filter(c => c.method === 'turn/start').map(c => c.params.input[0].text) }
}
/** Opens a menu and presses something in it, also when it sits one step further, under “Save or send” or “More”. */
export const pick = async (p, button, label) => {
  const at = () => p.locator('#pop .mi').filter({ hasText: label }).first(); await p.click(button); await p.locator('#pop .mi').first().waitFor()
  for (const step of ['Save or send', 'More']) { if (await at().count()) break; const next = p.locator('#pop .mi').filter({ hasText: step }).first(); if (!await next.count()) { await p.keyboard.press('Escape'); await p.click(button) } await p.locator('#pop .mi').filter({ hasText: step }).first().click() }
  await at().click()
}
