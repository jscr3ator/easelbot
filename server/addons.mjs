// Add-ons: small tools and whole pages people have their AI make for Easelbot itself. Each is a project like any other while it is made.
// Once added, a sealed copy runs in a box without internet, files or accounts, and everything it wants from outside is asked for here.
import { randomBytes } from 'node:crypto'
import { request as http } from 'node:http'
import { request as https } from 'node:https'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { vet } from './guard.mjs'
import { serveFolder, answerFor } from './preview.mjs'
import { getBrowser } from './shots.mjs'
import { single } from './single.mjs'
import { startHistory } from './changes.mjs'
const bad = (m, status = 400, more) => Object.assign(new Error(m), { status, ...more }), id = (n = 8) => randomBytes(n).toString('hex'), kit = fileURLToPath(new URL('./addon/', import.meta.url)), font = fileURLToPath(new URL('../node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2', import.meta.url))
export const box = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts allow-forms"
const line = (t, n) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n), host = /^(?=.{4,120}$)(?:[a-z0-9-]+\.)+[a-z]{2,}$/i
const slug = t => t.toLowerCase().replace(/\b(make|me|an?|the|add-?on|that|which|please|can|you|i|want|for|my|create|build|with|to|of|and|on)\b/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 4).join('-').slice(0, 40) || 'new'
export const wantsPage = t => /\b(pages?|catalog(?:ue)?s?|librar(?:y|ies)|galler(?:y|ies)|dashboards?|planner|full ?screen|sections?|database|directory|collection|kanban|wiki|calendar)\b/i.test(t)
/** What an add-on says about itself. Anything odd is left out, and `wrong` says it in words its maker can use. */
export function aboutOf(dir) {
  let j, wrong = ''; try { j = JSON.parse(readFileSync(join(dir, 'addon.json'), 'utf8')); if (!j || typeof j !== 'object' || Array.isArray(j)) throw 0 } catch (e) { j = {}; wrong = e.code === 'ENOENT' ? 'There is no addon.json yet.' : 'addon.json is not valid JSON.' }
  const sites = (Array.isArray(j.sites) ? j.sites : []).map(s => String(s).replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase()).filter(s => host.test(s)).slice(0, 12)
  return { name: line(j.name, 40), about: line(j.about, 140), as: j.as === 'card' ? 'card' : 'page', width: Math.min(720, Math.max(240, Math.round(Number(j.width)) || 360)), icon: /^[a-z]{1,12}$/.test(j.icon) ? j.icon : 'puzzle', sites, ai: j.ai === true, canvas: j.canvas === true, ...(wrong && { wrong }) }
}
const inside = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '')
/** The page with everything it needs put inside, started with what it saved before. */
export const boxed = (html, start) => { const s = `<script>window.__easel=${inside(start)};for(const k of ['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel'])try{Object.defineProperty(window,k,{value:undefined})}catch{}</script>`; return /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, h => h + s) : s + html }
/** Reads from one public website. The address is checked before connecting, also after being sent on. */
export async function reach(url, sites, as, hops = 0) {
  let u; try { u = new URL(url) } catch { throw bad('That is not a web address.') } if (u.protocol !== 'https:' && u.protocol !== 'http:') throw bad('Only web addresses work here.')
  const h = u.hostname.toLowerCase(); if (!sites.includes(h)) throw bad(`${h} is not in “sites” in addon.json.`, 403, { site: h }); if (u.username || u.password || (u.port && !['80', '443'].includes(u.port))) throw bad('That address can not be read.')
  const secure = u.protocol === 'https:', port = Number(u.port || (secure ? 443 : 80)); let ip; try { ip = await vet(h, port, () => []) } catch (e) { throw bad(e.message === 'blocked' ? 'That address is on a private network, so it stays closed.' : `${h} could not be found.`) }
  const r = await new Promise((ok, no) => { const q = (secure ? https : http)({ host: ip, port, servername: h, path: u.pathname + u.search, headers: { host: u.host, accept: '*/*', 'accept-encoding': 'identity', 'user-agent': 'Mozilla/5.0 (compatible; add-on)' }, timeout: 12000 }, a => {
    const l = []; let n = 0; a.on('data', d => { n += d.length; if (n > 5e6) { q.destroy(); no(bad('That page is too big.')) } else l.push(d) }); a.on('end', () => ok({ status: a.statusCode, type: a.headers['content-type'] || '', to: a.headers.location, data: Buffer.concat(l) })); a.on('error', no) }); q.on('timeout', () => q.destroy(new Error('slow'))); q.on('error', e => no(e.status ? e : bad(e.message === 'slow' ? `${h} did not answer in time.` : `${h} could not be reached.`, 502))); q.end() })
  if (r.status >= 300 && r.status < 400 && r.to) { if (hops > 4) throw bad('That website keeps sending it on.', 502); return reach(new URL(r.to, u).href, sites, as, hops + 1) }
  return { status: r.status, type: r.type, body: as === 'url' ? /^image\//.test(r.type) ? `data:${r.type.split(';')[0]};base64,${r.data.toString('base64')}` : (() => { throw bad('That is not a picture.') })() : r.data.toString('utf8') }
}
/** An answer in the shape that was asked for, or nothing. */
export function shaped(text, like) {
  const m = String(text || '').replace(/^```\w*\s*|```\s*$/g, '').match(Array.isArray(like) ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/); if (!m) return null
  const fit = (v, l) => Array.isArray(l) ? Array.isArray(v) ? l.length ? v.map(x => fit(x, l[0])).filter(x => x !== undefined) : v : [] : l && typeof l === 'object' ? v && typeof v === 'object' && !Array.isArray(v) ? { ...v, ...Object.fromEntries(Object.entries(l).map(([k, x]) => [k, fit(v[k], x) ?? x])) } : undefined : typeof l === 'number' ? Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : undefined : typeof l === 'boolean' ? typeof v === 'boolean' ? v : undefined : v === null || v === undefined ? undefined : typeof v === 'object' ? JSON.stringify(v) : String(v)
  try { return fit(JSON.parse(m[0]), like) ?? null } catch { return null }
}

export class Addons {
  constructor({ home, boards, emit, think }) {
    Object.assign(this, { home, boards, emit, think, dir: join(home, 'addons'), file: join(home, 'addons', 'list.json'), checking: new Map(), asked: new Map() }); mkdirSync(join(this.dir, 'data'), { recursive: true }); this.list = []
    try { const l = JSON.parse(readFileSync(this.file, 'utf8')); if (Array.isArray(l)) this.list = l } catch (e) { if (e.code !== 'ENOENT') { console.error('addons:', e.message); try { copyFileSync(this.file, this.file + '.damaged') } catch {} } }
    for (const a of this.list) { if (['checking', 'fixing'].includes(a.state)) a.state = 'made'; this.open(a) }
  }
  open(a) { if (existsSync(a.dir)) answerFor(a.dir, q => reach(q.url, aboutOf(a.dir).sites, q.as)) }
  save() { const t = this.file + '.tmp'; writeFileSync(t, JSON.stringify(this.list)); renameSync(t, this.file); this.emit({ type: 'addons', addons: this.all() }) }
  get(i) { const a = this.list.find(a => a.id === i); if (!a) throw bad('That add-on is gone.', 404); return a }
  all() { return this.list.map(({ dir, ...a }) => { const b = this.boards.boards.get(a.board), f = b?.frames.at(-1); return { ...a, ...(f && { shot: f.shot || f.id }), busy: b?.status === 'working' } }).sort((x, y) => y.at - x.at) }
  /** A new one: a project with the kit in it, and the AI on it straight away. */
  async make({ text, model, think, trust, attached }) {
    text = String(text || '').trim(); if (!text) throw bad('Say what it should do.'); if (this.list.length >= 200) throw bad('That is a lot of add-ons. Remove a few first.')
    const base = join(this.home, 'projects', 'addon-' + slug(text)); let dir = base; for (let n = 2; existsSync(dir); n++) dir = `${base}-${n}`; mkdirSync(dir, { recursive: true }); const page = wantsPage(text)
    this.kit(dir); await startHistory(dir).catch(() => {})
    const a = { id: id(), key: id(16), dir, state: 'making', name: '', as: page ? 'page' : 'card', width: 360, icon: 'spark', kept: false, allow: { sites: [], ai: false, canvas: false }, at: Date.now() }; this.list.push(a); this.open(a)
    try { const b = await this.boards.create({ text, model, think, trust: trust === 'free' ? 'normal' : trust, attached, dir, addon: a.id, extra: `\n\n(This is an Easelbot add-on, not a website. Everything you need is below and the folder is empty apart from the kit, so read nothing and list nothing: write addon.json, then a first index.html of at most 70 lines that already works, then finish it in one to three small edits. It sounds like a ${page ? 'page' : 'card'}, unless their words say otherwise. easel.md holds the same guide for later.)\n\n${readFileSync(join(kit, 'easel.md'), 'utf8')}` }); a.board = b.id; this.save(); return { id: a.id, board: b.id } }
    catch (e) { this.list = this.list.filter(x => x !== a); rmSync(dir, { recursive: true, force: true }); throw e }
  }
  kit(dir) { for (const f of ['easel.js', 'easel.css', 'easel.md']) copyFileSync(join(kit, f), join(dir, f)); copyFileSync(font, join(dir, 'font.woff2')) }
  /** Its canvas finished a request: read what it says about itself and try it out. */
  async done(b, how) {
    const a = this.list.find(a => a.id === b.addon); if (!a) return; Object.assign(a, this.about(a)); a.at = Date.now()
    if (b.turns.at(-1)?.by?.id !== 'easelbot') a.tries = 0
    if (how !== 'done') { a.state = a.kept ? 'ready' : 'made'; return this.save() }
    await this.check(a.id)
  }
  about(a) { const { wrong, name, ...m } = aboutOf(a.dir), b = this.boards.boards.get(a.board); if (name && b && !b.named && b.title !== name) { b.title = name; this.boards.touch(b) } return wrong ? {} : { ...m, name: name || a.name || b?.title || 'Add-on' } }
  async check(i) {
    const a = this.get(i); if (this.checking.has(i)) return this.checking.get(i); this.kit(a.dir); a.state = 'checking'; delete a.wrong; this.save()
    const run = (async () => {
      let wrong; try { wrong = await tryOut(a.dir).catch(e => { console.error('add-on check, once more:', e.message); return tryOut(a.dir) }) } catch (e) { console.error('add-on check:', e.message); a.state = 'made'; a.unsure = true; return this.save() } delete a.unsure; const b = this.boards.boards.get(a.board)
      if (!wrong.length) { a.state = 'ready'; return this.save() }
      a.wrong = wrong.slice(0, 6); if ((a.tries || 0) >= 2 || !b || b.status === 'working' || b.queue?.length || b.trust === 'careful') { a.state = 'problems'; return this.save() }
      a.tries = (a.tries || 0) + 1; a.state = 'fixing'; this.save()
      try { await this.boards.prompt(b.id, `I tried it out and this is not right yet:\n${wrong.slice(0, 6).map(w => '- ' + w).join('\n')}`, '\n\n(This came from Easelbot’s own check of the add-on. Fix the causes with small edits, nothing else. easel.md has the kit. One sentence is enough at the end.)', undefined, { by: { id: 'easelbot', name: 'Easelbot’s check', color: '#6b7075' } }) } catch (e) { console.error(e.message); a.state = 'problems'; this.save() }
    })().finally(() => this.checking.delete(i)); this.checking.set(i, run); return run
  }
  /** Keeps the version that is there now. It stays as it is until this is pressed again. */
  keep(i) {
    const a = this.get(i), m = aboutOf(a.dir); if (m.wrong) throw bad('This add-on is not finished yet.'); this.kit(a.dir); const { html } = single(a.dir, 2e7), f = join(this.dir, a.key + '.html'); writeFileSync(f + '.tmp', html); renameSync(f + '.tmp', f)
    Object.assign(a, this.about(a), { kept: Date.now() }); a.allow.sites = a.allow.sites.filter(s => a.sites.includes(s)); a.allow.ai &&= a.ai; a.allow.canvas &&= a.canvas; a.live = { as: a.as, width: a.width, sites: a.sites, ai: a.ai, canvas: a.canvas, name: a.name }; this.save(); return {}
  }
  /** Gone from Easelbot, with what it saved. Its project stays in the projects folder. */
  async remove(i) { const a = this.get(i); this.list = this.list.filter(x => x !== a); for (const f of [join(this.dir, a.key + '.html'), join(this.dir, 'data', a.id + '.json')]) rmSync(f, { force: true }); if (this.boards.boards.has(a.board)) await this.boards.remove(a.board).catch(e => console.error(e.message)); this.save(); return {} }
  panel(i) { const a = this.get(i); if (!a.kept) throw bad('Add it first.'); return { kind: 'addon', addon: a.id, title: a.live.name } }
  data(a) { try { return JSON.parse(readFileSync(join(this.dir, 'data', a.id + '.json'), 'utf8')) || {} } catch { return {} } }
  page(key, dark) { const a = this.list.find(a => a.key === key), f = a && join(this.dir, a.key + '.html'); if (!f || !existsSync(f)) return null; return boxed(readFileSync(f, 'utf8'), { data: this.data(a), about: a.live, dark }) }
  allow(i, b) { const a = this.get(i); if (b.what === 'site') { if (!a.live?.sites.includes(b.site)) throw bad('This add-on never said it needs that website.', 403); if (!a.allow.sites.includes(b.site)) a.allow.sites.push(b.site) } else if (b.what === 'ai' || b.what === 'canvas') { if (b.on !== false && !a.live?.[b.what]) throw bad('This add-on never said it needs that.', 403); a.allow[b.what] = b.on !== false } else if (b.what === 'none') a.allow = { sites: [], ai: false, canvas: false }; else throw bad('That can not be allowed.'); this.save(); return {} }
  needs(a, what, words) { if (!a.live?.[what]) throw bad(`This add-on uses ${words} but did not say so in addon.json.`, 403); if (!a.allow[what]) throw bad('Not allowed yet.', 403, { need: { what } }) }
  /** What a running add-on wants. `b.from` is the canvas it stands on. */
  async run(i, what, b) {
    const a = this.get(i); if (!a.kept) throw bad('Add it first.')
    if (what === 'save') {
      const key = line(b.key, 200); if (!key) throw bad('That can not be saved without a name.'); const d = this.data(a); if (b.value === undefined || b.value === null) delete d[key]; else Object.defineProperty(d, key, { value: b.value, enumerable: true, configurable: true, writable: true })
      const s = JSON.stringify(d); if (s.length > 12e6) throw bad('This add-on is full. Remove a few things in it first.', 413); const f = join(this.dir, 'data', a.id + '.json'); writeFileSync(f + '.tmp', s); renameSync(f + '.tmp', f); return {}
    }
    if (what === 'get') { let h = ''; try { h = new URL(b.url).hostname.toLowerCase() } catch {} if (h && a.live.sites.includes(h) && !a.allow.sites.includes(h)) throw bad('Not allowed yet.', 403, { need: { what: 'site', site: h } }); return reach(String(b.url || '').slice(0, 4000), a.allow.sites, b.as === 'url' ? 'url' : undefined) }
    if (what === 'canvases') { this.needs(a, 'canvas', 'your canvases'); return { list: [...this.boards.boards.values()].filter(x => !x.helps && !x.mind && !x.hidden && !x.archived && !x.addon && x.frames.length).sort((x, y) => y.updated - x.updated).slice(0, 60).map(x => { const c = this.look(x); return { id: x.id, title: x.title, picture: c.picture, words: line(x.turns[0]?.text, 200), colors: c.colors, updated: x.updated } }) } }
    if (what === 'canvas') { this.needs(a, 'canvas', 'your canvas'); const x = this.boards.boards.get(b.from); if (!x) throw bad('Put this add-on on a canvas first. Then it can see it.'); const c = this.look(x); let html = ''; try { html = readFileSync(join(x.dir, 'index.html'), 'utf8').slice(0, 2e5) } catch {} return { id: x.id, title: x.title, ...c, html, requests: x.turns.filter(t => !t.undone).map(t => line(t.text, 300)).slice(-20) } }
    if (what === 'ask') {
      this.needs(a, 'ai', 'your AI'); const now = Date.now(), l = (this.asked.get(a.id) || []).filter(t => now - t < 36e5); if (l.filter(t => now - t < 6e4).length >= 8 || l.length >= 60) throw bad('This add-on asked your AI a lot just now. Wait a little.', 429); l.push(now); this.asked.set(a.id, l)
      const words = String(b.words || '').slice(0, 12000), like = b.like && typeof b.like === 'object' && JSON.stringify(b.like).length < 4000 ? b.like : null; if (!words.trim()) throw bad('There is nothing to ask.')
      const m = (this.boards.boards.get(b.from) || this.boards.boards.get(a.board))?.model || this.boards.standard, q = like ? `${words}\n\nAnswer with JSON only, no other words, in exactly this shape (the values are only examples):\n${JSON.stringify(like)}` : words + '\n\nAnswer directly, without an introduction.'
      for (const n of [0, 1]) { const t = await this.think(m, q); if (!like && t?.trim()) return { value: t.trim() }; const v = like && shaped(t, like); if (v) return { value: v } } throw bad('Your AI gave no useful answer. Try again.', 502)
    }
    throw bad('Not found', 404)
  }
  /** What a canvas shows right now: its picture, words and main colours. */
  look(b) {
    const f = b.frames.at(-1), shot = f && (f.shot || f.id); if (!shot) return { picture: null, text: '', colors: [], fonts: [] }; let all = [], picture = null; try { all = JSON.parse(readFileSync(join(this.home, 'shots', shot + '.json'), 'utf8')) } catch {} const png = join(this.home, 'shots', shot + '.png'); try { if (statSync(png).size < 3e6) picture = `data:image/png;base64,${readFileSync(png).toString('base64')}` } catch {}
    const n = new Map(); for (const e of all) for (const c of [e.bg, e.fg]) if (c) n.set(c, (n.get(c) || 0) + 1); const hex = c => { const m = c.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/); return m && !(Number(m[4] ?? 1) < .9) ? '#' + m.slice(1, 4).map(x => Number(x).toString(16).padStart(2, '0')).join('') : null }
    return { picture, text: [...new Set(all.map(e => e.text).filter(Boolean))].join('\n').slice(0, 8000), colors: [...new Set([...n].sort((x, y) => y[1] - x[1]).map(([c]) => hex(c)).filter(Boolean))].slice(0, 10), fonts: [] }
  }
}

/* ----- trying it out ----- */
const pressable = 'button,[role=button],[role=tab],summary,a[href],input[type=checkbox],input[type=radio]'
/** Opens the sealed version, presses everything and lists what went wrong in words its maker can act on. */
const dot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
export async function tryOut(dir) {
  const m = aboutOf(dir), out = [], add = t => { t = line(t, 320); if (t && out.length < 12 && !out.includes(t)) out.push(t) }; if (m.wrong) return [m.wrong]; if (!m.name) add('addon.json has no name.')
  let made; try { made = single(dir, 2e7) } catch (e) { return [e.message] } if (made.net.length) add(`index.html loads files from ${made.net.join(', ')}. That is blocked: write it yourself or use the kit.`); if (made.missing.length) add(`These files do not exist: ${made.missing.slice(0, 4).join(', ')}.`); if (made.pages.length) add('It links to other pages. An add-on is one page: use easel.tabs instead.')
  const ctx = await (await getBrowser()).newContext({ viewport: m.as === 'card' ? { width: m.width, height: 720 } : { width: 1280, height: 800 }, acceptDownloads: false }), data = {}, used = new Set(); let calls = 0, doing = '', heard = new Set()
  try {
    const p = await ctx.newPage(), note = t => { t = String(t).replace(/http:\/\/addon\.test\/?/g, '').replace(/^Uncaught (\(in promise\) )?/, ''); if (/ResizeObserver loop|favicon|play\(\) request/i.test(t) || heard.has(t)) return; heard.add(t); add(`${doing ? doing + ': ' : 'When it opens: '}${t}`) }
    p.setDefaultTimeout(2500); p.on('pageerror', e => note(e.message || e)); p.on('dialog', d => d.dismiss().catch(() => {})); p.on('filechooser', f => { calls++; f.setFiles({ name: 'picture.png', mimeType: 'image/png', buffer: dot }).catch(() => {}) })
    p.on('console', c => { if (c.type() !== 'error') return; const t = c.text(), v = t.match(/Refused to (.+?) because it violates|(?:Loading|Connecting|Executing|Framing)[^.]*violates/i); note(v ? `Blocked in an add-on: ${t.slice(0, 140)}` : t) })
    await ctx.exposeFunction('__easelCheck', async (what, a) => {
      calls++; try {
        if (what === 'save') { if (a.value === undefined) delete data[a.key]; else data[a.key] = a.value; if (JSON.stringify(data).length > 12e6) throw new Error('It saves too much.') } else if (what === 'get') { used.add('sites'); return { value: await reach(a.url, m.sites, a.as) } }
        else if (what === 'ask') { used.add('ai'); if (!m.ai) throw new Error('easel.ask needs "ai": true in addon.json'); return { value: a.like || 'A short sample answer.' } }
        else if (what === 'canvas' || what === 'canvases') { if (!m.canvas) throw new Error(`easel.${what} needs "canvas": true in addon.json`); const c = { id: '1', title: 'Coffee shop', picture: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', words: 'A coffee shop', text: 'Good coffee', colors: ['#f5efe6', '#2f2a26'], fonts: [], html: '<h1>Good coffee</h1>', requests: ['A coffee shop'], updated: Date.now() }; return { value: what === 'canvas' ? c : [c, { ...c, id: '2', title: 'Portfolio' }] } }
        return { value: null }
      } catch (e) { if (what === 'get' && e.status !== 403) return { wrong: e.message }; note(e.message); return { wrong: e.message } }
    })
    await ctx.route('**', r => r.request().url() === 'http://addon.test/' ? r.fulfill({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': box }, body: boxed(made.html, { data, about: m, check: true }) }) : r.abort())
    const openIt = async () => { await p.goto('http://addon.test/', { waitUntil: 'load', timeout: 12000 }); await p.waitForTimeout(500); for (let n = 0; n < 12 && await p.evaluate(() => /\b(loading|checking)\b/i.test(document.body.innerText)).catch(() => false); n++) await p.waitForTimeout(300) }
    await openIt()
    const words = (await p.evaluate(() => document.body.innerText)).trim(); if (words.length < 3 && !await p.locator('canvas,svg,img,input,button').count()) { add('It opens as an empty page.'); return out } const soon = words.match(/.{0,30}\b(coming soon|lorem ipsum|not implemented|placeholder text)\b.{0,20}/i); if (soon) add(`It says “${soon[0].trim()}”. Make that part work or take it out.`)
    const wide = async w => { const over = await p.evaluate(() => { const W = document.documentElement.clientWidth; if (document.documentElement.scrollWidth <= W + 2) return null; const e = [...document.body.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > W + 2 && e.checkVisibility()).at(-1); return e ? `${e.localName}${e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : ''}${e.textContent.trim() ? ` “${e.textContent.trim().slice(0, 30)}”` : ''}` : 'something' }); if (over) add(`At ${w} pixels wide it is too wide for the screen: ${over} sticks out.`) }
    await wide(m.as === 'card' ? m.width : 1280)
    const bare = await p.evaluate(() => [...document.querySelectorAll('button,input:not([type=hidden]),select,textarea')].filter(e => e.checkVisibility() && !(e.getAttribute('aria-label') || e.title || e.innerText?.trim() || e.labels?.length || e.placeholder || /^(submit|button)$/.test(e.type) && e.value)).length); if (bare) add(`${bare} ${bare === 1 ? 'control has' : 'controls have'} no name. Give each a label or aria-label.`)
    const fill = () => p.evaluate(() => { const root = document.querySelector('dialog[open]') || document; for (const e of root.querySelectorAll('input,textarea')) { if (!e.checkVisibility() || e.value || e.disabled || e.readOnly || /^(checkbox|radio|file|color|range|hidden|submit|button)$/.test(e.type)) continue; e.value = { number: '5', date: '2027-01-15', time: '09:30', url: 'https://example.com', email: 'ada@example.com', month: '2027-01', 'datetime-local': '2027-01-15T09:30' }[e.type] || 'Test'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) } })
    const state = () => p.evaluate(() => { const h = s => { let n = 0; for (let i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) | 0; return n }; return h(document.documentElement.innerHTML) + ':' + [...document.querySelectorAll('input,select,textarea')].map(e => e.type === 'checkbox' ? e.checked : e.value).join('|') + ':' + document.getAnimations().length + ':' + scrollY })
    const seen = new Set(), dead = []; const until = Date.now() + 22000
    for (let n = 0; n < 26 && Date.now() < until; n++) { // whatever is there to press, one after the other, also what only shows up on the way
      const next = await p.evaluate(({ sel, had }) => { const root = document.querySelector('dialog[open]') || document, name = e => (e.getAttribute('aria-label') || e.innerText || e.labels?.[0]?.innerText || e.title || e.type || '').trim().replace(/\s+/g, ' ').slice(0, 50); const all = [...root.querySelectorAll(sel)].filter(e => e.checkVisibility() && !e.disabled && e.getBoundingClientRect().width > 3); const same = {}; for (const e of all) { const k = (root === document ? '' : 'window ') + name(e) + '|' + e.localName, i = same[k] = (same[k] || 0) + 1; if (i > 2 || had.includes(k + i)) continue; document.querySelectorAll('[data-easel-try]').forEach(x => x.removeAttribute('data-easel-try')); e.setAttribute('data-easel-try', ''); const tried = window.__easelTried ||= new WeakSet(), again = tried.has(e); tried.add(e); return { again, key: k + i, name: name(e), on: e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-pressed') === 'true', kind: e.type === 'checkbox' || e.type === 'radio' ? 'box' : e.localName } } return root === document ? null : { stuck: true } }, { sel: pressable, had: [...seen] })
      if (!next) break; if (next.stuck) { await p.keyboard.press('Escape'); await p.waitForTimeout(80); if (await p.locator('dialog[open]').count()) { add('A window it opens can not be closed with Escape.'); break } continue }
      seen.add(next.key); await fill(); doing = `After pressing “${next.name}”`; const b = p.locator('[data-easel-try]').first(), was = await state().catch(() => ''), c = calls, errs = out.length
      try { await b.click({ timeout: 3000 }) } catch (e) { if (/intercepts pointer events/.test(e.message)) add(`“${next.name}” can not be pressed because something lies over it.`); continue } await p.waitForTimeout(160)
      if (calls === c && errs === out.length && !next.on && !next.again && next.kind === 'button' && was === await state().catch(() => 'x') && !await p.locator('canvas').count()) dead.push(next.name)
    }
    if (dead.length) add(`Pressing ${dead.slice(0, 4).map(d => `“${d}”`).join(', ')} does nothing that can be seen. Make it work, or say why with easel.say.`)
    doing = 'Opened again with what was saved'; await openIt(); if (!(await p.evaluate(() => document.body.innerText)).trim() && !await p.locator('canvas,svg,img,input,button').count()) add('Opened again with saved data, it is empty.')
    if (m.as === 'page') { await p.setViewportSize({ width: 390, height: 800 }); await p.waitForTimeout(200); await wide(390) }
    return out
  } finally { await ctx.close().catch(() => {}) }
}
