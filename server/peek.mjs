// Takes one quiet picture of a public website, so a search shows places instead of addresses.
// Same guard as the agent's browser: no logins, nothing kept, nothing on your own network, and it never presses anything.
import { getBrowser } from './shots.mjs'
import { startGuard } from './guard.mjs'

const wait = ms => new Promise(r => setTimeout(r, ms))
/** Pages that only say "prove you are a person", "not found" or nothing at all are no use to look at. */
export const useless = (title, text) => /^(just a moment|attention required|access (to this page has been )?denied|robot check|are you a robot|verify|security check|403|404|error|page not found|forbidden)/i.test(String(title).trim()) || /(unusual traffic|verify (that )?you are (a )?human|enable javascript and cookies|checking your browser|complete the security check)/i.test(String(text).slice(0, 1500)) || String(text).trim().length < 40
/** The site itself says the page is not there. A refusal or a robot check is not that. */
export const gone = (status, title = '') => status === 404 || status === 410 || /^(404\b|(page|seite) (not|nicht) (found|gefunden))/i.test(String(title).trim())
export const searchPage = u => { try { const x = new URL(u); return /(^|\.)(google\.(?:com|[a-z]{2})(?:\.[a-z]{2})?|bing\.com|duckduckgo\.com|search\.brave\.com|ecosia\.org|startpage\.com|search\.yahoo\.com|yandex\.[a-z]{2,3})$/.test(x.hostname) && /^\/(search|sorry|html|lite|images|$)/.test(x.pathname) } catch { return false } }
// Runs inside the page: cookie boxes are only hidden from the picture. Nothing is accepted.
const tidy = () => {
  for (const e of document.querySelectorAll('body *')) { const s = getComputedStyle(e); if (s.position !== 'fixed' && s.position !== 'sticky') continue; const r = e.getBoundingClientRect(), n = `${e.id} ${e.className} ${e.getAttribute('aria-label') || ''}`; if (/cookie|consent|gdpr|onetrust|cmp|privacy|overlay|modal|popup|newsletter|subscribe|banner/i.test(n) || /cookie|consent/i.test((e.innerText || '').slice(0, 400)) || (r.width > innerWidth * .8 && r.height > innerHeight * .6)) e.style.setProperty('display', 'none', 'important') }
  for (const e of [document.documentElement, document.body]) { e.style.setProperty('overflow', 'visible', 'important'); e.style.setProperty('filter', 'none', 'important') }
  return { title: document.title, text: document.body.innerText.slice(0, 2000) }
}
export class Peek {
  constructor(max = 3) { this.max = max; this.now = 0; this.line = [] }
  /** { png, title }, { gone: true } when the site says there is no such page, or null when there is nothing worth showing. */
  async look(url) {
    if (this.now >= this.max) await new Promise(r => this.line.push(r)); this.now++; clearTimeout(this.idle)
    let ctx; try {
      this.guard ??= startGuard(() => []); const g = await this.guard
      ctx = await (await getBrowser()).newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: false, serviceWorkers: 'block', permissions: [], proxy: { server: g.url, bypass: '<-loopback>' } })
      return await Promise.race([this.take(ctx, url), wait(14000).then(() => null)])
    } catch { return null } finally { await ctx?.close().catch(() => {}); this.now--; this.line.shift()?.(); if (!this.now) { this.idle = setTimeout(() => this.stop(), 60000); this.idle.unref?.() } }
  }
  async take(ctx, url) {
    const p = await ctx.newPage(); p.on('dialog', d => d.dismiss().catch(() => {})); const a = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 9000 }); if (a && gone(a.status())) return { gone: true }; if (!a || a.status() >= 400 || !/html/.test(a.headers()['content-type'] || '')) return null
    await Promise.race([p.waitForLoadState('load').catch(() => {}), wait(2500)]); await wait(500); const t = await p.evaluate(tidy); if (gone(a.status(), t.title)) return { gone: true }; if (useless(t.title, t.text)) return null
    return { png: await p.screenshot({ timeout: 5000 }), title: t.title.replace(/\s+/g, ' ').trim().slice(0, 120) }
  }
  stop() { clearTimeout(this.idle); const g = this.guard; this.guard = null; g?.then(x => x.stop(), () => {}) }
}
