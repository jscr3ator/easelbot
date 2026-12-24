// Finds something to look at for a project: a running dev server, or its plain HTML files.
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { launch, stopTree as stopChild } from './start.mjs'
import { connect } from 'node:net'
import { existsSync, readFileSync, readdirSync, realpathSync, statSync, createReadStream } from 'node:fs'
import { join, extname, sep } from 'node:path'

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

const localHost = h => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(h || '')
const servers = new Map() // folder -> url. Every project gets its own port, so projects can't read each other or the canvas.

export function serveFolder(root) { if (!servers.has(root)) servers.set(root, open(root).catch(e => { servers.delete(root); throw e })); return servers.get(root) }
async function open(root) {
  const s = createServer((q, r) => {
    let path; try { path = new URL(q.url, 'http://x').pathname } catch { return r.writeHead(400).end() }
    const f = localHost(q.headers.host) && ['GET', 'HEAD'].includes(q.method) && safeFile(root, path)
    if (f === null && q.url === '/favicon.ico') return r.writeHead(204).end()
    if (!f) return r.writeHead(404, { 'content-type': 'text/plain' }).end('Not found')
    const t = types[extname(f).toLowerCase()] || 'application/octet-stream'
    r.writeHead(200, { 'content-type': /text|json|javascript|svg/.test(t) ? t + '; charset=utf-8' : t, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
    q.method === 'HEAD' ? r.end() : createReadStream(f).on('error', () => r.destroy()).pipe(r)
  })
  // The same folder gets the same address every time, so what a page saved is still there tomorrow.
  const at = port => new Promise((ok, no) => { s.once('error', no).listen(port, '127.0.0.1', () => { s.off('error', no); ok() }) }), home = 20000 + createHash('sha256').update(root).digest().readUInt32BE() % 12000
  await at(process.env.PORT === '0' ? 0 : home).catch(() => at(0))
  s.unref(); return `http://127.0.0.1:${s.address().port}/`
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
export async function restartDev(dir) { const d = dev.get(dir); if (d) { dev.delete(dir); await new Promise(ok => { d.child.once('exit', ok); stopChild(d.child); setTimeout(ok, 2500) }) } return startDev(dir) }
const answers = port => new Promise(ok => { const s = connect(port, '127.0.0.1', () => { s.destroy(); ok(true) }); s.on('error', () => ok(false)) })
/** The page to show for a local address: code, data and other files are never the page, so those lead to the front of the site. */
export const pageOf = url => { if (!url) return null; const u = new URL(url), end = u.pathname.split('/').pop(); return (/\.[a-z0-9]{1,8}$/i.test(end) && !/\.(x?html?|php)$/i.test(end)) || /^\/(api|node_modules|vendor|assets|static|src|@\w+)\//.test(u.pathname) ? u.origin + '/' : url }
export const findLocalUrl = text => String(text).replace(/\x1b\[[0-9;]*m/g, '').match(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):\d{2,5}(?:\/[\w\-./]*)?/)?.[0].replace('0.0.0.0', 'localhost') || null

/** Starts the project's own dev command. Only ever called because the person clicked the button. */
export function startDev(dir) {
  if (dev.has(dir)) return dev.get(dir).url
  const own = serverFile(dir), script = devScript(dir); if (!script && !own) throw new Error('This project has no dev command.')
  if (own && (!script || stillPage(dir) || !existsSync(join(dir, 'index.html')))) return serve(dir, own.run)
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
function serve(dir, [bin, args]) {
  const url = (async () => {
    const port = await new Promise((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)) }) }), child = launch(bin, args, { cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', FORCE_COLOR: '0' } }); let out = '', gone = false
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
  return {}
}
