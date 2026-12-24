// Takes the pictures, and remembers which element was where so a circled note can name the exact thing.
import { chromium } from 'playwright-core'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

export const views = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } }

export function findBrowser() {
  if (process.env.EASELBOT_BROWSER) return process.env.EASELBOT_BROWSER
  const bundled = chromium.executablePath(); if (bundled && existsSync(bundled)) return bundled
  const cache = process.platform === 'darwin' ? join(homedir(), 'Library/Caches/ms-playwright') : process.platform === 'win32' ? join(process.env.LOCALAPPDATA || '', 'ms-playwright') : join(homedir(), '.cache/ms-playwright')
  const inside = ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell', 'chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-win64/chrome-headless-shell.exe']
  if (existsSync(cache)) for (const d of readdirSync(cache).filter(d => d.startsWith('chromium')).sort().reverse()) for (const i of inside) if (existsSync(join(cache, d, i))) return join(cache, d, i)
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/brave', '/usr/bin/brave-browser', '/usr/bin/microsoft-edge', '/opt/google/chrome/chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', 'C:/Program Files/Google/Chrome/Application/chrome.exe', join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'), 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']) if (existsSync(p)) return p
  return null
}

let browser, starting
export async function getBrowser() {
  if (browser?.isConnected()) return browser
  const executablePath = findBrowser()
  if (!executablePath) throw new Error('Easelbot needs Chrome or Chromium to show pictures of what it makes. Install one, then try again.')
  // Chromium's own sandbox stays on: these pages come from the web and from generated code.
  return browser = await (starting ??= chromium.launch({ executablePath, headless: true, chromiumSandbox: process.env.EASELBOT_NO_SANDBOX !== '1', args: ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp', ...graphics()] })
    .catch(e => { throw new Error(/sandbox/i.test(e.message) ? 'This system blocks the browser sandbox, so Easelbot will not open web pages. To accept the risk, start it with EASELBOT_NO_SANDBOX=1.' : e.message) }).finally(() => { starting = null }))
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
