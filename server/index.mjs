#!/usr/bin/env node
import { look } from './disk.mjs'
import { damaged } from './saved.mjs'
import { speedFor } from './speed.mjs'
import { People, refuse, sees, secretFile } from './people.mjs'
import { listen, report } from './report.mjs'
import { createServer } from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto'
import { readdirSync, statSync, createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startOpenCode, withoutOpenCode } from './opencode.mjs'
import { Boards, shortName } from './boards.mjs'
import { closeBrowser, fetchBrowser, findBrowser } from './shots.mjs'
import { stopAllDev } from './preview.mjs'
import { answer } from './tools.mjs'
import { inside, list, read } from './files.mjs'
import { makeTickets } from './tickets.mjs'
import { hostname } from 'node:os'
import { Count, counts } from './count.mjs'
import { Far } from './far.mjs'
import { Pace } from '../public/pace.js'
import { Mates } from './mates.mjs'
import { Team } from './team.mjs'
import { Crew, Looks } from './crew.mjs'
import { files as viewFiles } from '../public/views/all.js'
import { Joined } from './joined.mjs'
import { homeAddress, isHome, makeSession } from './network.mjs'
import { accept, pack } from './socket.mjs'
import { Setup, calls } from './setup.mjs'
import { Programs } from './agents.mjs'
import { zip } from './zip.mjs'
import { single } from './single.mjs'
import { Hands, sealed, toolPage } from './hands.mjs'
import * as git from './changes.mjs'
import { Terminal } from './terminal.mjs'
import { Studio } from './studio.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const home = process.env.EASELBOT_HOME || join(root, 'data')
let port = Number(process.env.PORT || 4747)
const keyFile = join(home, 'access-key')
let key
try {
  mkdirSync(home, { recursive: true })
  if (existsSync(keyFile)) key = readFileSync(keyFile, 'utf8').trim()
  if (!key) { key = randomBytes(24).toString('hex'); writeFileSync(keyFile, key, { mode: 0o600 }) }
} catch (e) {
  console.error(e.code ? 'Easelbot cannot use its data folder. Check permissions and free space. ' + e.message : e.message); process.exit(1)
}
const hash = s => createHash('sha256').update(s).digest()
const allowed = (a, k) => timingSafeEqual(hash(a || ''), hash('Bearer ' + k))

for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => { if (!ready) process.exit(0) }); process.once('disconnect', () => { if (!ready) process.exit(0) }) // closed while still starting: nothing may stay behind
let ready = false
const oc = await startOpenCode({ cwd: home, note: join(home, 'opencode.json') }).catch(e => { if (!e.missing) console.error('OpenCode could not start:', e.message); return withoutOpenCode(!e.missing) })
let joined = null
const removing = new Map(), clients = new Set(), tickets = makeTickets(), people = new People(home)
/** Everyone gets the news, a guest only about the canvases shared with them. */
/** A canvas as a guest gets it: without where it lives on this computer. */
const shown = b => ({ ...b, dir: basename(b.dir), offers: [], asks: b.asks.map(({ id }) => ({ id })), from: undefined, sessionID: undefined, fine: undefined, role: undefined, previewURL: undefined, liveURL: undefined })
let stamp = Date.now(); const emit = m => { stamp++; if (m.type !== 'gone' && removing.has(m.board?.id || m.id)) return; if (m.board?.hidden || (m.id && boards.boards.get(m.id)?.hidden)) return joined?.heard(m); let s, g; const about = m.board?.id || (m.type === 'live' || m.type === 'gone' ? m.id : null); for (const c of clients) if (!c.person || (m.type !== 'folders' && m.type !== 'crew' && m.type !== 'looks' && m.type !== 'app' && m.type !== 'saved' && m.type !== 'unsaved' && (!about || sees(c.person, about)))) give(c, m, c.person && m.board ? g ??= pack({ ...m, board: shown(m.board) }) : s ??= pack(m)) }
/** Someone far away gets the newest state a few times a second, everyone here gets every step. */
const give = (c, m, s) => c.pace ? c.pace.say(m, s.text) : c.raw(s)
const self = () => ({ id: 'owner', name: people.owner || 'Owner', color: '#6b7075', role: 'own' })
/** Who has Easelbot open, and on which canvas. Someone on two screens counts once. */
let hereTimer; const here = () => { clearTimeout(hereTimer); hereTimer = setTimeout(() => { const l = [...clients].map(c => ({ ...(c.person ? people.card(c.person) : self()), board: c.board || null })); for (const c of clients) { const mine = c.person?.id || 'owner', seen = new Map(); for (const p of l) if (p.id !== mine && (!p.board || sees(c.person, p.board)) && (!seen.has(p.id) || p.board)) seen.set(p.id, p); c.send({ type: 'here', here: [...seen.values()] }) } }, 60) }
const dropped = (id, revoked = false) => {
  for (const c of clients) if (c.person?.id === id) {
    if (revoked) c.send({ type: 'revoked' })
    c.hear = () => {}; clients.delete(c); c.close()
  }
}
/** Shows the project in the file manager. Only ever a folder, never a file, so nothing the agent made can be started this way. */
function openFolder(dir) { if (!statSync(dir).isDirectory()) return; const c = spawn(process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open', [dir], { detached: true, stdio: 'ignore' }); c.on('error', e => console.error(e.message)); c.unref() }
const boards = new Boards({ home, oc, emit, reserved: () => [port, oc.port] })
boards.speed.send = list => {
  for (const c of clients) if (c.speed && c.board && c.behind < 1e5 && !removing.has(c.board)) {
    const m = speedFor(boards.boards, c.board, c.person, list); if (!m || (!m.rate && !c.moving)) continue
    c.moving = !!m.rate; c.raw(pack(m))
  }
}
const studio = new Studio(boards, undefined, port)
// Canvases that run on another AI program go to that program on this computer; everything else goes to OpenCode.
const programs = boards.programs = new Programs({ home, emit: e => boards.onEvent(e), readable: [join(home, 'uploads'), join(home, 'shots')], more: (dir, sid) => boards.connections(dir, sid) }), toOpenCode = oc.call
oc.call = async (m, path, b, ...rest) => { const own = programs.pick(m, path, b); if (own) return own.call(m, path, b); const r = await toOpenCode(m, path, b, ...rest); return path === '/api/session/active' ? { ...r, data: { ...r.data, ...programs.busy() } } : r }
const mates = boards.mates = new Mates(boards), team = boards.team = new Team(boards)
const looks = boards.looks = new Looks(home, list => emit({ type: 'looks', looks: list })), lookPics = readdirSync(new URL('../public/looks/', import.meta.url)).filter(f => /^[a-z]+\.webp$/.test(f))
const crew = boards.crew = new Crew(home, agents => emit({ type: 'crew', agents }))
const setup = boards.setup = new Setup({ home, oc, boards, programs }), hands = new Hands(boards, setup)
setInterval(() => setup.tick(), 15000).unref()
oc.listen(e => boards.onEvent(e), () => boards.resync().catch(e => console.error(e.message)), () => boards.restarted())
/** Says it is still here. Someone far away asks the line itself instead, so a canvas nobody touches lets the website sleep. */
setInterval(() => { const s = pack({ type: 'hi' }); for (const c of clients) if (!c.far) c.raw(s) }, 20000).unref()

boards.loadModels = () => models()
/** Right after its start OpenCode first names every model it knows, and only a moment later the ones this person can use. So the first list counts once it has stayed the same for a while. */
const readList = () => Promise.all([oc.call('GET', '/api/model'), oc.call('GET', '/api/model/default').catch(() => null)])
let settling, settled = false
async function settle() {
  let was = '', since = 0, r; for (const end = Date.now() + 9000; ;) { r = await readList(); const l = r[0].data, now = l.map(m => m.providerID + '/' + m.id).sort().join() + '|' + r[1]?.data?.id; if (now !== was) { was = now; since = Date.now() } if (oc.missing || Date.now() > end || (l.length && Date.now() - since >= 1300)) break; await new Promise(r => setTimeout(r, 250)) }
  settled = true; return r
}
const first = () => settling ??= settle().finally(() => { settling = null })
first().catch(() => {}) // starts now, so the list is there by the time someone looks
async function models() {
  let [[{ data }, def], more] = await Promise.all([settled ? readList() : first(), programs.models()])
  data = [...data, ...more]
  const levels = m => (m.variants || []).map(v => v.id); boards.levels = new Map(data.map(m => [`${m.providerID}/${m.id}`, levels(m)]))
  boards.models = data.filter(m => m.capabilities?.tools && m.capabilities.output?.includes('text')).map(({ id, providerID, name }) => ({ id, providerID, name }))
  const own = !def?.data && data.find(m => m.providerID === 'claude-code') || !def?.data && data[0]; if (own) def = { data: own }
  boards.standard = def?.data ? { id: def.data.id, providerID: def.data.providerID } : null
  return {
    models: data.filter(m => m.capabilities?.tools && m.capabilities.output?.includes('text')).map(m => ({ id: m.id, providerID: m.providerID, name: m.name, sees: !!m.capabilities.input?.includes('image'), levels: levels(m), from: programs.label(m.providerID) })),
    defaultModel: def?.data ? { id: def.data.id, providerID: def.data.providerID } : null,
  }
}
const body = q => new Promise((ok, no) => {
  const chunks = []; let n = 0; q.on('data', c => { if (n > 1e6) return; n += c.length; if (n > 1e6) no(Object.assign(new Error('That is too large.'), { status: 413 })); else chunks.push(c) })
  q.on('end', () => { try { if (n > 1e6) return; const j = n ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; ok(j && typeof j === 'object' ? j : {}) } catch { no(Object.assign(new Error('Could not read that.'), { status: 400 })) } }).on('error', no)
})
const json = (r, v, c = 200) => r.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(v))
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }
/** Changes whenever the interface does, so open tabs know to refresh themselves. */
const version = () => Object.values(assets).filter(f => f.startsWith('public/')).map(f => Math.round(statSync(join(root, f)).mtimeMs).toString(36)).join('.')
/** What the page shows about the program itself: a new version on its way, and the browser it takes pictures with. */
/** The app's window for picking a folder, one at a time. */
let picking = null; const pickFolder = at => new Promise((ok, no) => { if (picking) return no(Object.assign(new Error('The window for picking a folder is open already.'), { status: 409 })); picking = m => m.wrong ? no(Object.assign(new Error('That window could not open. Paste the path of the folder instead.'), { status: 500 })) : ok(m.picked); process.send({ pick: true, at }) })
const program = { desktop: process.env.EASELBOT_DESKTOP === '1' && !!process.send, update: null, browser: null }, aboutApp = () => ({ ...program, damaged, unsaved: boards.unsaved, version: about.version, auto: setup.d.updates !== 'off', count: counts() ? setup.d.count !== 'off' : undefined }), tellApp = () => emit({ type: 'app', app: aboutApp() })
const ownBrowser = () => { program.browser = { percent: 0 }; tellApp(); fetchBrowser(percent => { program.browser = { percent }; tellApp() }).then(() => { program.browser = null; tellApp(); boards.browserHere() }, e => { program.browser = { failed: e.message, at: Date.now() }; tellApp(); boards.browserHere(e.message) }) }
boards.needBrowser = () => { if (findBrowser()) return false; const b = program.browser; if (!(b?.percent >= 0) && !(Date.now() - b?.at < 60000)) ownBrowser(); return true }
const hasGit = spawnSync('git', ['--version'], { stdio: 'ignore' }).status === 0 // a new Mac has a git that only says it is missing
const about = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')); listen()
const assets = { '/': 'public/index.html', '/app.js': 'public/app.js', '/canvas.js': 'public/canvas.js', '/cursors.js': 'public/cursors.js', '/style.css': 'public/style.css', '/icon.svg': 'public/icon.svg', '/hl.js': 'node_modules/@highlightjs/cdn-assets/es/highlight.min.js', '/cards.js': 'public/cards.js', '/kit.js': 'public/kit.js', '/idle.js': 'public/idle.js', '/plain.js': 'public/plain.js', '/layout.js': 'public/layout.js', '/first.js': 'public/first.js', '/find.js': 'public/find.js', '/folders.js': 'public/folders.js', '/people.js': 'public/people.js', '/team.js': 'public/team.js', '/roster.js': 'public/roster.js', '/looks.js': 'public/looks.js', '/pick.js': 'public/pick.js', '/qr.js': 'public/qr.js', '/pace.js': 'public/pace.js', ...Object.fromEntries(lookPics.map(f => ['/looks/' + f, 'public/looks/' + f])), '/crew.js': 'public/crew.js', '/motion.js': 'public/motion.js', '/face.js': 'public/face.js', '/views.js': 'public/views.js', '/now.js': 'public/now.js', '/live.js': 'public/live.js', '/views/all.js': 'public/views/all.js', ...Object.fromEntries(viewFiles.map(f => ['/' + f, 'public/' + f])), '/text.js': 'public/text.js', '/setup.js': 'public/setup.js', '/apps.js': 'public/apps.js', '/logos.js': 'public/logos.js', '/panels.js': 'public/panels.js', '/changes.js': 'public/changes.js', '/term.js': 'public/term.js', '/font.woff2': 'node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2' }

/** A file that disappears while it is being sent ends that answer only. */
const pour = (f, r) => createReadStream(f).on('error', () => r.destroy()).pipe(r)
/** `net` is the network session, or nothing for this computer. Each only takes its own key. */
const handle = net => async (q, r) => {
  // Only under its own name. Blocks other websites from reaching the agent.
  const names = net ? net.names || [`${net.host}:${port}`] : [`127.0.0.1:${port}`, `localhost:${port}`]
  if (!names.includes(q.headers.host)) return r.writeHead(403).end()
  const m = q.method; let path; try { path = new URL(q.url, 'http://x').pathname } catch { return r.writeHead(400).end() } // any website may try odd addresses
  r.setHeader('x-content-type-options', 'nosniff'); r.setHeader('referrer-policy', 'no-referrer')
  try {
    if (m === 'GET' && assets[path]) {
      r.writeHead(200, { 'content-type': mime[extname(assets[path])], 'cache-control': path === '/font.woff2' ? 'max-age=604800' : 'no-cache', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; frame-src 'self'" + (net ? '' : ' http://127.0.0.1:* http://localhost:*') + "; connect-src 'self' " + names.map(n => 'ws://' + n).join(' ') })
      return pour(join(root, assets[path]), r)
    }
    const shot = path.match(/^\/shots\/([0-9a-f]{32})\.png$/) // the 128-bit name is the permission
    if (m === 'GET' && shot) {
      const f = join(home, 'shots', shot[1] + '.png'); if (!existsSync(f)) return r.writeHead(404).end()
      r.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'private, max-age=31536000, immutable', 'cross-origin-resource-policy': 'same-origin' }); return pour(f, r)
    }
    const small = m === 'GET' && path.match(/^\/panel\/([0-9a-f]{32})$/) // a small tool the agent made; the address is its permission and the headers seal it in
    if (small) {
      const p = [...boards.boards.values()].flatMap(b => b.items || []).find(x => x.panel?.key === small[1])?.panel; if (!p) return r.writeHead(404).end()
      return r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': sealed }).end(toolPage(p, new URL(q.url, 'http://x').searchParams.has('dark')))
    }
    if (path.startsWith('/tools/') && !net) { // OpenCode calling the visible browser; the random address is its key
      if (q.headers.origin || m !== 'POST') return r.writeHead(m === 'POST' ? 403 : 405).end()
      const secret = path.slice(7); if (![...boards.hooked.values()].includes(secret)) return r.writeHead(404).end()
      const say = x => { const mine = () => { const b = boards.toolBoard(secret, x?.params?._meta?.['ai.opencode/sessionID'] || new URL(q.url, 'http://x').searchParams.get('s')); if (!b) throw new Error('No canvas is working right now.'); return b }; return answer(x, () => boards.browser(mine()), (name, a) => hands.run(mine(), name, a), (name, a) => boards.useApp(mine(), name, a), () => boards.beside(secret)) }, msg = await body(q)
      const a = Array.isArray(msg) ? (await Promise.all(msg.slice(0, 20).map(say))).filter(Boolean) : await say(msg); return a && (!Array.isArray(a) || a.length) ? json(r, a) : r.writeHead(202).end()
    }
    if (path === '/hand' && m === 'POST' && !net) { // a shared link pressed in a normal browser: the open Easelbot asks whether to open it
      if (!names.some(n => q.headers.origin === 'http://' + n)) return r.writeHead(403).end(); const link = String((await body(q)).link || ''), to = [...clients].filter(c => !c.net)
      if (link.length > 400 || !/^https?:\/\/[^\s]+$/.test(link)) return json(r, { error: 'That is not a link.' }, 400); for (const c of to.slice(-1)) c.send({ type: 'hand', link }); if (to.length && program.desktop) process.send({ front: true }); return json(r, { ok: to.length > 0 })
    }
    if (path === '/enter' && m === 'POST') { // a browser opened by the launcher swaps its one-time code for the key
      if (q.headers.origin && !names.some(n => q.headers.origin === 'http://' + n)) return r.writeHead(403).end()
      const x = await body(q), t = String(x.ticket || ''), guest = net && people.enter(t); if (guest) { dropped(people.who(guest).id, true); return json(r, { key: guest }) }
      return (net || { tickets }).tickets.use(t) ? json(r, { key: net?.far ? people.addDevice(typeof x.name === 'string' ? x.name : '', q.headers.authorization) : net ? net.key : key }) : json(r, { error: 'That link was already used.' }, 401)
    }
    if (!path.startsWith('/api/')) return r.writeHead(404).end()
    const who = net ? people.who(q.headers.authorization) : null; if (!who && !allowed(q.headers.authorization, net ? net.key : key) && !(net?.far && people.device(q.headers.authorization))) return json(r, { error: 'This browser is not signed in.' }, 401)

    if (m === 'POST' && path === '/api/ticket' && !net) return json(r, { ticket: tickets.issue() })
    if (m === 'POST' && path === '/api/network' && !net) return json(r, (await body(q)).on ? await shareOn() : shareOff())
    const of = who && path.match(/^\/api\/boards\/([0-9a-f]{16})(\/|$)/)?.[1], ask = who ? { board: of && boards.boards.get(of), at: new URL(q.url, 'http://x').searchParams.get('path') || '' } : null
    if (who) { const why = refuse(who, m, path, ask); if (why) return json(r, { error: why }, 403) }
    if (m === 'GET' && path === '/api/state') return json(r, { at: stamp, boards: new URL(q.url, 'http://x').searchParams.has('me') ? [] : boards.all().filter(b => !removing.has(b.id) && sees(who, b.id)).map(b => who ? shown(b) : b), folders: who ? [] : boards.folders, crew: who ? [] : crew.list, looks: who ? [] : looks.list, version: version(), me: who ? { ...people.card(who), owner: people.owner, queue: 'levels' } : { ...self(), named: !!people.owner, away: !!net, app: aboutApp(), queue: 'levels', disk: program.desktop && !net && /\bElectron\//.test(q.headers['user-agent'] || '') ? 'native' : 'list', missing: [!hasGit && 'git'].filter(Boolean) } })
    if (m === 'POST' && path === '/api/app' && !net) { // the program itself
      const b = await body(q); if (b.do === 'browser') { if (!findBrowser() && !(program.browser?.percent >= 0)) ownBrowser(); return json(r, aboutApp()) } if (!program.desktop) return json(r, { error: 'Only the downloaded app updates itself.' }, 409)
      if (b.do === 'count') { if (b.on) delete setup.d.count; else setup.d.count = 'off'; setup.save() } else if (b.do === 'auto') { if (b.on) delete setup.d.updates; else setup.d.updates = 'off'; setup.save(); process.send({ auto: !!b.on }) } else if (b.do === 'check') { program.update = { state: 'looking' }; process.send({ check: true }) } else if (b.do === 'install') process.send(program.update?.state === 'page' ? { page: true } : { install: true }); tellApp(); return json(r, aboutApp())
    }
    if (path === '/api/far' && !net) { // reaching this computer from anywhere
      if (m === 'GET') return json(r, far.about); const b = await body(q)
      if (m === 'POST' && (b.account || b.phone)) { if (!far.about.on) await far.set({ on: true }); if (far.state !== 'on') { await far.start() } if (far.state !== 'on') return json(r, { error: far.state === 'full' ? 'The Easelbot website reached its limit for today. Try again tomorrow.' : far.state === 'busy' ? 'The Easelbot website is full right now. Try again in a few minutes.' : 'The Easelbot website did not answer. Check your internet and try again.' }, 409); const link = await far.link(far.net.tickets.issue()); if (b.phone) return json(r, { link }); return json(r, { link: link.replace(/\/r\/([0-9a-f]+)#/, '/add#$1.') + '.' + encodeURIComponent(people.owner ? `${people.owner}’s computer` : hostname()) }) }
      if (m === 'PUT') return json(r, await far.set({ ...(typeof b.url === 'string' && { url: b.url }), ...(typeof b.on === 'boolean' && { on: b.on }) }))
      if (m === 'POST') { if (far.state !== 'on') return json(r, { error: 'The relay is not connected.' }, 409); return json(r, { link: await far.link(far.net.tickets.issue()) }) }
      if (m === 'DELETE') { people.dropDevice(b.id); for (const c of clients) if (c.device && !people.device(c.device)) c.close(); return json(r, {}) }
    }
    if (path === '/api/people' && !net) {
      if (m === 'GET') return json(r, { owner: people.owner, on: !!shared, far: far.about, devices: people.devices.map(({ id, name, at }) => ({ id, name, at })), people: people.all() }); const b = await body(q)
      if (m === 'POST' && far.about.first && !shared) { await far.set({ on: true }).catch(() => {}); if (far.state !== 'on') { far.stop(); delete far.d.on; far.save() } } // the first link works from anywhere, unless the website can't be reached
      if (m === 'POST' && far.about.on) { if (far.state !== 'on') return json(r, { error: 'The relay is not connected right now. Try again in a moment.' }, 409); const p = b.id ? people.get(b.id) : people.invite(b); return json(r, { link: await far.link(people.ticket(p.id)), id: p.id, far: true }) }
      if (m === 'POST') { const on = await shareOn(true), p = b.id ? people.get(b.id) : people.invite(b); return json(r, { link: `http://${on.host}:${port}/#t=${people.ticket(p.id)}.${on.print}`, id: p.id }) }
      if (m === 'PATCH') { if (b.owner !== undefined) people.setOwner(b.owner); if (b.id) { people.change(b.id, b); dropped(b.id) } here(); return json(r, {}) }
      if (m === 'DELETE') { people.remove(b.id); dropped(b.id, true); return json(r, {}) }
    }
    if (m === 'GET' && path === '/api/report') { if (net) return json(r, { error: 'You can do this on the computer Easelbot runs on.' }, 403); return json(r, { text: report({ version: about.version, boards: boards.all(), programs: await Promise.all(programs.list.map(async x => ({ name: x.name, ...await x.state().catch(() => ({ installed: true, signedIn: false })) }))) }) }) }
    if (m === 'GET' && path === '/api/models') return json(r, who ? { models: [], defaultModel: null } : await models())
    const pack = m === 'GET' && path.match(/^\/api\/boards\/([0-9a-f]{16})\/zip$/)
    if (pack) { const b = boards.get(pack[1]), name = basename(b.dir).replace(/[^\w.-]+/g, '-') || 'project', z = zip(b.dir, name); r.writeHead(200, { 'content-type': 'application/zip', 'cache-control': 'no-store', 'content-length': z.data.length, 'x-left-out': String(z.left.length) }); return r.end(z.data) }
    const one = m === 'GET' && path.match(/^\/api\/boards\/([0-9a-f]{16})\/single$/); if (one) return json(r, single(boards.get(one[1]).dir))
    const has = m === 'GET' && path.match(/^\/api\/boards\/([0-9a-f]{16})\/(find)$/)
    if (has) return json(r, (await boards.find(has[1], new URL(q.url, 'http://x').searchParams.get('q') || '')).filter(f => !who || !secretFile(f)))
    const see = m === 'GET' && path.match(/^\/api\/boards\/([0-9a-f]{16})\/(files|file)$/)
    if (see) {
      const at = new URL(q.url, 'http://x').searchParams.get('path') || ''
      const dir = boards.get(see[1]).dir, path = who ? inside(dir, at).rel : at
      if (who && secretFile(path)) return json(r, { error: 'That file stays private.' }, 403)
      if (see[2] === 'files') return json(r, list(dir, path).filter(f => !who || !secretFile(f.path)))
      return json(r, read(dir, path))
    }
    if (m === 'POST' && path === '/api/upload') {
      const parts = []; let n = 0; for await (const c of q) { n += c.length; if (n > 25e6) r.setHeader('connection', 'close'); if (n > 25e6) return json(r, { error: 'That file is too large. The limit is 25 MB.' }, 413); parts.push(c) }
      return json(r, boards.uploads.add(new URL(q.url, 'http://x').searchParams.get('name') || '', Buffer.concat(parts)))
    }
    const own = who && m === 'POST' && path.match(/^\/api\/boards\/([0-9a-f]{16})\/own(?:\/([0-9a-f]{16})(?:\/(shot|done))?)?$/)
    if (own) { // their AI, on their computer: words, pictures and one patch
      const l = []; let n = 0; const most = own[3] === 'done' ? 2.2e7 : own[3] === 'shot' ? 8.1e6 : 2e6; for await (const c of q) { n += c.length; if (n > most) return json(r, { error: 'That is too large.' }, 413); l.push(c) } const d = Buffer.concat(l), b = boards.get(own[1]); if (own[3] === 'shot') return json(r, mates.shot(b, who, own[2], d)); let x; try { x = JSON.parse(d) } catch { return json(r, { error: 'Could not read that.' }, 400) }
      return json(r, !own[2] ? await mates.begin(b, who, { id: who.id, name: who.name, color: who.color }, x) : own[3] ? await mates.done(b, who, own[2], x, !!who.own) : mates.report(b, who, own[2], x))
    }
    if (m === 'GET' && /^\/api\/boards\/[0-9a-f]{16}\/mate\/[0-9a-f]{16}$/.test(path)) return json(r, mates.diff(boards.get(path.split('/')[3]), path.split('/')[5]))
    if (path === '/api/joined' && !net) { // canvases of others, opened from here
      if (m === 'GET') return json(r, joined.all()); const b = await body(q); if (m === 'POST') return json(r, b.id ? await joined.open(b.id) : await joined.join(b.link)); if (m === 'DELETE') return json(r, joined.leave(b.id))
    }
    const b = who ? People.trim(path.split('/')[4], await body(q), who.role) : await body(q), me = who ? people.card(who) : self(), by = who || people.list.length ? { id: me.id, name: me.name, color: me.color } : undefined
    if (who) { const why = refuse(who, m, path, { ...ask, text: b.text, talk: !!b.talk }); if (why) return json(r, { error: why }, 403) }
    if (m === 'POST' && path === '/api/boards') return json(r, { id: (await boards.create({ ...b, helps: undefined, hidden: undefined, extra: undefined })).id })
    if (m === 'POST' && path === '/api/compare') return json(r, await boards.compare(b))
    const call = m === 'POST' && path.match(/^\/api\/setup\/(\w+)$/)?.[1]
    if (call) { if (!Object.hasOwn(calls, call)) return json(r, { error: 'Not found' }, 404); if (net && !calls[call]) return json(r, { error: 'You can change this on the computer Easelbot runs on.' }, 403); return json(r, await setup[call](b)) }
    if (path === '/api/crew' || path.startsWith('/api/crew/')) {
      if (net) return json(r, { error: 'You can change this on the computer Easelbot runs on.' }, 403); const i = path.split('/')[3]
      if (m === 'POST' && !i) return json(r, { id: crew.put(b).id }); if (m === 'POST' && i === 'reset') { crew.reset(b.id); return json(r, {}) } if (m === 'DELETE' && i) { crew.drop(i); return json(r, {}) } return json(r, { error: 'Not found' }, 404)
    }
    if (path === '/api/looks' || path.startsWith('/api/looks/')) { if (net) return json(r, { error: 'You can change this on the computer Easelbot runs on.' }, 403); const i = path.split('/')[3]; if (m === 'POST' && !i) return json(r, { id: looks.put(b).id }); if (m === 'DELETE' && i) { looks.drop(i); return json(r, {}) } return json(r, { error: 'Not found' }, 404) }
    if (m === 'POST' && path === '/api/disk') { // only the owner gets here: a guest was refused above
      if (!b.native) return json(r, await look(b.at, d => boards.folder(d))); if (net || !program.desktop) return json(r, { error: 'Only the downloaded app can open that window.' }, 409)
      const p = await pickFolder(typeof b.at === 'string' && existsSync(b.at) ? b.at : ''); return json(r, { path: p ? boards.folder(p) : null })
    }
    if (m === 'PUT' && path === '/api/folders') { boards.setFolders(b.folders); return json(r, {}) }
    const [, , , i, what, sub] = path.split('/')
    if (path.startsWith('/api/boards/') && i) {
      // Give the person time to undo before removing the session, pictures and any project copy.
      if (m === 'POST' && what === 'remove') {
        const board = boards.get(i)
        if (board.status === 'working') return json(r, { error: 'Stop the agent first.' }, 409)
        if (!removing.has(i)) {
          removing.set(i, setTimeout(async () => {
            removing.delete(i)
            try { await boards.remove(i) } catch (e) { console.error(e.message); boards.touch(board) }
          }, 12000))
          emit({ type: 'gone', id: i })
        }
      } else if (m === 'POST' && what === 'restore' && removing.has(i)) {
        clearTimeout(removing.get(i)); removing.delete(i); boards.touch(boards.get(i))
      } else if (removing.has(i)) return json(r, { error: 'This canvas was removed.' }, 409)
      else if (m === 'PATCH' && !what) await boards.patch(i, b)
      else if (m === 'DELETE' && !what) await boards.remove(i)
      else if (m === 'POST' && what === 'prompt') { const more = { goal: !!b.goal, skills: b.skills, agent: b.agent, by, team: b.team === true, who: b.who, look: b.look, about: b.about }; if (b.later === true) await boards.later(i, b.text, b.attached, more); else await boards.prompt(i, b.text, '', b.attached, more) }
      else if (m === 'POST' && what === 'queue' && sub) await boards.next(boards.get(i), sub)
      else if (m === 'PATCH' && what === 'queue' && sub) boards.ponder(i, sub, b.think)
      else if (m === 'DELETE' && what === 'queue' && sub) boards.unqueue(i, sub)
      else if (m === 'POST' && what === 'team') { const x = boards.get(i); if (sub) await team.act(x, sub, b.what); else { const model = b.model?.id && b.model?.providerID ? { id: String(b.model.id), providerID: String(b.model.providerID) } : undefined; await team.add(x, [{ name: shortName(String(b.text || '')), task: b.text, model, agent: crew.choose(b.who, String(b.text || ''))?.agent }], { attached: b.attached, by }) } }
      else if (m === 'POST' && what === 'notes') await boards.note(i, b, by)
      else if (m === 'POST' && what === 'stop') await boards.stop(i)
      else if (m === 'POST' && what === 'capture') await boards.capture(boards.get(i))
      else if (m === 'POST' && what === 'studio' && sub === undefined) {
        if (net || who || (q.headers.origin && !names.some(n => q.headers.origin === 'http://' + n))) return json(r, { error: 'You can do this on the computer Easelbot runs on.' }, 403)
        return json(r, await studio.act(i, b))
      }
      else if (m === 'POST' && what === 'live') { if (net) return json(r, { error: 'You can use it on the computer Easelbot runs on.' }, 403); return json(r, await boards.address(i, b.again === true, b.peek === true)) }
      else if (m === 'POST' && what === 'undo') await boards.undo(i, typeof b.to === 'string' ? b.to : undefined)
      else if (m === 'POST' && what === 'redo') await boards.redo(i)
      else if (m === 'POST' && what === 'git' && Object.hasOwn(gitCalls, sub)) {
        if (net && !gitCalls[sub]) return json(r, { error: 'You can do this on the computer Easelbot runs on.' }, 403)
        const c = boards.get(i); if (sub === 'suggest') return json(r, { text: await boards.describeWork(i) }); return json(r, await git[sub](c.dir, b))
      }
      else if (m === 'POST' && what === 'mate' && sub) { if (net) return json(r, { error: 'You can do this on the computer Easelbot runs on.' }, 403); await mates.settle(boards.get(i), sub, b.yes === true) }
      else if (m === 'POST' && what === 'history') await boards.history(i)
      else if (m === 'POST' && what === 'compact') await boards.compact(i)
      else if (m === 'POST' && what === 'another') return json(r, { id: (await boards.another(i)).id })
      else if (m === 'POST' && what === 'keep') await boards.keep(i)
      else if (m === 'DELETE' && what === 'goal') await boards.endGoal(i)
      else if (m === 'POST' && what === 'folder') openFolder(boards.get(i).dir)
      else if (m === 'POST' && what === 'items') return json(r, boards.addItem(i, b, b.talk ? { id: me.id, name: me.name, color: me.color } : by))
      else if (m === 'PATCH' && what === 'items' && sub) boards.patchItem(i, sub, b, { id: me.id, name: me.name, color: me.color })
      else if (m === 'DELETE' && what === 'items' && sub) boards.dropItem(i, sub)
      else if (m === 'POST' && what === 'tidy') boards.tidy(i)
      else if (m === 'POST' && what === 'dev') await boards.startDev(i)
      else if (m === 'POST' && what === 'offers' && sub) return json(r, await hands.settle(i, sub, b.yes === true, !!net))
      else if (m === 'POST' && what === 'asks' && sub) await boards.answer(i, sub, b)
      else if (m === 'PATCH' && what === 'frames' && sub) boards.moveFrame(i, sub, b)
      else return json(r, { error: 'Not found' }, 404)
      return json(r, {})
    }
    json(r, { error: 'Not found' }, 404)
  } catch (e) { if (!e.status) console.error(e); if (!r.headersSent) json(r, { error: e.message || 'Something went wrong.' }, e.status >= 400 && e.status < 600 ? e.status : 500); else r.end() }
}
const gitCalls = { changes: 1, diff: 1, github: 1, commit: 0, push: 0, pull: 0, branch: 0, openPR: 0, mergePR: 0, suggest: 1 }
/** Everything people see of each other while they work: pointers, where they look, what they are typing or circling, and letters in a shared note. Nothing here is kept, except the note itself. */
function together(c, m) {
  const now = Date.now(); if (now - (c.since || 0) > 1000) { c.since = now; c.said = 0 } if (!c.board || ++c.said > 90) return
  const p = c.person ? people.card(c.person) : self(), nums = (l, n) => Array.isArray(l) && l.slice(0, n).every(Number.isFinite) && l.length >= n, spot = (l, n) => [...l.slice(0, n).map(v => Math.round(v * 1000) / 1000), ...(typeof l[n] === 'string' && l[n].length < 90 && nums(l.slice(n + 1), 2) ? [l[n], Math.round(l[n + 1]), Math.round(l[n + 2])] : [])]
  const tell = (x, all) => { const m = { type: 'mate', id: p.id, name: p.name, color: p.color, ...x }, s = clients.size > 1 && pack(m); if (s) for (const o of clients) if (o !== c && o.board === c.board && (all || (o.person?.id || 'owner') !== p.id) && o.behind < 1e5) give(o, m, s) }
  if (nums(m.at, 2)) return tell({ at: spot(m.at, 2) }); if (nums(m.view, 3)) return tell({ view: spot(m.view, 3) }); if (p.role === 'watch') return
  if (m.note) {
    if (p.role === 'comment') return; const { id, ver, op } = m.note, board = c.board, x = boards.typeNote(board, id, ver, op); if (!x) return
    if (x.reset) return c.send({ type: 'note', id, reset: x.reset }); for (const o of clients) if (o.board === board) o.send({ type: 'note', id, ver: x.ver, op: x.op, mine: o === c, by: { id: p.id, name: p.name, color: p.color } }); return
  }
  if (p.role === 'comment') return; if (typeof m.draft === 'string') return tell({ draft: m.draft.slice(-300) })
  if ('ink' in m) tell({ ink: m.ink && /^[\w:-]{1,80}$/.test(m.ink.f) && Array.isArray(m.ink.p) && m.ink.p.length <= 200 && m.ink.p.every(q => Array.isArray(q) && nums(q, 2)) ? { f: m.ink.f, p: m.ink.p.map(q => [Math.round(q[0]), Math.round(q[1])]) } : null })
}
/** The live connection: first message is the key, later ones say which canvas is open. */
const live = net => (q, sock) => {
  const names = net ? [`${net.host}:${port}`] : [`127.0.0.1:${port}`, `localhost:${port}`]
  if (q.url !== '/live' || !names.includes(q.headers.host) || !names.some(n => q.headers.origin === 'http://' + n)) return sock.destroy()
  accept(q, sock, enters(net))
}
/** Who may stay on the live connection, and what they hear and say there. The same for this computer, the home network and the relay. */
const enters = net => (first, c) => {
    const person = net && typeof first?.key === 'string' ? people.who(first.key) : null; if (typeof first?.key !== 'string' || (!person && !allowed('Bearer ' + first.key, net ? net.key : key) && !(net?.far && people.device(first.key)))) return false; if (net?.far && !person) c.device = first.key
    let off = () => {}; c.net = !!net; c.far = !!net?.far; c.person = person; if (c.far) { c.pace = new Pace(text => c.raw({ text })); c.send = m => c.pace.say(m) } clients.add(c); here(); c.gone = () => { c.pace?.stop(); off(); term.close(); clients.delete(c); here() }; const term = new Terminal(oc, e => { if (c.behind < 4e6) c.send({ type: 'term', e }) })
    c.hear = m => { if (m && typeof m === 'object' && ['at', 'view', 'draft', 'ink', 'note'].some(k => k in m)) return together(c, m); if (m?.hand) { if (!net) boards.hand(m.hand); return } if (m?.term) return net ? c.send({ type: 'term', e: { fail: 'Programs can only be started on the computer Easelbot runs on.' } }) : typed(term, m.term, c); off(); off = () => {}; c.speed = m?.speed === true; c.moving = false; c.board = typeof m?.watch === 'string' && sees(person, m.watch) ? m.watch : null; here(); if (c.board) try { off = boards.watch(m.watch, e => { if (e.type === 'peer' && !sees(person, e.from)) return; if ((e.type !== 'cast' && e.do !== 'see') || c.behind < 1.5e6) c.send({ type: 'web', id: m.watch, e }) }) } catch {} } // skips pictures for a slow viewer, never moves
    c.send({ type: 'ready', at: stamp }); return true
}
/** What someone types into a program they started. */
function typed(term, m, c) {
  if (m.key !== undefined) term.key(m.key); else if (Array.isArray(m.size)) term.size(...m.size); else if (m.close) term.close()
  else if (m.open) (async () => { const dir = m.board ? boards.get(m.board).dir : null; if (!dir) throw new Error('Open a canvas first.'); await term.open(dir, { path: m.path, cols: m.cols, rows: m.rows, command: m.button && setup.buttonCommand(dir, m.button) }) })().catch(e => c.send({ type: 'term', e: { fail: /ENOENT|not found/i.test(e.message) ? 'The program that runs this kind of file is not installed on this computer.' : e.message } }))
}
const far = new Far({ home, site: about.site, handle, live: enters, changed: () => {} }); if (far.d.on) far.start().catch(e => console.error('relay:', e.message))
/** The interface itself, for a canvas of someone else opened here. */
const page = (path, r, at) => { if (!assets[path]) return false; r.writeHead(200, { 'content-type': mime[extname(assets[path])], 'cache-control': path === '/font.woff2' ? 'max-age=604800' : 'no-cache', 'content-security-policy': `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; frame-src 'self'; connect-src 'self' ws://localhost:${at} ws://127.0.0.1:${at}` }); pour(join(root, assets[path]), r); return true }
joined = new Joined({ home, boards, models, page })
/** On the home network the same sealed line is used by another Easelbot. */
const near = new Set(), line = (q, sock) => { if (q.headers.origin || !shared || q.headers.host !== `${shared.net.host}:${port}`) return sock.destroy(); let l; accept(q, sock, (first, c) => { if (!(first instanceof Uint8Array)) return false; l = far.serve(b => c.bytes(b), () => { near.delete(l); c.close() }, () => c.behind); near.add(l); c.hear = b => b instanceof Uint8Array ? l.hear(b) : b?.ping ? c.send({ pong: 1 }) : c.close(); c.gone = () => l.stop(); l.hear(first); return true }, { bytes: 70000 }) }
const server = createServer(handle()); server.on('upgrade', live())
let shared = null
async function shareOn(quietly) {
  if (!shared) {
    const host = await homeAddress().catch(() => ''); if (!isHome(host)) throw Object.assign(new Error('This computer is not on a home network.'), { status: 409 })
    const net = makeSession(host), s = createServer(handle(net)); const on = live(net); s.on('upgrade', (q, sock) => q.url === '/line' ? line(q, sock) : on(q, sock)); const me = await far.me(); await far.ready(); net.print = me.print; await new Promise((ok, no) => s.once('error', no).listen(port, host, ok)); s.on('error', e => console.error(e.message)); shared = { net, s }
  }
  if (quietly) return { host: shared.net.host, print: shared.net.print }
  return { link: `http://${shared.net.host}:${port}/#t=${shared.net.tickets.issue()}` }
}
function shareOff() { if (shared) { shared.s.close(); shared.s.closeAllConnections(); for (const c of clients) if (c.net && !c.far) c.close(); for (const l of near) l.stop() } shared = null; return {} }
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `\n  Port ${port} is busy. Try: PORT=4848 npm run serve\n` : e.message); quit(1) })
server.listen(port, '127.0.0.1', () => {
  port = studio.port = server.address().port
  boards.toolsURL = `http://127.0.0.1:${port}/tools/`
  console.log(process.env.EASELBOT_APP ? 'Easelbot is ready' : `\n  Easelbot is ready\n  http://localhost:${port}/#${key}\n`)
})
// Opened from the app menu, it closes itself once nobody has looked for 20 minutes and no agent is working.
if (process.env.EASELBOT_APP) { let quiet = 0; setInterval(() => { quiet = clients.size || boards.live.size || setup.waiting ? 0 : quiet + 1; if (quiet >= 20) quit() }, 60000).unref() }
let quitting = false
async function quit(code = 0) { if (quitting) return; quitting = true; studio.close(); try { boards.flush() } catch (e) { console.error(e.message) } far.close(); oc.stop(); programs.stop(); await Promise.all([...(boards.windows?.values() || []), ...(boards.exts?.values() || [])].map(w => w.close())).catch(() => {}); stopAllDev(); await closeBrowser(); process.exit(code) }
ready = true; for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => quit())
if (process.connected) process.on('disconnect', () => quit()) // the app's window is gone
if (counts()) new Count({ home, site: about.site, version: about.version, allowed: () => setup.d.count !== 'off' }).start()
if (program.desktop) { process.on('message', m => { if (m?.update) { program.update = m.update; tellApp() } if (m && 'picked' in m) { picking?.(m); picking = null } }); process.send({ auto: setup.d.updates !== 'off' }) }
if (!findBrowser()) ownBrowser()
