// Like the Codex stand-in in agents.test, with a record of every turn, including live additions.
import { createInterface } from 'node:readline'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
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
  if (text.includes('You are writing in one of their pages')) { // it writes in the page, word by word
    const say = text.startsWith('Improve') ? 'A calm place for people with cats.' : text.startsWith('Make a plan') ? '## Plan\n\n- [ ] Visit two shops\n- [ ] Call Ada\n\n> People stay longer with cats' : text.startsWith('Do this step') ? '- Ask Ada for the opening hours' : 'Every cat has a name tag.'
    for (const w of say.match(/\S+\s*/g)) { news('item/agentMessage/delta', { delta: w }); await new Promise(r => setTimeout(r, 60)) } item({ type: 'agentMessage', text: say }); return finish('completed')
  }
  if (text.includes('(This is Notebot')) { // a researcher: two linked pages, and one line added to the page it was asked from
    if (/^(is|and) /.test(text)) { item({ type: 'agentMessage', text: 'Yes, soup is good.\nTry it with **bread**.' }); return finish('completed') }
    const from = text.match(/from the page ([\w-]+)\.md/)[1], rest = ms => new Promise(r => setTimeout(r, ms)), put = (path, diff, type = 'add') => { writeFileSync(path, diff); item({ type: 'fileChange', changes: [{ path: join(process.cwd(), path), kind: { type }, diff }] }) }
    await rest(500); put('who-drinks-tea.md', `# Who drinks tea\n\n- Two in three people [Tea board](https://example.com/tea)\n- See [[${from}]]\n`); await rest(700)
    if (text.startsWith('Which tea')) await ask('item/tool/requestUserInput', { questions: [{ id: 'tea', question: 'Which tea?', options: [{ label: 'Mint' }] }] })
    put('what-exists.md', '# What exists\n\nThree shops do this. [[who-drinks-tea]]\n'); put(from + '.md', readFileSync(from + '.md', 'utf8') + '\nIt found [[what-exists]].\n', 'update'); await rest(400); item({ type: 'agentMessage', text: 'Added two pages. [**Three shops**](file:///tmp/what-exists.md) already do this.' }); return finish('completed')
  }
  if (text.includes('(This is an Easelbot add-on')) { // an add-on: a page with a list, a card that asks for things, or one that is broken until it hears about it
    const put = (f, t) => { writeFileSync(f, t); item({ type: 'fileChange', changes: [{ path: join(process.cwd(), f), kind: { type: 'update' }, diff: t }] }) }, fill = body => put('index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>x</title><link rel="stylesheet" href="easel.css"><script src="easel.js"></script></head><body>${body}</body></html>`), about = j => put('addon.json', JSON.stringify(j))
    if (text.startsWith('A page')) { about({ name: 'Catalogue', about: 'Keeps components', as: 'page', icon: 'grid' }); fill(`<main><header class="head"><h1>Catalogue</h1><button class="main" id="new">New item</button></header><div class="grid" id="l"></div></main><script>const { el, show } = easel; let l = easel.load('l', []); const draw = () => show('#l', l.length ? l.map(x => el('article', { class: 'panel' }, x.name)) : easel.empty('Nothing here yet')); document.querySelector('#new').onclick = async () => { const v = await easel.form('New item', { name: 'Name' }); if (v?.name) { l.push(v); easel.save('l', l); draw() } }; draw()</script>`) }
    else if (text.startsWith('A broken')) { about({ name: 'Broken', as: 'card' }); fill('<main><button onclick="nope()">Count</button></main><script></script>') }
    else { about({ name: 'Helper', as: 'card', width: 320, ai: true, canvas: true, sites: ['example.com'] }); fill(`<main><button id="see">Look</button><button id="ask">Ask</button><button id="net">Read</button><button id="blue">Blue</button><p id="out">Ready</p></main><script>const say = t => { document.querySelector('#out').textContent = t }, on = (i, f) => { document.querySelector(i).onclick = async () => { try { say(await f()) } catch (e) { say('No: ' + e.message) } } }; on('#see', async () => 'On ' + (await easel.canvas()).title); on('#ask', () => easel.ask('Say hi')); on('#net', async () => (await easel.get('https://elsewhere.example/')).text); on('#blue', async () => { await easel.change('Make it blue'); return 'Sent' })</script>`) }
    item({ type: 'agentMessage', text: 'Your add-on is ready.' }); return finish('completed')
  }
  if (text.includes('Easelbot’s own check of the add-on')) { const t = readFileSync('index.html', 'utf8').replace('nope()', "this.textContent='1'"); writeFileSync('index.html', t); item({ type: 'fileChange', changes: [{ path: join(process.cwd(), 'index.html'), kind: { type: 'update' }, diff: t }] }); item({ type: 'agentMessage', text: 'Fixed.' }); return finish('completed') }
  if (/^Today is /.test(text) && text.includes('They ask: ')) { // Askbot: a question, answered in visuals, one per line
    const q = text.split('They ask: ').pop(), out = o => JSON.stringify(o) + '\n', lines = [out({ t: 'answer', text: text.includes('They point at') ? 'That part is the **lightest**.' : 'The **first one** is best.' })]
    if (/quiz/i.test(q)) lines.push(out({ t: 'quiz', title: 'Check yourself', items: [{ q: 'Two and two?', options: ['Three', 'Four'], right: 1, why: 'Count them.' }] })); else if (/draw/i.test(q)) lines.push(out({ t: 'draw', title: 'A wheel', what: 'A wheel that turns' })); else lines.push(out({ t: 'picks', title: 'Kettles', items: [{ name: 'Red kettle', price: '$20', facts: { Weight: '1 kg' }, good: ['light'] }, { name: 'Blue kettle', price: '$30', facts: { Weight: '2 kg' }, bad: ['slow'] }], best: 0 }), out({ t: 'sliders', title: 'Cost', inputs: [{ id: 'cups', label: 'Cups a day', min: 0, max: 10, step: 1, value: 2 }], results: [{ label: 'A month', f: 'cups*30*0.5', unit: '$' }], says: [{ if: 'cups > 5', text: 'That is a lot of tea' }] }))
    lines.push(out({ t: 'sources', items: [{ url: 'https://made.up.example/page', title: 'Never read' }] }), out({ t: 'next', items: ['Which is quieter?'] })); let i = 0; const all = lines.join('').match(/[\s\S]{1,40}/g); writing = setInterval(() => { if (i < all.length) return news('item/agentMessage/delta', { delta: all[i++] }); clearInterval(writing); item({ type: 'agentMessage', text: lines.join('') }); finish('completed') }, 15); return
  }
  if (/as this rough sketch, but detailed/.test(text)) { item({ type: 'agentMessage', text: '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Wheel</title><link rel="stylesheet" href="easel.css"><script src="easel.js"></script></head><body><main><svg viewBox="0 0 760 300"><circle cx="380" cy="150" r="90" fill="var(--accent)"/></svg><p>A finer wheel</p><button id="b">Pause</button></main><script>document.getElementById("b").onclick = e => { e.target.textContent = "Play" }</script></body></html>' }); return finish('completed') }
  if (text.startsWith('The question was: ')) { item({ type: 'agentMessage', text: JSON.stringify({ h: 300, stages: ['It sets off', 'It stops'], inputs: [{ id: 'speed', label: 'Speed', min: 0, max: 3, step: 1, value: 1, unit: 'x' }], let: { a: 't*90*speed' }, shapes: [{ s: 'circle', x: 380, y: 150, r: 90, stroke: 'ink', width: 8, label: 'Tyre', about: 'Grips the road' }, { s: 'line', x1: 290, y1: 150, x2: 470, y2: 150, rot: 'a', cx: 380, cy: 150 }, { s: 'circle', x: 380, y: 150, r: 14, fill: 'blue', label: 'Hub', side: 'left' }, { s: 'rect', x: [100, 200], y: 260, w: 40, h: 12, label: 'Block' }], says: [{ if: '1', text: 'It turns' }] }) }); return finish('completed') }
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
