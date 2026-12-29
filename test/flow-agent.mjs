// Like the Codex stand-in in agents.test, with a record of every turn, including live additions.
import { createInterface } from 'node:readline'
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const log = m => appendFileSync(join(process.env.EASELBOT_HOME, 'calls'), JSON.stringify({ ...m, dir: process.cwd() }) + '\n')
const out = m => console.log(JSON.stringify(m)), news = (method, params) => out({ method, params: { threadId: 'T', ...params } })
let id = 0, turn, url, writing
const pending = new Map(), ask = (method, params) => new Promise(done => { pending.set(++id, done); out({ id, method, params: { threadId: 'T', ...params } }) })
const finish = (status, error) => { clearInterval(writing); news('turn/completed', { turn: { id: turn, status, error } }) }
createInterface({ input: process.stdin }).on('line', async line => {
  const m = JSON.parse(line), ok = result => out({ id: m.id, result }), p = m.params
  log(m)
  if (!m.method) return pending.get(m.id)?.(m.result)
  if (m.method === 'account/read') return ok({ account: { planType: 'plus' } })
  if (m.method === 'model/list') return ok({ data: ['Mini', 'Large'].map(displayName => ({ displayName, id: displayName.toLowerCase(), supportedReasoningEfforts: ['low', 'high'].map(reasoningEffort => ({ reasoningEffort })) })) })
  if (m.method === 'thread/start' || m.method === 'thread/resume') { url = p.config.mcp_servers.canvas?.url; return ok({ thread: { id: 'T' } }) }
  if (m.method === 'turn/interrupt') { finish('interrupted'); return ok({}) }
  if (m.method === 'thread/compact/start') {
    ok({}); news('thread/tokenUsage/updated', { tokenUsage: { modelContextWindow: 20000, last: { totalTokens: 2000 } } })
    return finish('completed')
  }
  if (m.method !== 'turn/start') return ok({})
  turn = 'turn' + ++id
  ok({ turn: { id: turn } }); news('turn/started', { turn: { id: turn } })
  const text = p.input[0].text, item = item => news('item/completed', { item: { id: String(++id), ...item } })
  if (text.startsWith('Slow tea')) { writing = setInterval(() => news('item/agentMessage/delta', { delta: 'Tea ' }), 80); if (text.includes('then think')) setTimeout(() => clearInterval(writing), 1500); return }
  if (text.startsWith('Brew')) { news('thread/tokenUsage/updated', { tokenUsage: { modelContextWindow: 20000, last: { totalTokens: 9000 } } }); setTimeout(() => { item({ type: 'agentMessage', text: 'Brewed.' }); finish('completed') }, 3500); return }
  if (text.startsWith('Pause here')) {
    news('turn/plan/updated', { plan: [{ step: 'Read', status: 'completed' }, { step: 'Check', status: 'inProgress' }] })
    item({ type: 'commandExecution', command: 'echo Ready', aggregatedOutput: 'Ready' })
    return
  }
  if (text.startsWith('Fail once') && turn === 'turn1') return finish('failed', { message: 'Could not finish' })
  if (text.startsWith('Question')) await ask('item/tool/requestUserInput', { questions: [{ id: 'tea', question: 'Which tea?', options: [{ label: 'Mint' }, { label: 'Black' }] }, { id: 'name', question: 'Your name?' }] })
  if (text.startsWith('Permission')) await ask('item/commandExecution/requestApproval', { command: 'echo Hello', reason: 'Say hello' })
  if (text.startsWith('Panel')) {
    const panels = text.startsWith('Panels') ? [
      { kind: 'text', title: 'Notes', text: 'The **tea** list' },
      { kind: 'table', title: 'Prices', columns: ['Tea', 'Cost'], rows: [['Mint', '12']] },
      { kind: 'chart', title: 'Sold', labels: ['Mint', 'Black'], values: [4, 2] },
      { kind: 'tool', title: 'Counter', html: '<button>0</button><script>const b=document.querySelector("button");b.onclick=()=>b.textContent++</script>' }
    ] : [{ title: 'Tasks', kind: 'checklist', items: ['Check labels', 'Publish'] }]
    for (const panel of panels) {
      const r = await fetch(url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name: 'easelbot_panel', arguments: panel } }) })
      log({ panel: await r.json() })
    }
  }
  if (text.startsWith('Write site')) news('thread/tokenUsage/updated', { tokenUsage: { modelContextWindow: 20000, last: { totalTokens: 15000 } } })
  if (text.startsWith('Make program') || text.startsWith('Make server')) {
    const server = text.startsWith('Make server'), path = server ? 'server.mjs' : 'tea.mjs', diff = server ? "import { createServer } from 'node:http'\ncreateServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<h1>Tea from a server</h1>') }).listen(process.env.PORT, '127.0.0.1')\n" : "import { createInterface } from 'node:readline'\nconst r = createInterface({ input: process.stdin, output: process.stdout })\nr.question('Which tea? ', a => { console.log('Pouring ' + a); r.close() })\n"
    writeFileSync(path, diff); item({ type: 'fileChange', changes: [{ path: join(process.cwd(), path), kind: { type: 'add' }, diff }] })
  }
  if (text.startsWith('Change site')) { const diff = '<!doctype html><title>Tea</title><h1>Black tea</h1><input>'; writeFileSync('index.html', diff); item({ type: 'fileChange', changes: [{ path: join(process.cwd(), 'index.html'), kind: { type: 'update' }, diff }] }) }
  if (text.startsWith('Hand over')) { const r = await fetch(url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name: 'easelbot_team', arguments: { parts: [{ name: 'The title', task: 'Pause here', ai: 'codex large' }] } } }) }); log({ team: await r.json() }) }
  if (text.startsWith('Side by side')) { const r = await fetch(url, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name: 'easelbot_team', arguments: { parts: ['Pages', 'Orders API', 'Labels'].map(name => ({ name, task: 'Pause here' })) } } }) }); log({ team: await r.json() }) }
  if (text.startsWith('Write ')) {
    const path = text.startsWith('Write site') ? 'index.html' : 'tea.txt', diff = path === 'index.html' ? '<!doctype html><title>Tea</title><h1>Green tea</h1>' : text.split('\n')[0]
    writeFileSync(path, diff); item({ type: 'fileChange', changes: [{ path: join(process.cwd(), path), kind: { type: 'add' }, diff }] })
  }
  item({ type: 'agentMessage', text: 'Finished.' }); finish('completed')
}).on('close', () => process.exit())
