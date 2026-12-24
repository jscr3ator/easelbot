// Just the local terminal transport. Record what would have run, without executing it.
import { appendFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { accept } from '../server/socket.mjs'
const server = createServer(async (q, r) => {
  if (q.url === '/api/event') return r.writeHead(200).flushHeaders()
  if (q.method === 'POST' && q.url.startsWith('/api/pty?')) {
    let text = ''; for await (const d of q) text += d
    appendFileSync('terminal', text + '\n')
    return r.end(JSON.stringify({ data: { id: 'local' } }))
  }
  const data = q.url === '/api/model' ? [{ id: 'local', providerID: 'test' }] : q.url === '/api/model/default' ? { id: 'mini', providerID: 'codex-cli' } : []
  r.end(JSON.stringify({ data }))
})
const output = text => Buffer.concat([Buffer.from([0x81, Buffer.byteLength(text)]), Buffer.from(text)])
server.on('upgrade', (q, socket) => {
  accept(q, socket, (number, client) => { client.raw(output('Received ' + number)); return true })
  socket.write(output('Ready\r\n'))
})
server.listen(Number(process.argv.at(-1)), '127.0.0.1')
