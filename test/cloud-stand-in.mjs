// Runs relay/cloudflare/worker.mjs on this computer with small stand-ins for what Cloudflare provides. For tests only.
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { registerHooks } from 'node:module'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join } from 'node:path'
import { accept } from '../server/socket.mjs'
registerHooks({ resolve(s, c, next) { return s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env } }', shortCircuit: true } : next(s, c) } })
const Real = globalThis.Response; globalThis.Response = class extends Real { constructor(b, o = {}) { super(b, o.status === 101 ? { ...o, status: 200 } : o); this.up = o.status === 101 ? o.webSocket : null } }
class Side { readyState = 1; note = null; tags = []; send(m) { if (this.readyState !== 1) throw new Error('closed'); this.other.got(m) } accept() {} shut(code) { this.early = code || 1000 } close(code) { if (this.readyState !== 1) return; this.readyState = 3; this.code = code; this.other.shut(code) } serializeAttachment(v) { this.note = structuredClone(v) } deserializeAttachment() { return structuredClone(this.note) } }
globalThis.WebSocketPair = function () { const a = new Side(), b = new Side(); a.other = b; b.other = a; return { 0: a, 1: b } }; globalThis.WebSocketRequestResponsePair = class { constructor(a, b) { this.a = a; this.b = b } }
/** Things that only live in memory are thrown away between messages, as when Cloudflare puts an object to sleep. */
function space(Kind, env) {
  const all = new Map(); return { all, getByName(n) {
    if (!all.has(n)) { const kept = new Map(), socks = new Set(); let auto; const ctx = { storage: { kv: { get: k => structuredClone(kept.get(k)), put: (k, v) => void kept.set(k, structuredClone(v)), delete: k => kept.delete(k), list: ({ prefix = '' } = {}) => [...kept].filter(([k]) => k.startsWith(prefix)) }, get: async k => structuredClone(kept.get(k)), put: async (k, v) => void kept.set(k, structuredClone(v)), delete: async k => kept.delete(k), deleteAll: async () => kept.clear(), setAlarm: async t => void (ctx.alarm = t) }, kept, setWebSocketAutoResponse(p) { auto = p }, getWebSockets: t => [...socks].filter(s => !t || s.tags.includes(t)), acceptWebSocket(s, tags) { s.tags = tags; socks.add(s); s.got = m => { if (auto && m === auto.a) return s.send(auto.b); const x = typeof m === 'string' ? m : new Uint8Array(m).slice().buffer; new Kind(ctx, env).webSocketMessage(s, x) }; s.shut = () => { if (s.readyState !== 1) return; s.readyState = 3; new Kind(ctx, env).webSocketClose(s, 1000, '', true); socks.delete(s) }; const c = s.close.bind(s); s.close = code => { c(code); socks.delete(s) } } }; all.set(n, ctx) }
    return new Proxy({}, { get: (_, m) => (...a) => new Kind(all.get(n), env)[m](...a) })
  } }
}
/** As Cloudflare does it: a file goes out by itself with the rules in _headers, unless wrangler.jsonc sends its address to the program first. */
const first = JSON.parse(readFileSync(new URL('../relay/cloudflare/wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')).assets.run_worker_first, own = p => first.some(x => x.endsWith('*') ? p.startsWith(x.slice(0, -1)) : p === x)
const rules = (site, p) => { const o = {}; let on = false; for (const l of readFileSync(join(site, '_headers'), 'utf8').split('\n')) if (/^\S/.test(l)) on = l === '/*' || l === p; else if (on && l.trim()) { const i = l.indexOf(':'); o[l.slice(0, i).trim()] = l.slice(i + 1).trim() } return o }
export async function cloud(site, port = 0) {
  const { default: worker, Room, Account } = await import('../relay/cloudflare/worker.mjs'), mime = { '.xml': 'application/xml', '.txt': 'text/plain', '.webp': 'image/webp', '.png': 'image/png', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.html': 'text/html', '.woff2': 'font/woff2' }, free = { limit: async () => ({ success: true }) }
  const env = { HALLS: '1', LINES: free, ASKS: free, NEW: free, ASSETS: { fetch: async q => {
    const f = join(site, new URL(q.url).pathname)
    if (!existsSync(f) || !extname(f)) return new Real(null, { status: 404 })
    const data = readFileSync(f), etag = '"' + createHash('sha256').update(data).digest('hex') + '"'
    const headers = { 'content-type': mime[extname(f)] || 'application/octet-stream', etag }
    return q.headers.get('if-none-match') === etag ? new Real(null, { status: 304, headers }) : new Real(data, { headers })
  } } }; env.ROOMS = space(Room, env); env.ACCOUNTS = space(Account, env)
  const ask = (q, body) => worker.fetch(new Request(`http://${q.headers.host}${q.url}`, { method: q.method, headers: q.headers, ...(body?.length && { body }) }), env)
  const s = createServer(async (q, r) => { try { const l = [], path = new URL(q.url, 'http://x').pathname, file = join(site, path); for await (const c of q) l.push(c); if (q.method === 'GET' && !own(path) && path !== '/_headers' && extname(file) && existsSync(file)) return r.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream', ...rules(site, path) }).end(readFileSync(file)); const a = await ask(q, Buffer.concat(l)); r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(Buffer.from(await a.arrayBuffer())) } catch (e) { console.error(e); r.writeHead(500).end() } })
  s.on('upgrade', async (q, sock) => { const h = new Headers(q.headers), a = await worker.fetch(new Request(`http://${q.headers.host}${q.url}`, { headers: h }), env); if (!a.up) return sock.destroy(); const w = a.up; const early = []; w.got = m => early.push(m)
    accept(q, sock, (first, c) => { const out = m => typeof m === 'string' ? c.send(JSON.parse(m)) : c.bytes(m); w.got = out; w.shut = code => { w.readyState = 3; c.close(code) }; if (w.early) { c.close(w.early); return true } c.hear = m => w.readyState === 1 && w.send(m instanceof Uint8Array ? m : JSON.stringify(m)); c.gone = () => w.close(); early.forEach(out); c.hear(first); return true }, { bytes: 70004 }) })
  await new Promise(ok => s.listen(port, '127.0.0.1', ok)); return { port: s.address().port, env, close: () => { s.closeAllConnections(); s.close() } }
}
if (process.argv[1]?.endsWith('cloud-stand-in.mjs')) console.log('ready', (await cloud(process.argv[2], Number(process.argv[3]))).port)
