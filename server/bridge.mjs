// For AI programs that can only start tools as a command: passes each line on to Easelbot's own address and prints the answer.
import { createInterface } from 'node:readline'
const url = process.env.BRIDGE_URL, more = JSON.parse(process.env.BRIDGE_HEADERS || '{}'); let session
createInterface({ input: process.stdin }).on('line', async l => {
  if (!l.trim()) return; let m; try { m = JSON.parse(l) } catch { return }
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...more, ...(session && { 'mcp-session-id': session }) }, body: l }), t = await r.text(); session = r.headers.get('mcp-session-id') || session
    const all = /event-stream/.test(r.headers.get('content-type') || '') ? t.split(/\r?\n\r?\n/).map(e => e.split(/\r?\n/).filter(x => x.startsWith('data:')).map(x => x.slice(5).trim()).join('')) : [t]; for (const x of all) if (x.trim()) process.stdout.write(JSON.stringify(JSON.parse(x)) + '\n'); if (!r.ok && !t.trim()) throw new Error('No answer')
  } catch (e) { if (m.id !== undefined) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: e.message } }) + '\n') }
})
