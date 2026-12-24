#!/usr/bin/env node
// The website that connects people to canvases on someone else's computer. Run it anywhere: PORT=8787 node relay/server.mjs
// Put it behind https. It serves the interface, passes sealed bytes on, and keeps locked account boxes.
import { createServer } from 'node:http'
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { accept } from '../server/socket.mjs'
import { box, boxRules, files, pageOf, pageRules, plain } from './page.mjs'
import { Hub, LIMIT } from './hub.mjs'
import { place } from './room.mjs'
import { Accounts } from './accounts.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), port = Number(process.env.PORT || 8787), home = process.env.RELAY_HOME || join(root, 'relay-data'), host = process.env.HOST || '127.0.0.1', behind = process.env.TRUST_PROXY === '1'
mkdirSync(join(home, 'accounts'), { recursive: true, mode: 0o700 })
const at = name => join(home, 'accounts', createHash('sha256').update(name).digest('hex') + '.json')
const accounts = new Accounts({ async get(n) { return existsSync(at(n)) ? JSON.parse(readFileSync(at(n), 'utf8')) : null }, async put(n, v) { writeFileSync(at(n) + '.tmp', JSON.stringify(v), { mode: 0o600 }); renameSync(at(n) + '.tmp', at(n)) } }), hub = new Hub()
const mime = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
const page = pageOf(readFileSync(join(root, 'public/index.html'), 'utf8'))
/** A few new lines and account questions a minute are plenty for one address. */
const seen = new Map(); setInterval(() => seen.clear(), 60000).unref(); const often = (ip, what, most) => { const k = what + ip, n = (seen.get(k) || 0) + 1; seen.set(k, n); return n > most }, ipOf = q => place(behind && String(q.headers['x-forwarded-for'] || '').split(',').at(-1).trim() || q.socket.remoteAddress), siteOf = o => { try { return new URL(o).host } catch { return '' } }
const json = (r, v, c = 200) => r.writeHead(c, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(v))
const server = createServer(async (q, r) => {
  for (const [k, v] of Object.entries(plain)) r.setHeader(k, v); let path; try { path = new URL(q.url, 'http://x').pathname } catch { return r.writeHead(400).end() }
  try {
    if (q.method === 'GET' && path === '/box.html') return r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': boxRules }).end(box)
    if (q.method === 'GET' && files[path]) { r.writeHead(200, { 'content-type': mime[extname(files[path])], 'cache-control': path === '/font.woff2' ? 'max-age=604800' : 'no-cache' }); return createReadStream(join(root, files[path])).on('error', () => r.destroy()).pipe(r) }
    if (q.method === 'GET' && (path === '/' || path === '/open' || path === '/add' || /^\/r\/[0-9a-f]{32}$/.test(path))) return r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'content-security-policy': pageRules(q.headers.host, behind) }).end(page)
    const deed = q.method === 'POST' && (path === '/online' ? 'online' : path.match(/^\/account\/(make|open|save)$/)?.[1])
    if (deed) {
      if (q.headers['sec-fetch-site'] && q.headers['sec-fetch-site'] !== 'same-origin') return json(r, { error: 'Not from here.' }, 403); if (often(ipOf(q), deed === 'make' ? 'make' : 'account', deed === 'make' ? 5 : 60)) return json(r, { error: 'Too many tries. Wait a minute.' }, 429)
      let s = ''; for await (const c of q) { s += c; if (s.length > 1e5) return json(r, { error: 'That is too large.' }, 413) } let v; try { v = JSON.parse(s) } catch {} if (!v || typeof v !== 'object') return json(r, { error: 'Could not read that.' }, 400); if (deed === 'online') return json(r, { on: (Array.isArray(v?.rooms) ? v.rooms : []).slice(0, 20).filter(x => hub.rooms.has(x)) }); return json(r, await accounts[deed](v, ipOf(q)))
    }
    r.writeHead(404).end()
  } catch (e) { if (!e.status) console.error(e.message); json(r, { error: e.status ? e.message : 'Something went wrong.' }, e.status || 500) }
})
server.on('upgrade', (q, sock) => {
  if (often(ipOf(q), 'line', 120)) return sock.destroy(); const guest = q.url.match(/^\/v\/([0-9a-f]{32})$/)?.[1]
  if (guest) { const o = q.headers.origin; if (o && siteOf(o) !== q.headers.host) return sock.destroy(); return accept(q, sock, (first, me) => first instanceof Uint8Array && hub.guest(me, guest, first), { bytes: LIMIT }) }
  const own = q.url.match(/^\/host\/([0-9a-f]{32})$/)?.[1]; if (own && !q.headers.origin) return accept(q, sock, (first, me) => hub.host(me, first?.secret, own), { bytes: LIMIT }); sock.destroy()
})
server.listen(port, host, () => console.log(`Relay is ready on http://${host}:${port}`))
