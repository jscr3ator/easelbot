// Takes the pictures, and remembers which element was where so a circled note can name the exact thing.
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

export const views = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } }

/** Easelbot's own browser, for computers that have none. */
const mine = join(process.env.EASELBOT_HOME || join(dirname(fileURLToPath(import.meta.url)), '../data'), 'browser')
const ownBrowser = () => { if (existsSync(mine)) for (const d of readdirSync(mine).filter(d => d.startsWith('chromium_headless_shell')).sort().reverse()) if (existsSync(join(mine, d, 'INSTALLATION_COMPLETE'))) for (const i of readdirSync(join(mine, d))) for (const n of ['chrome-headless-shell', 'chrome-headless-shell.exe', 'headless_shell']) if (existsSync(join(mine, d, i, n))) return join(mine, d, i, n); return null }
let getting = null
/** Downloads that browser from Playwright, the way its own installer does. `tell` hears how far it is. */
export function fetchBrowser(tell = () => {}) {
  return getting ??= new Promise((ok, no) => {
    const cli = join(dirname(createRequire(import.meta.url).resolve('playwright-core/package.json')), 'cli.js'), c = spawn(process.execPath, [cli, 'install', 'chromium-headless-shell'], { env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: mine, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }); let last = -1, said = ''
    const hear = d => { said = (said + d).slice(-600); const p = Number([...String(d).matchAll(/(\d+)% of/g)].at(-1)?.[1] ?? -1); if (p > last) tell(last = p) }; c.stdout.on('data', hear); c.stderr.on('data', hear); const stop = () => c.kill(); process.once('exit', stop)
    c.on('error', e => { process.off('exit', stop); no(e) })
    c.on('exit', () => { process.off('exit', stop); const at = ownBrowser(); if (at) { for (const d of readdirSync(mine)) if (d.startsWith('ffmpeg')) rmSync(join(mine, d), { recursive: true, force: true }); return ok(at) } // that part is for videos, which nothing here makes
      console.error(said); no(new Error('Easelbot could not get its browser. Check your internet and try again, or install Chrome.')) })
  }).finally(() => { getting = null })
}
/** Every browser on this computer that can take pictures, the best one first. */
function browsers() {
  if (process.env.EASELBOT_BROWSER === 'own') return [ownBrowser()].filter(Boolean); if (process.env.EASELBOT_BROWSER) return [process.env.EASELBOT_BROWSER]
  const all = [chromium.executablePath()].filter(p => p && existsSync(p))
  const cache = process.platform === 'darwin' ? join(homedir(), 'Library/Caches/ms-playwright') : process.platform === 'win32' ? join(process.env.LOCALAPPDATA || '', 'ms-playwright') : join(homedir(), '.cache/ms-playwright')
  const inside = ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell', 'chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-win64/chrome-headless-shell.exe']
  if (existsSync(cache)) for (const d of readdirSync(cache).filter(d => d.startsWith('chromium')).sort().reverse()) for (const i of inside) if (existsSync(join(cache, d, 'INSTALLATION_COMPLETE')) && existsSync(join(cache, d, i))) all.push(join(cache, d, i))
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/brave', '/usr/bin/brave-browser', '/usr/bin/microsoft-edge', '/opt/google/chrome/chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', 'C:/Program Files/Google/Chrome/Application/chrome.exe', join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'), 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']) if (existsSync(p)) all.push(p)
  const own = ownBrowser(); if (own) all.push(own); return [...new Set(all)]
}
const broken = new Set()
export const findBrowser = () => { const all = browsers(); return all.find(p => !broken.has(p)) || all[0] }

let browser, starting
export async function getBrowser() {
  if (browser?.isConnected()) return browser
  return browser = await (starting ??= launch().finally(() => { starting = null }))
}
/** Starts the first browser that can start: one may be half installed, or not allowed to open on this system. */
async function launch() {
  for (;;) {
    const executablePath = findBrowser() || await fetchBrowser()
    // Chromium's own sandbox stays on: these pages come from the web and from generated code.
    try { return await chromium.launch({ executablePath, headless: true, chromiumSandbox: process.env.EASELBOT_NO_SANDBOX !== '1', args: ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp', ...graphics()] }) } catch (e) {
      broken.add(executablePath); if (browsers().some(p => !broken.has(p))) continue; if (!ownBrowser() && !process.env.EASELBOT_BROWSER && await fetchBrowser().catch(() => null)) continue
      broken.clear(); throw new Error(/sandbox/i.test(e.message) ? 'This system does not let a browser open safely, so Easelbot can take no pictures. On Ubuntu, use the Debian and Ubuntu download from easelbot.com, or install Google Chrome. To accept the risk instead, start it with EASELBOT_NO_SANDBOX=1.' : e.message)
    }
  }
}
export const closeBrowser = () => browser?.close().catch(() => {})

/** 3D pages need the graphics card. Without one, Chrome draws them itself, only slower. */
const graphics = () => process.env.EASELBOT_NO_GPU === '1' ? [] : ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'linux' ? ['--use-angle=vulkan'] : [])]
/** Runs inside the page: is something that says “loading” still covering it? */
const stillLoading = () => [...document.querySelectorAll('[id*=load i],[class*=load i],[id*=preload i],[class*=splash i],[class*=spinner i],[role=progressbar],[aria-busy=true],progress')].some(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width * r.height < innerWidth * innerHeight * .3 && !(document.querySelector('canvas') && /progressbar/.test(e.getAttribute('role') || ''))) return false; return e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && +s.opacity > .05 && e !== document.body && e !== document.documentElement && !(e.tagName === 'CANVAS') && /load|warm|prepar|wait|%|start|open|roll/i.test(e.innerText || '') })

// Runs inside the page.
const readElements = () => {
  const out = [], seen = new Set()
  const name = e => {
    const parts = []
    for (let n = e; n && n !== document.body && parts.length < 4; n = n.parentElement) {
      if (n.id) { parts.unshift('#' + CSS.escape(n.id)); break }
      const c = [...n.classList].slice(0, 2).map(x => '.' + CSS.escape(x)).join('')
      const twins = [...(n.parentElement?.children || [])].filter(s => s.tagName === n.tagName)
      parts.unshift(n.tagName.toLowerCase() + c + (twins.length > 1 ? `:nth-of-type(${twins.indexOf(n) + 1})` : ''))
    }
    return parts.join(' > ')
  }
  for (const e of document.body.querySelectorAll('*')) {
    if (out.length >= 2500) break
    if (/^(SCRIPT|STYLE|BR|TEMPLATE|NOSCRIPT)$/.test(e.tagName) || (e.ownerSVGElement)) continue
    const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue
    const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.opacity === '0') continue
    const sel = name(e); if (seen.has(sel)) continue; seen.add(sel)
    out.push({ sel, tag: e.tagName.toLowerCase(), text: (e.innerText || e.alt || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 90), x: Math.round(r.x + scrollX), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height) })
  }
  return out
}

// Runs inside the page. Many apps scroll a part of the page instead of the page itself. That part, and what is around it, is made as tall as what is in it.
const openUp = max => {
  const root = document.scrollingElement || document.documentElement; if (root.scrollHeight > innerHeight + 40) return 0
  const big = [...document.body.querySelectorAll('*')].concat(document.body).filter(e => { const r = e.getBoundingClientRect(); return e.scrollHeight > e.clientHeight + 40 && r.width >= innerWidth * .5 && r.height >= innerHeight * .5 && /auto|scroll/.test(getComputedStyle(e).overflowY) && !/^(TEXTAREA|SELECT|PRE)$/.test(e.tagName) }).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]; if (!big) return 0
  const want = big.scrollHeight, more = Math.min(want, max) - big.clientHeight, all = []; for (let e = big; e; e = e.parentElement) all.push([e, e.style.cssText, e.getBoundingClientRect().height])
  big.scrollTop = 0; for (const e of [...big.children].slice(0, 300)) { const h = e.getBoundingClientRect().height; if (h >= big.clientHeight * .9) { all.push([e, e.style.cssText]); e.style.setProperty('height', h + 'px', 'important'); e.style.setProperty('flex-shrink', '0', 'important') } } // slides as tall as the screen stay that tall
  for (const [e, , h] of all) if (h) for (const [k, v] of [['height', h + more + 'px'], ['max-height', 'none'], ['box-sizing', 'border-box'], ['overflow-y', 'visible'], ['scroll-snap-type', 'none'], ...(e === big ? [['flex-shrink', '0']] : [])]) e.style.setProperty(k, v, 'important')
  if (big.scrollHeight > want * 1.15 || big.clientHeight < want * .8 && want <= max) { for (const [e, css] of all) e.style.cssText = css; return 0 } // it grows along with its frame: leave it as it was
  return more
}
const stepInside = async () => { const e = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 40 && e.clientWidth >= innerWidth * .5 && e.clientHeight >= innerHeight * .5 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.clientHeight - a.clientHeight)[0]; if (!e) return; for (let y = 0; y < Math.min(e.scrollHeight, 12000); y += e.clientHeight * .8) { e.scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 45)) } e.scrollTo({ top: 0, behavior: 'instant' }) }

export async function takeShot(url, view = 'desktop') {
  const size = views[view] || views.desktop
  const ctx = await (await getBrowser()).newContext({ viewport: size, deviceScaleFactor: view === 'phone' ? 2 : 1, isMobile: view === 'phone', acceptDownloads: false })
  try {
    const page = await ctx.newPage(), errors = []
    page.on('pageerror', e => errors.push(String(e.message || e).slice(0, 200)))
    page.on('dialog', d => d.dismiss().catch(() => {}))
    const got = await page.goto(url, { waitUntil: 'load', timeout: 25000 }) // a 3D room needs a while
    if (await page.evaluate(() => !/^(text\/html|application\/(xhtml\+xml|pdf)|image\/)/.test(document.contentType)) || (got?.status() >= 400 && new URL(url).pathname !== '/')) throw Object.assign(new Error('There is no page to show at this address yet.'), { noPage: true })
    await page.waitForLoadState('networkidle', { timeout: 1500 }).catch(() => {})
    await page.waitForTimeout(350) // let entrance animations settle
    for (const end = Date.now() + 15000; Date.now() < end && await page.evaluate(stillLoading).catch(() => false);) await page.waitForTimeout(400) // the room, not its loading screen
    if (await page.evaluate(() => (document.scrollingElement || document.documentElement).scrollHeight <= innerHeight + 40)) { await page.evaluate(stepInside).catch(() => {}); if (await page.evaluate(openUp, 12000).catch(() => 0)) await page.waitForTimeout(150) }
    const full = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight || 0))
    const height = Math.max(size.height, Math.min(full, 12000))
    if (full > size.height) { // walk down once, so parts that appear on scroll are there, then settle at the top
      await page.evaluate(async ([step, end]) => { const go = y => scrollTo({ top: y, behavior: 'instant' }); for (let y = 0; y < end; y += step) { go(y); await new Promise(r => setTimeout(r, 45)) } go(0) }, [Math.round(size.height * .8), height]).catch(() => {}); await page.waitForTimeout(500)
    }
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: size.width, height }, fullPage: true, timeout: 25000 })
    return { png, width: size.width, height, elements: await page.evaluate(readElements), errors: errors.slice(0, 3) }
  } finally { await ctx.close().catch(() => {}) }
}

/** The element a drawn box most likely means: best overlap, so a loose circle still finds the button inside it. */
export function elementAt(elements, box) {
  const area = Math.max(1, box.w * box.h); let best = null, score = 0
  for (const e of elements) {
    const w = Math.min(e.x + e.w, box.x + box.w) - Math.max(e.x, box.x), h = Math.min(e.y + e.h, box.y + box.h) - Math.max(e.y, box.y)
    if (w <= 0 || h <= 0) continue
    const s = (w * h) / (area + e.w * e.h - w * h)
    if (s > score + 1e-9) { best = e; score = s }
  }
  return best
}
