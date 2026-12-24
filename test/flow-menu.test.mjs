import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { flow, pick, until, message } from './flow.mjs'

test('terminal receives input and the saved button runs in its own project', async t => {
  const { p, send, board, shot, home } = await flow(t, { terminal: true, reducedMotion: 'reduce' })
  await p.waitForSelector('#who:has-text("Codex")')
  await send('Tea buttons')
  const { dir } = await board(b => b.turns[0]?.reply)
  await pick(p, '#more', 'Open a terminal')
  await p.waitForSelector('.tty:has-text("Ready")'); await p.keyboard.type('7')
  await p.waitForSelector('.tty:has-text("Received 7")'); await shot('terminal')
  await p.getByText('Tell the agent about this').click()
  assert.match(await p.inputValue('#text'), /Received 7/)
  await pick(p, '#more', 'My buttons')
  await p.fill('#view [aria-label=Name]', message); await p.fill('#view [aria-label=Command]', 'echo hello')
  await p.getByText('Add button', { exact: true }).click(); await p.waitForSelector('.chg')
  const buttons = () => JSON.parse(readFileSync(home + '/setup.json')).buttons[dir]
  assert.equal(buttons()[0].name, message)
  await p.reload(); await pick(p, '#more', 'My buttons')
  await p.click('.chg .btn'); await p.waitForSelector('.tty:has-text("Ready")')
  const ran = readFileSync(home + '/terminal', 'utf8').trim().split('\n').map(JSON.parse)
  assert.equal(ran.length, 2); assert.equal(ran[1].cwd, dir); assert.deepEqual(ran[1].args, ['-c', 'echo hello'])
  await p.click('#view-x'); await pick(p, '#more', 'My buttons'); await p.click('.chg .ic')
  await until(() => buttons().length === 0)
})

test('project menu, export contents, files, privacy, folder, copy and original', async t => {
  const { p, board, send, home, shot, prompts, calls } = await flow(t, { reducedMotion: 'reduce' })
  const choose = label => pick(p, '#more', label)
  await send('Write site')
  const b = await board(b => b.frames.length && b.full === 75 && b.status === 'idle')
  await p.waitForSelector('#answer:visible')
  await p.click('#more'); await shot('more'); await p.keyboard.press('Escape')
  const cap = await p.locator('.frame .cap span').first().boundingBox()
  await p.mouse.move(cap.x + 10, cap.y + cap.height / 2); await p.mouse.down()
  await p.mouse.move(cap.x + 70, cap.y + 50, { steps: 4 }); await p.mouse.up()
  await board(x => x.frames[0].x !== undefined)
  await choose('Tidy up'); await board(x => x.frames[0].x === undefined)
  await choose('Pin to top'); await board(x => x.pinned)
  await choose('Unpin'); await board(x => !x.pinned)
  await choose('Move to folder'); await p.locator('#pop').getByText('New folder').click()
  await p.fill('#pop input', message); await p.keyboard.press('Enter'); await board(x => x.folder)
  await choose('Ask me before'); await p.getByText('Check with me').click()
  await board(x => x.trust === 'careful')
  await choose('Open project folder'); await until(() => existsSync(home + '/opened'))
  assert.equal(readFileSync(home + '/opened', 'utf8').trim(), b.dir)
  const popup = p.context().waitForEvent('page')
  await choose('Open the app'); const app = await popup
  assert.equal(await app.innerText('h1'), 'Green tea'); await app.close()
  for (const [name, ext, content] of [['Save the chat', '.md', /Write site/], ['Save as one page', '.html', /Green tea/], ['Download as ZIP', '.zip', /index.html/]]) {
    const getting = p.waitForEvent('download'); await choose(name); const file = await getting
    assert.ok(file.suggestedFilename().endsWith(ext))
    assert.match(readFileSync(await file.path(), 'utf8'), content)
  }
  await choose('Set preview address'); await p.fill('#pop input', b.liveURL); await p.keyboard.press('Enter')
  await board(x => x.previewURL === b.liveURL)
  await choose('Show it as a phone'); await board(x => x.frames.at(-1).view === 'phone' && x.frames.at(-1).w === 390)
  await choose('Show it as a computer'); await board(x => x.view === 'desktop')
  const took = p.waitForResponse(r => r.url().endsWith('/capture')); await choose('Take a new picture')
  assert.equal((await took).status(), 200)
  await pick(p, '#t-more', 'What is on this canvas')
  await p.click('[data-pane=files]'); await p.click('.leaf:has-text("index.html")')
  await p.waitForSelector('#view:has-text("Green tea")')
  await p.getByText('Use in message').click(); await p.waitForSelector('#gave:has-text("index.html")')
  await p.click('#gave button'); await p.click('#side-close')
  await choose('Make room in its memory')
  await until(() => calls().some(c => c.method === 'thread/compact/start'))
  await board(x => x.full === 10 && x.status === 'idle')
  await p.waitForSelector('#answer:visible')
  await choose('Try another direction')
  const copy = await board(x => x.id !== b.id)
  assert.notEqual(copy.dir, b.dir)
  assert.match(readFileSync(copy.dir + '/index.html', 'utf8'), /Green tea/)
  await p.waitForSelector('#title:has-text("another try")')
  await send('Different direction'); await until(() => prompts().some(x => x.includes('Write site') && x.includes('Different direction')))
})

test('six thinking levels fit side by side, on a phone and on a computer', async t => {
  const { p, base, key } = await flow(t), levels = ['low', 'medium', 'high', 'xhigh', 'max', 'ultra']
  await p.route('**/api/models', async r => { const a = await r.fetch(), d = await a.json(); for (const m of d.models) m.levels = levels; await r.fulfill({ response: a, json: d }) })
  for (const width of [360, 390, 1280]) {
    await p.setViewportSize({ width, height: 844 }); await p.goto('about:blank'); await p.goto(base + '/#' + key); await p.click('#who'); await p.waitForSelector('.who-t .seg button')
    const { words, box } = await p.evaluate(() => { const rect = n => { const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); return [r.left, r.right] }, q = document.querySelector('.who-t .seg').getBoundingClientRect(); return { words: [...document.querySelectorAll('.who-t .seg button')].map(rect), box: [q.left, q.right] } })
    assert.equal(words.length, 6); words.forEach(([l, r], i) => { assert.ok(l >= box[0] && r <= box[1], `level ${i} is cut off at ${width}`); if (i) assert.ok(l >= words[i - 1][1] + 6, `level ${i} touches the one before at ${width}`) })
  }
})
