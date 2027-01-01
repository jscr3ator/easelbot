// Finds something to look at for a project: a running dev server, or its plain HTML files.
import { createHash } from 'node:crypto'
import { createServer, request } from 'node:http'
import { launch, stopTree as stopChild } from './start.mjs'
import { connect } from 'node:net'
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, createReadStream } from 'node:fs'
import { join, extname, sep, dirname, basename, isAbsolute } from 'node:path'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.txt': 'text/plain', '.md': 'text/plain' }

/** Real path of a public file inside root, or null. Dotfiles and links that leave the folder are never served. */
export function safeFile(root, urlPath) {
  let p; try { p = decodeURIComponent(urlPath) } catch { return null }
  if (p.includes('\0') || p.split(/[\\/]/).some(s => s.startsWith('.') || s === 'node_modules')) return null
  try {
    const base = realpathSync(root); let f = realpathSync(join(base, p))
    if (statSync(f).isDirectory()) f = realpathSync(join(f, 'index.html'))
    return f.startsWith(base + sep) && statSync(f).isFile() ? f : null
  } catch { return null }
}

/** What an address inside a folder of pages leads to: { file }, { to } when it moved, or nothing. Links are often written without .html, and a finished app draws every address from its front page. */
export function pageAt(root, path, app = true) {
  const f = safeFile(root, path), folder = f && basename(f) === 'index.html' && !/(\/|index\.html)$/i.test(path)
  if (f) return folder ? { to: path.replace(/^\/+/, '/') + '/' } : { file: f } // without the slash its own pictures and styles would be looked for one folder too high
  if (extname(path)) return {}
  const named = safeFile(root, path.replace(/\/+$/, '') + '.html'); if (named && !path.endsWith('/')) return { file: named }
  return app && /^(dist|build|out)$/.test(basename(root)) && !path.split('/').some(s => s.startsWith('.')) ? { file: safeFile(root, '/index.html') } : {}
}
/** Shown instead of a bare “Not found” when a link leads to a page nobody made yet. */
const missing = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Not made yet</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;font:17px/1.5 system-ui,sans-serif;color:#3b3d42;background:#f6f6f4;padding:24px}h1{font-size:24px;margin:0 0 6px;color:#17181a}a{color:inherit}</style><h1>This page is not made yet</h1><p>Ask for it and it shows up here. <a href="/">Back to the front page</a></p></html>'

const localHost = h => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(h || '')
const servers = new Map() // folder -> url. Every project gets its own port, so projects can't read each other or the canvas.

export function serveFolder(root, behind) { const k = behind ? root + '\0' + behind : root; if (!servers.has(k)) servers.set(k, open(root, behind).catch(e => { servers.delete(k); throw e })); return servers.get(k) }
/** An add-on being tried asks here for the websites it reads from, so its preview works like the real thing. */
const asks = new Map(); export const answerFor = (root, fn) => asks.set(root, fn)
async function asked(q, r, fn) {
  if (q.headers['sec-fetch-site'] !== 'same-origin' || q.headers['content-type'] !== 'application/json') return r.writeHead(403).end()
  let t = ''; for await (const d of q) if ((t += d).length > 1e4) return r.writeHead(413).end()
  try { const out = await fn(JSON.parse(t)); r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(out)) } catch (e) { r.writeHead(e.status || 400, { 'content-type': 'application/json' }).end(JSON.stringify({ error: e.message })) }
}
/** `behind` is the project's own server: it gets whatever is not a file here. */
async function open(root, behind) {
  const s = createServer((q, r) => {
    let path; try { path = new URL(q.url, 'http://x').pathname } catch { return r.writeHead(400).end() }
    if (!localHost(q.headers.host)) return r.writeHead(404, { 'content-type': 'text/plain' }).end('Not found')
    if (path === '/_easel/get' && q.method === 'POST' && asks.has(root)) return asked(q, r, asks.get(root))
    const read = ['GET', 'HEAD'].includes(q.method), { file: f, to } = read ? pageAt(root, path, !behind && /text\/html/.test(q.headers.accept || '')) : {}
    if (to) return r.writeHead(302, { location: to + (q.url.match(/\?.*/)?.[0] || ''), 'cache-control': 'no-store' }).end()
    if (!f && behind && !path.split('/').some(s => s.startsWith('.'))) return pass(q, r, behind)
    if (!f && q.url === '/favicon.ico') return r.writeHead(204).end()
    if (!f) return read && /text\/html/.test(q.headers.accept || '') ? r.writeHead(404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(missing) : r.writeHead(404).end() // no words: a page that asked for data would show them as if they were the data
    const t = types[extname(f).toLowerCase()] || 'application/octet-stream'
    r.writeHead(200, { 'content-type': /text|json|javascript|svg/.test(t) ? t + '; charset=utf-8' : t, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
    q.method === 'HEAD' ? r.end() : createReadStream(f).on('error', () => r.destroy()).pipe(r)
  })
  if (behind) s.on('upgrade', (q, a, head) => {
    const own = 'http://' + q.headers.host; if (!localHost(q.headers.host) || (q.headers.origin && q.headers.origin !== own)) return a.destroy()
    const to = new URL(behind), b = connect(Number(to.port), to.hostname, () => { const h = { ...q.headers, host: to.host, ...(q.headers.origin && { origin: to.origin }) }; b.write(`${q.method} ${q.url} HTTP/1.1\r\n${Object.entries(h).map(([k, v]) => `${k}: ${v}\r\n`).join('')}\r\n`); b.write(head); a.pipe(b).pipe(a) })
    a.on('error', () => b.destroy()).on('close', () => b.destroy()); b.on('error', () => a.destroy()).on('close', () => a.destroy())
  })
  // The same folder gets the same address every time, so what a page saved is still there tomorrow.
  const at = port => new Promise((ok, no) => { s.once('error', no).listen(port, '127.0.0.1', () => { s.off('error', no); ok() }) }), home = 20000 + createHash('sha256').update(root).digest().readUInt32BE() % 12000
  await at(process.env.PORT === '0' || behind ? 0 : home).catch(() => at(0))
  s.unref(); return `http://127.0.0.1:${s.address().port}/`
}

/** Hands a request to the project's own server. Another website can't use this to reach it: only requests from this page's own address go through. */
function pass(q, r, behind) {
  const to = new URL(behind), own = 'http://' + q.headers.host, from = q.headers.origin; if (from && from !== own) return r.writeHead(403).end()
  const up = request(to, { method: q.method, path: q.url, headers: { ...q.headers, host: to.host, ...(from && { origin: to.origin }) }, agent: false }, a => { r.writeHead(a.statusCode, a.headers); a.on('error', () => r.destroy()).pipe(r) })
  up.on('error', () => r.headersSent ? r.destroy() : r.writeHead(502, { 'content-type': 'text/plain' }).end('The server of this project does not answer.')); r.on('close', () => up.destroy()); q.pipe(up)
}
const answersWith = url => fetch(url, { headers: { accept: 'text/html' }, redirect: 'manual', signal: AbortSignal.timeout(20000) }).then(async r => { await r.body?.cancel(); return { ok: r.status < 400, gone: r.status === 404 || r.status === 405, page: /html/.test(r.headers.get('content-type') || '') } }, () => null)
/** Where the page of a running project really is. Some servers only answer questions and have nothing at their front address: then its page file is shown, with that server behind it. Null when there is no page anywhere. */
export const noFront = 'This project runs, but it has no page to show yet. Ask for one and it shows up here.'
export async function frontOf(dir, url) {
  const u = new URL(url); if (u.pathname !== '/' || u.protocol !== 'http:') return url
  const a = await answersWith(url); if (!a || !a.gone && (a.page || !a.ok)) return url // slow or broken is not the same as missing: the page itself says more
  for (const d of pages) if (existsSync(join(dir, d, 'index.html'))) { const f = '/' + (d && d + '/') + 'index.html'; for (const p of ['/index.html', f]) { const x = await answersWith(new URL(p, url)); if (x?.ok && x.page) return new URL(p, url).href } return serveFolder(join(dir, d), u.origin) }
  return a.ok ? url : null
}

export function devScript(dir) {
  try { const p = JSON.parse(readFileSync(join(dir, 'package.json'))); return p.scripts?.dev ? 'dev' : p.scripts?.start ? 'start' : null } catch { return null }
}

/** A finished page that needs no program running, even when the project also has a start command. */
export function stillPage(dir) { try { return !/<script[^>]+src=["']\/?(?:src\/|[^"']*\.(?:tsx?|jsx|vue|svelte)\b)/i.test(readFileSync(join(dir, 'index.html'), 'utf8')) && !existsSync(join(dir, 'next.config.js')) } catch { return false } }

const read = f => { try { return statSync(f).size < 4e5 ? readFileSync(f, 'utf8') : '' } catch { return '' } }, pages = ['', 'public', 'static', 'client', 'dist', 'build', 'out']
/** The program that is this project's own server, and how to start it. */
export function serverFile(dir) {
  for (const f of ['server.js', 'server.mjs', 'server.cjs', 'server/index.js', 'server/index.mjs', 'server/server.js', 'app.js', 'index.js', 'index.mjs', 'main.js', 'server.py', 'app.py', 'main.py', 'main.go']) if (/createServer\s*\(|\.listen\s*\(|(HTTP|TCP)Server\s*\(|\bFlask\s*\(|web\.run_app|uvicorn\.run|ListenAndServe/.test(read(join(dir, f)))) return { file: f, run: f.endsWith('.py') ? ['python3', ['-u', f]] : f.endsWith('.go') ? ['go', ['run', '.']] : ['node', [f]] }
  return null
}
/** A page that only really works while the project's own server runs, because it asks that server for things. */
export function needsServer(dir) {
  if (!serverFile(dir)) return false
  return pages.some(d => existsSync(join(dir, d, 'index.html')) && readdirSync(join(dir, d)).filter(f => /\.(html?|m?js)$/.test(f) && !/^(server|test)|\.test\./.test(f)).slice(0, 20).some(f => /\bfetch\s*\(|new\s+(EventSource|WebSocket)\b|XMLHttpRequest|<form[^>]+action=/i.test(read(join(dir, d, f)))))
}
const dev = new Map()
export async function restartDev(dir) { const d = dev.get(dir); if (d) { dev.delete(dir); await new Promise(ok => { d.child.once('exit', ok); stopChild(d.child); setTimeout(ok, 2500) }) } return startDev(dir, d && await d.url.then(u => Number(new URL(u).port), () => 0)) }
const answers = port => new Promise(ok => { const s = connect(port, '127.0.0.1', () => { s.destroy(); ok(true) }); s.on('error', () => ok(false)) })
/** The page to show for a local address: code, data and other files are never the page, so those lead to the front of the site. */
export const pageOf = url => { if (!url) return null; const u = new URL(url), end = u.pathname.split('/').pop(); return (/\.[a-z0-9]{1,8}$/i.test(end) && !/\.(x?html?|php)$/i.test(end)) || /^\/(api|node_modules|vendor|assets|static|src|@\w+)\//.test(u.pathname) ? u.origin + '/' : url }
export const findLocalUrl = text => String(text).replace(/\x1b\[[0-9;]*m/g, '').match(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):\d{2,5}(?:\/[\w\-./]*)?/)?.[0].replace('0.0.0.0', 'localhost') || null

/** Starts the project's own dev command. Only ever called because the person clicked the button. */
export function startDev(dir, again) {
  if (dev.has(dir)) return dev.get(dir).url
  const own = serverFile(dir), script = devScript(dir); if (!script && !own) throw new Error('This project has no dev command.')
  if (own && (!script || stillPage(dir) || !existsSync(join(dir, 'index.html')))) return serve(dir, own.run, again)
  const pm = existsSync(join(dir, 'bun.lock')) || existsSync(join(dir, 'bun.lockb')) ? 'bun' : existsSync(join(dir, 'pnpm-lock.yaml')) ? 'pnpm' : existsSync(join(dir, 'yarn.lock')) ? 'yarn' : 'npm'
  const child = launch(pm, ['run', script], { cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none', FORCE_COLOR: '0' } })
  const url = new Promise((ok, no) => {
    let out = ''; const fail = m => { dev.delete(dir); stopChild(child); no(new Error(m)) }
    const t = setTimeout(() => fail('The dev server did not show an address within 45 seconds.\n' + out.slice(-300)), 45000)
    for (const s of [child.stdout, child.stderr]) s.on('data', d => { out = (out + d).slice(-4000); const u = findLocalUrl(out); if (u) { clearTimeout(t); ok(u) } })
    child.on('error', e => { clearTimeout(t); fail(e.message) })
    child.on('exit', () => { clearTimeout(t); fail('The dev server stopped.\n' + out.slice(-300)) })
  })
  dev.set(dir, { child, url }); return url
}
/** Runs the project's own server on a free port. Only when the person pressed Use it, or the agent may run programs here anyway. */
function serve(dir, [bin, args], again) { // `again` is the address it had, so a page that is open keeps working
  const url = (async () => {
    const free = at => new Promise((ok, no) => { const s = createServer().once('error', no).listen(at, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)) }) }), port = await free(again || 0).catch(() => free(0)), child = launch(bin, args, { cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', FORCE_COLOR: '0' } }); let out = '', gone = false
    mine.child = child; for (const s of [child.stdout, child.stderr]) s.on('data', d => { out = (out + d).slice(-4000) }); child.on('error', e => { out += e.message; gone = true }); child.on('exit', () => { gone = true; if (dev.get(dir) === mine) dev.delete(dir) })
    for (let i = 0; i < 150 && !gone; i++) { if (await answers(port)) return `http://127.0.0.1:${port}/`; const said = findLocalUrl(out); if (said && i > 6 && await answers(Number(new URL(said).port))) return said; await new Promise(r => setTimeout(r, 100)) }
    stopChild(child); throw new Error('The server did not start. ' + out.split('\n').filter(l => /error|not found|in use/i.test(l)).slice(0, 1).join('').slice(0, 200))
  })(), mine = { child: { pid: 0, once() {} }, url }; dev.set(dir, mine); url.catch(() => { if (dev.get(dir) === mine) dev.delete(dir) }); return url
}
export const stopAllDev = () => { for (const { child } of dev.values()) stopChild(child) }

/** { url } when there is something to show, { needsDev } when a dev server has to be started first. */
export async function resolvePreview(board) {
  if (board.previewURL) return { url: board.previewURL }
  if (devScript(board.dir) && !stillPage(board.dir)) return { needsDev: true }
  for (const d of ['', 'dist', 'build', 'public', 'out']) if (existsSync(join(board.dir, d, 'index.html'))) return { url: await serveFolder(join(board.dir, d)) }
  const made = madeAlone(board); if (made) { const front = /^index\.html?$/i.test(basename(made)); return { url: front ? await serveFolder(join(board.dir, dirname(made))) : new URL(made.split('/').map(encodeURIComponent).join('/'), await serveFolder(board.dir)).href } }
  return {}
}
/** The page it made last, for a project without a front page. Parts of another program (templates, extensions) are not pages by themselves. */
export function madeAlone(b) {
  if (serverFile(b.dir) || devScript(b.dir)) return null; const extension = f => { for (let d = dirname(f); ; d = dirname(d)) { if (/"manifest_version"/.test(read(join(b.dir, d, 'manifest.json')))) return true; if (d === '.' || d === dirname(d)) return false } }
  return (b.turns || []).filter(t => !t.undone).flatMap(t => t.files || []).findLast(f => /\.html?$/i.test(f) && !isAbsolute(f) && !/(^|\/)(\.|node_modules\/|templates?\/|views\/|partials\/|includes\/|tests?\/)/i.test(f) && safeFile(b.dir, f.split('/').map(encodeURIComponent).join('/')) && !extension(f)) || null
}
