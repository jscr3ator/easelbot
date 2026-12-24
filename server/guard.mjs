// Everything the agent's browser loads goes through here. It can reach the public web and this project's own preview,
// and nothing else: not Easelbot, not OpenCode, not your router or other things on your network.
import { createServer, request } from 'node:http'
import { BlockList, connect, isIP } from 'node:net'
import { lookup } from 'node:dns/promises'

const closed = new BlockList()
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) closed.addSubnet(a, n, 'ipv4')
const open6 = new BlockList(); open6.addSubnet('2000::', 3, 'ipv6') // the only public IPv6 space
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) closed.addSubnet(a, n, 'ipv6')

export function isPublic(ip) {
  const v = isIP(ip); if (v === 4) return !closed.check(ip, 'ipv4')
  return v === 6 && open6.check(ip, 'ipv6') && !closed.check(ip, 'ipv6')
}
const loopback = h => h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.localhost')

/** The address to connect to, already checked, so a name can't point somewhere else a moment later. */
export async function vet(host, port, ownPorts) {
  host = host.replace(/^\[|\]$/g, '').toLowerCase()
  if (loopback(host)) { if (ownPorts().includes(port)) return host === '::1' ? '::1' : '127.0.0.1'; throw new Error('blocked') }
  const found = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  if (!found.length || !found.every(a => isPublic(a.address))) throw new Error('blocked')
  return (found.find(a => isIP(a.address) === 4) || found[0]).address
}

export async function startGuard(ownPorts) {
  const no = 'Easelbot blocked this address because it is on your computer or private network.'
  const s = createServer(async (q, r) => {
    let u; try { u = new URL(q.url); if (u.protocol !== 'http:') throw 0 } catch { return r.writeHead(400).end() }
    try {
      const port = Number(u.port || 80), ip = await vet(u.hostname, port, ownPorts), headers = { ...q.headers, host: u.host }
      for (const h of Object.keys(headers)) if (h.startsWith('proxy-')) delete headers[h]
      const up = request({ host: ip, port, method: q.method, path: u.pathname + u.search, headers }, a => { try { r.writeHead(a.statusCode, a.headers) } catch { a.destroy(); return r.destroy() } a.pipe(r) })
      up.on('error', () => r.headersSent ? r.destroy() : r.writeHead(502).end()); q.pipe(up); r.on('close', () => up.destroy())
    } catch { r.writeHead(403, { 'content-type': 'text/plain' }).end(no) }
  })
  s.on('connect', async (q, sock, head) => {
    sock.on('error', () => {}); const m = q.url.match(/^(.+):(\d+)$/)
    try {
      const ip = await vet(m[1], Number(m[2]), ownPorts), up = connect(Number(m[2]), ip, () => { sock.write('HTTP/1.1 200 OK\r\n\r\n'); if (head.length) up.write(head); up.pipe(sock); sock.pipe(up) })
      up.on('error', () => sock.destroy()); up.on('close', () => sock.destroy()); sock.on('close', () => up.destroy())
    } catch { sock.end('HTTP/1.1 403 Forbidden\r\n\r\n') }
  })
  await new Promise((ok, bad) => s.once('error', bad).listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${s.address().port}`, stop() { s.closeAllConnections(); s.close() } }
}
