// Easelbot opened from somewhere else. Everything the page asks for goes through one sealed line to the computer it belongs to.
import { Caller, Remote, b64, text } from './tunnel.js'
const te = new TextEncoder(), sub = crypto.subtle, read = (k, d) => { try { return JSON.parse(localStorage[k]) } catch { return d } }, places = () => read('places', []), keepPlaces = l => { localStorage.places = JSON.stringify(l.slice(0, 60)) }
const el = (tag, a = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(a)) if (k === 'class') n.className = v; else if (k in n) n[k] = v; else n.setAttribute(k, v); n.append(...kids.flat().filter(x => x || x === 0)); return n }
const room = location.pathname.match(/^\/r\/([0-9a-f]{32})$/)?.[1], say = (title, words, ...more) => { document.body.className = 'far'; document.body.replaceChildren(el('main', { class: 'far-m' }, el('h1', {}, title), el('p', {}, words), ...more)) }

/* ---------- account: a locked box with the list of places ---------- */
/** The password makes two keys here in the browser. One proves who you are, the other locks the box and is never sent. */
async function keysOf(name, pass) {
  const base = await sub.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveBits']), all = new Uint8Array(await sub.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('loupe account ' + name.trim().toLowerCase()), iterations: 600000 }, base, 256)), h = await sub.importKey('raw', all, 'HKDF', false, ['deriveBits']), part = async i => new Uint8Array(await sub.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: te.encode(i) }, h, 256))
  return { pass: b64(await part('who')), lock: b64(await part('box')) }
}
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), aes = k => sub.importKey('raw', bytes(k), 'AES-GCM', false, ['encrypt', 'decrypt'])
const lock = async (k, v) => { const iv = crypto.getRandomValues(new Uint8Array(12)), x = new Uint8Array(await sub.encrypt({ name: 'AES-GCM', iv }, await aes(k), te.encode(JSON.stringify(v)))), o = new Uint8Array(12 + x.length); o.set(iv); o.set(x, 12); let s = ''; for (let i = 0; i < o.length; i += 3000) s += b64(o.slice(i, i + 3000)); return s }
const unlock = async (k, s) => { const b = bytes(s); return JSON.parse(text(new Uint8Array(await sub.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await aes(k), b.slice(12))))) }
/** Only what the site needs to know ever leaves: never the key that opens the box. */
const post = async (deed, { name, pass, box, rev }) => { const r = await fetch0('/account/' + deed, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, pass, box, rev }) }), j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status }); return j }
const fetch0 = window.fetch.bind(window)
/** Both lists together. For the same place the newest wins, also when it was taken off the list. */
const merge = (a, b) => { const m = new Map(); for (const p of [...a, ...b]) if (p?.room && (!m.has(p.room) || (p.at || 0) > (m.get(p.room).at || 0))) m.set(p.room, p); return [...m.values()].sort((x, y) => (y.at || 0) - (x.at || 0)) }
let synced = 0
async function sync(tries = 3) {
  const a = read('account'); if (!a) return; const got = await post('open', a), had = await unlock(a.lock, got.box), all = merge(had, places()); synced = Date.now(); keepPlaces(all); if (JSON.stringify(all) === JSON.stringify(merge(had, []))) return // nothing new to save
  try { await post('save', { name: a.name, pass: a.pass, rev: got.rev, box: await lock(a.lock, all) }) } catch (e) { if (e.status === 409 && tries) return sync(tries - 1); throw e }
}
const note = p => { keepPlaces(merge([{ ...places().find(x => x.room === p.room), ...p, at: Date.now() }], places())); sync().catch(() => {}) }

/* ---------- first page ---------- */
const drop = r => { keepPlaces(merge([{ room: r, at: Date.now() }], places())); sync().catch(() => {}) }
/** Sign in or make an account. `then` runs once this browser holds the keys. */
function door(then, first = 'make') {
  const make = first === 'make', name = el('input', { type: 'text', autocomplete: 'username', placeholder: 'Email or name', ariaLabel: 'Email or name', maxLength: 60, spellcheck: false, autocapitalize: 'none' }), pass = el('input', { type: 'password', autocomplete: make ? 'new-password' : 'current-password', placeholder: 'Password', ariaLabel: 'Password' }), wrong = el('p', { class: 'far-w', role: 'alert' }), go = el('button', { class: 'btn main' }, make ? 'Create account' : 'Sign in')
  const box = el('form', { class: 'far-a', onsubmit: async e => {
    e.preventDefault(); wrong.textContent = ''; if (make && pass.value.length < 10) { wrong.textContent = 'Use at least 10 characters. A short sentence works well.'; return } go.disabled = true; go.textContent = 'One moment…'
    try { const k = await keysOf(name.value, pass.value), x = { name: name.value.trim().toLowerCase(), ...k }; if (make) await post('make', { name: x.name, pass: k.pass, box: await lock(k.lock, places()) }); else await post('open', x); localStorage.account = JSON.stringify(x); await sync(); then() } catch (e) { wrong.textContent = e.message; go.disabled = false; go.textContent = make ? 'Create account' : 'Sign in' }
  } }, name, pass, wrong, go, make && el('small', {}, 'Keep this password safe. It locks your account, so nobody can reset it, not even the people who run this site.'), el('p', { class: 'far-s' }, make ? 'Already have an account? ' : 'New here? ', el('button', { type: 'button', onclick: () => box.replaceWith(door(then, make ? 'in' : 'make')) }, make ? 'Sign in' : 'Create one')))
  setTimeout(() => name.focus()); return box
}
let timer = 0
async function start() {
  clearTimeout(timer); const a = read('account'), list = places().filter(p => p.key)
  if (!a && !list.length) return say('Your canvases, anywhere', 'Sign in with the account you made in Easelbot on your computer.', door(start, 'in'))
  if (a && (!list.length || Date.now() - synced > 60000)) try { await sync() } catch (e) { if (e.status === 401) { delete localStorage.account; return start() } } const all = places().filter(p => p.key), on = new Set(await fetch0('/online', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rooms: all.map(p => p.room) }) }).then(r => r.json()).then(x => x.on || [], () => []))
  const mine = all.filter(p => p.role === 'own'); if (mine.length === 1 && on.has(mine[0].room) && !/all/.test(location.search)) return location.replace('/r/' + mine[0].room)
  const row = p => el('li', { class: on.has(p.room) ? 'on' : '' }, el('a', { href: '/r/' + p.room }, el('i'), el('span', {}, el('b', {}, p.role === 'own' ? p.name || 'My computer' : `${p.owner || 'Someone'}’s canvases`), el('small', {}, on.has(p.room) ? { own: 'On', watch: 'You can watch', comment: 'You can comment', bring: 'You can comment', ask: 'You can ask the AI' }[p.role] || 'On' : 'Off. Open Easelbot on that computer.'))), el('button', { type: 'button', class: 'btn slim', onclick: () => { drop(p.room); start() } }, 'Remove')), rest = all.filter(p => p.role !== 'own')
  say(all.length ? 'Your canvases' : 'Almost there', all.length ? 'Pick where to go. Everything stays on the computer itself.' : 'Open Easelbot on your computer, press “Use anywhere” and sign in with this account. It shows up here by itself.', mine.length > 0 && el('ul', { class: 'far-l' }, mine.map(row)), rest.length > 0 && el('h2', {}, 'Shared with you'), rest.length > 0 && el('ul', { class: 'far-l' }, rest.map(row)), a ? el('div', { class: 'far-a' }, el('span', {}, `Signed in as ${a.name}`), el('button', { type: 'button', class: 'btn', onclick: () => { delete localStorage.account; delete localStorage.places; start() } }, 'Sign out')) : el('div', { class: 'far-k' }, el('p', {}, 'Make an account to have these on your other devices too.'), door(start)))
  timer = setTimeout(() => document.hidden ? (timer = setTimeout(start, 10000)) : document.activeElement?.matches('input') || start(), 15000)
}

/** The computer that opened this page wants to be in your account. */
async function add() {
  const m = location.hash.match(/^#([0-9a-f]{32})\.([\w-]{43})\.([0-9a-f]{48})\.(.{1,200})$/); if (m) { sessionStorage.add = JSON.stringify(m.slice(1)); history.replaceState(null, '', '/add') } const got = (() => { try { return JSON.parse(sessionStorage.add) } catch { return null } })(); if (!got) return location.replace('/')
  const [where, print, ticket, raw] = got; let called; try { called = decodeURIComponent(raw).slice(0, 60) } catch { called = 'This computer' } const a = read('account')
  if (!a) return say('Use Easelbot anywhere', 'Make an account once. Then open this site on your phone or any computer, sign in, and your canvases are there.', door(add))
  const go = async () => {
    say('Connecting your computer', 'This takes a moment.')
    try {
      const w = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/v/${where}`); w.binaryType = 'arraybuffer'; const line = new Caller(print, b => w.readyState === 1 && w.send(b), () => {}, () => w.close()), r = new Remote(line); w.onopen = () => line.start(); w.onmessage = e => line.hear(new Uint8Array(e.data)); const late = setTimeout(() => w.close(), 12000)
      await Promise.race([line.ready, new Promise((_, no) => { w.onclose = e => { line.stop(); no(new Error(e.code === 4029 ? 'The Easelbot website reached its limit for today. Try again tomorrow.' : e.code === 4030 ? 'The Easelbot website is full right now. Try again in a few minutes.' : 'That computer did not answer. Is Easelbot still open there?')) } })]); clearTimeout(late); const x = await r.ask('POST', '/enter', { 'content-type': 'application/json' }, JSON.stringify({ ticket, name: 'Account ' + a.name })); w.close(); if (x.status !== 200) throw new Error('This page was already used. Press “Use anywhere” in Easelbot again.')
      keepPlaces(merge([{ room: where, print, key: JSON.parse(text(x.body)).key, role: 'own', name: called, at: Date.now() }], places())); await sync(); delete sessionStorage.add
      say('You’re connected', `${called} is in your account now. On your phone or another computer, open this address and sign in as ${a.name}:`, el('p', { class: 'far-u' }, location.host), el('p', { class: 'far-n' }, 'Your computer has to be on, with Easelbot open.'), el('a', { class: 'btn main', href: '/r/' + where }, 'Try it here'))
    } catch (e) { delete sessionStorage.add; say('That did not work', e.message || 'Try again from Easelbot.', el('a', { class: 'btn', href: '/?all' }, 'To the start')) }
  }
  say(`Connect ${called}?`, `It goes into the account ${a.name}. Whoever signs in there can see your canvases and ask the AI on that computer. Only go on if you just pressed “Use anywhere” in Easelbot.`, el('div', { class: 'far-a' }, el('button', { type: 'button', class: 'btn main', onclick: go }, 'Connect'), el('button', { type: 'button', class: 'btn', onclick: () => { delete localStorage.account; delete localStorage.places; add() } }, 'Use another account')))
}

/** What this device is called in the list on the computer. */
const kind = () => { const a = navigator.userAgent; return /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) || (/Macintosh/.test(a) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(a) ? /Mobile/.test(a) ? 'Android phone' : 'Android tablet' : /Macintosh/.test(a) ? 'Mac' : /Windows/.test(a) ? 'Windows computer' : /Linux/.test(a) ? 'Linux computer' : 'Another device' }
/* ---------- one computer ---------- */
async function visit() {
  const m = location.hash.match(/^#([\w-]{43})\.([0-9a-f]{48})$/); history.replaceState(null, '', location.pathname); let p = places().find(x => x.room === room) || { room }; if (m) p = { ...p, print: m[1] }
  if (!p.print) return say('This link is not complete', 'Ask for a new one, and open it exactly as it was sent.', el('a', { class: 'btn', href: '/?all' }, 'To the start'))
  say('Opening the canvas', 'Making a safe connection.'); let remote, live = null
  /** The website reached its limit for the day. This page says so once and stops asking. */
  const rest = () => { if (resting) return; resting = true; say('That’s it for today', 'The Easelbot website reached its limit for the day. It opens again at ' + new Date(Date.now() + 864e5 - Date.now() % 864e5).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '. Easelbot on the computer itself keeps working.', el('a', { class: 'btn', href: '/?all' }, 'To the start')) }
  const connect = () => new Promise((ok, no) => { const w = new WebSocket0(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/v/${room}`); w.binaryType = 'arraybuffer'; const line = new Caller(p.print, b => w.readyState === 1 && w.send(b), () => {}, () => w.close()), r = new Remote(line), late = setTimeout(() => w.close(), 12000); r.ping = () => w.readyState === 1 && w.send('{"ping":1}'); w.onopen = () => line.start(); w.onmessage = e => typeof e.data === 'string' ? r.beat?.() : line.hear(new Uint8Array(e.data)); w.onclose = e => { line.stop(); if (e.code === 4029) rest(); if (e.code === 4030) busy = Date.now() + 3e4 + Math.random() * 3e4; no(new Error(e.code === 4029 ? 'full' : e.code === 4030 ? 'busy' : 'away')) }; line.ready.then(() => { clearTimeout(late); ok(r) }, no) })
  let pending = null, resting = false, busy = 0, paused = null, touched = Date.now(), hid = 0
  /** Nobody is looking: the line is put down, so it costs nothing and leaves room for someone else. It comes back by itself, or with one press. */
  const pause = ask => {
    if (paused || resting || !remote || remote.line.dead) return; let go; paused = new Promise(ok => { go = ok }); const r = remote, box = !ask ? null : el('div', { class: 'closed', role: 'alertdialog' }, el('b', {}, 'Still there?'), el('p', {}, 'Nothing was touched here for half an hour, so this page took a break. Your AI keeps working on the computer.'), el('button', { type: 'button', class: 'btn main', onclick: () => wake() }, 'Continue'))
    const wake = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', wake); box?.remove(); touched = Date.now(); hid = 0; paused = null; go() }; if (box) { document.body.append(box); box.querySelector('button').focus() } else document.addEventListener('visibilitychange', wake); r.line.stop()
  }
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(e, () => { touched = Date.now() }, { passive: true, capture: true }); document.addEventListener('visibilitychange', () => { hid = document.hidden ? Date.now() : 0; if (!hid) touched = Date.now() })
  setInterval(() => { if (remote?.open?.size) return; const now = Date.now(); if (hid ? now - hid > (localStorage.alerts === '1' ? 72e5 : 3e5) : now - touched > 18e5) pause(!hid) }, 15000)
  const line = async () => { if (paused) await paused; if (resting) throw new Error('full'); if (Date.now() < busy) throw new Error('busy'); if (remote && !remote.line.dead) return remote; pending ??= connect().then(r => remote = r).finally(() => { pending = null }); return pending }
  const WebSocket0 = window.WebSocket
  try { await line() } catch (e) { if (e.message === 'full') return; if (e.message === 'busy') { setTimeout(() => location.reload(), 3e4 + Math.random() * 3e4); return say('It’s full right now', 'As many people as fit are using the Easelbot website, or this computer. This page tries again by itself.', el('a', { class: 'btn', href: '/?all' }, 'To the start')) } return say(/not the computer/.test(e.message) ? 'This is not the right computer' : 'That computer is not reachable', /not the computer/.test(e.message) ? 'The link was made for another one, so nothing was opened.' : 'It may be off, or Easelbot is closed there. This page tries again by itself.', el('a', { class: 'btn', href: '/?all' }, 'To the start')) ?? (/not the computer/.test(e.message) || setTimeout(() => location.reload(), 8000)) }
  if (m) { const r = await remote.ask('POST', '/enter', { 'content-type': 'application/json', ...(p.key && { authorization: 'Bearer ' + p.key }) }, JSON.stringify({ ticket: m[2], name: kind() })); if (r.status === 200) p.key = JSON.parse(text(r.body)).key }
  if (!p.key) return say('That link was already used', 'Every link works once. Ask for a new one.', el('a', { class: 'btn', href: '/?all' }, 'To the start'))
  const ask = async (method, path, type, body) => (await line()).ask(method, path, { authorization: 'Bearer ' + p.key, ...(type && { 'content-type': type }) }, body)
  const who = await ask('GET', '/api/state'); if (who.status === 401) { keepPlaces(merge([{ room, at: Date.now() }], places())); return say('You no longer have access', 'Ask for a new link if you still need it.', el('a', { class: 'btn', href: '/?all' }, 'To the start')) }
  const me = JSON.parse(text(who.body)).me; note({ ...p, role: me.role, owner: me.owner || (me.role === 'own' ? me.name : '') })
  // From here on the page works as at home: its questions, live news and pictures simply take the sealed line.
  window.fetch = async (u, o = {}) => { const url = new URL(u, location.href); if (url.origin !== location.origin || !/^\/api\//.test(url.pathname)) return fetch0(u, o); const b = o.body, raw = b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : b instanceof ArrayBuffer ? new Uint8Array(b) : b, r = await ask(o.method || 'GET', url.pathname + url.search, new Headers(o.headers).get('content-type') || (b instanceof Blob ? b.type : ''), raw); return new Response(r.status === 204 ? null : r.body, { status: r.status, headers: r.headers }) }
  window.WebSocket = class { constructor() { this.readyState = 0; this.soon = new Map(); line().then(r => { if (this.readyState === 3) return; this.r = r; this.readyState = 1; this.t = setInterval(r.ping, 30000); r.beat = () => this.onmessage?.({ data: '{"type":"hi"}' }); r.news = t => this.readyState === 1 && this.onmessage?.({ data: t }); r.gone = () => this.close(); this.onopen?.() }, () => this.close()) } send(t) { let x = JSON.parse(t); if ('key' in x) x = { key: p.key }; const k = ['at', 'view', 'draft', 'ink'].find(k => k in x); if (!k) { if ('watch' in x) this.soon.clear(); return this.r.tell(JSON.stringify(x)) } this.soon.set(k, x); this.w ??= setTimeout(() => { this.w = null; if (this.readyState === 1) for (const x of this.soon.values()) this.r.tell(JSON.stringify(x)); this.soon.clear() }, 200) } close() { if (this.readyState === 3 || (paused && !this.r)) return; this.readyState = 3; clearInterval(this.t); if (this.r) { this.r.news = this.r.gone = this.r.beat = null; this.r.line.stop(); this.r.line.end?.() } setTimeout(() => this.onclose?.()) } }
  window.sealedPanel = f => { const path = f.dataset.path, on = async e => { if (e.source !== f.contentWindow || e.data !== 'ready') return; removeEventListener('message', on); const r = await ask('GET', path); f.contentWindow?.postMessage(text(r.body), '*') }; addEventListener('message', on) }
  const had = new Map(); navigator.serviceWorker.addEventListener('message', async e => { const at = e.data?.shot, port = e.ports[0]; if (!port || !/^\/shots\/[0-9a-f]{32}\.png$/.test(at || '')) return; let x = had.get(at); if (!x) { x = ask('GET', at).then(r => r.status === 200 ? r.body : null, () => null); had.set(at, x); if (had.size > 120) had.delete(had.keys().next().value) } const b = await x; if (!b) had.delete(at); port.postMessage(b) })
  await navigator.serviceWorker.register('/sw.js'); if (!navigator.serviceWorker.controller) await new Promise(ok => { navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }); setTimeout(ok, 4000) })
  document.body.className = ''; document.body.replaceChildren(...home); localStorage.access = 'far'; delete localStorage.active; await import('/app.js')
}
const home = [...document.body.childNodes].filter(n => n.nodeName !== 'SCRIPT'); room ? visit().catch(e => { console.error(e); say('Something went wrong', 'Reload the page to try again.') }) : location.pathname === '/add' ? add() : start()
