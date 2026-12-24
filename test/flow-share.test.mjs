import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, symlinkSync } from 'node:fs'
import { flow, message, until } from './flow.mjs'

test('invite a watcher, change to comment then ask, and check each boundary', async t => {
  const { p, visit, send, board, prompts, shot } = await flow(t, { reducedMotion: 'reduce' })
  await send('Private'); const privateOne = await board(b => b.turns[0]?.reply)
  await p.click('#back'); await send('Shared')
  const b = await board(b => b.id !== privateOne.id && b.turns[0]?.reply)
  writeFileSync(b.dir + '/.env', 'Private')
  symlinkSync(b.dir + '/.env', b.dir + '/alias')
  symlinkSync(privateOne.dir, b.dir + '/outside')
  await p.click('[data-mode=note]'); await p.mouse.click(310, 280)
  const note = (await board(x => x.items.length)).items[0]
  await p.click('#share'); await p.fill('.sh-in input', 'Mia'); await p.getByText('Get link').click()
  const link = await p.locator('.sh-new code').textContent()
  await shot('sharing')
  const g = await visit(link)
  await g.click('#tiles .cover'); await g.waitForSelector('body.watching #title:visible')
  const headers = { authorization: 'Bearer ' + await g.evaluate(() => localStorage.access) }
  const path = '/api/boards/' + b.id
  const request = (path, method = 'GET', data) => g.request.fetch(new URL(path, link).href, { headers, method, data })
  assert.equal((await g.request.post(new URL('/enter', link).href, { data: { ticket: link.split('=')[1].split('.')[0] } })).status(), 401)
  for (const role of ['watch', 'comment', 'ask']) {
    if (role !== 'watch') await p.getByLabel('What Mia may do').selectOption(role)
    await g.waitForSelector('body.guest' + ({ watch: '.watching', comment: '.commenting', ask: ':not(.watching,.commenting)' })[role])
    const s = await (await request('/api/state')).json()
    assert.equal(s.me.role, role); assert.deepEqual(s.boards.map(x => x.id), [b.id])
    assert.equal(s.boards[0].sessionID, undefined)
    assert.deepEqual((await (await request('/api/models')).json()).models, [])
    assert.deepEqual([s.crew, s.looks], [[], []])
    for (const target of ['/api/crew', '/api/looks', '/api/setup/accounts', path + '/studio', path + '/folder', path + '/live']) assert.equal((await request(target, 'POST', {})).status(), 403, target)
    for (const target of ['/api/boards/' + privateOne.id + '/files', path + '/file?path=../../access-key', path + '/file?path=.env', path + '/file?path=alias', path + '/files?path=outside']) assert.ok((await request(target)).status() >= 400)
    assert.equal(await g.locator('#share:visible,#who:visible,#more:visible,#t-more:visible,#t-undo:visible').count(), 0)
    await g.click('#look-one'); await g.getByText('More ways to look').click()
    assert.equal(await g.locator('#pop [data-view=studio]').count(), 0)
    await g.keyboard.press('Escape'); await g.keyboard.press('Control+k')
    assert.doesNotMatch(await g.locator('#pop').innerText(), /Design|Agents|Setup|terminal/)
    await g.keyboard.press('Escape')
    assert.match(await g.evaluate(id => new Promise(resolve => {
      const w = new WebSocket('ws://' + location.host + '/live'), send = m => w.send(JSON.stringify(m))
      w.onopen = () => send({ key: localStorage.access })
      w.onmessage = e => {
        const m = JSON.parse(e.data)
        if (m.type === 'ready') send({ term: { open: true, board: id } })
        if (m.type === 'term') { resolve(m.e.fail); w.close() }
      }
    }), b.id), /only.*computer/)
    if (role !== 'ask') {
      assert.equal((await request(path + '/items/' + note.id, 'PATCH', { x: 90, y: 90 })).status(), 403)
      assert.equal(await g.isVisible('#text'), false)
      assert.equal((await request(path + '/prompt', 'POST', { text: 'No' })).status(), 403)
    }
    if (role === 'watch') {
      assert.equal((await request(path + '/items', 'POST', { x: 0, y: 0, talk: 'No' })).status(), 403)
    } else if (role === 'comment') {
      await g.click('[data-mode=talk]'); await g.mouse.click(420, 300)
      await g.fill('#pop textarea', message); await g.keyboard.press('Enter')
      await board(x => x.items.some(i => i.talk?.[0].by.name === 'Mia'))
      await shot('guest', g)
    } else {
      await g.fill('#text', 'Ask Mia'); await g.keyboard.press('Enter')
      await until(() => prompts().some(x => x.startsWith('Ask Mia')))
      await g.reload(); await g.waitForSelector('#title:visible')
      assert.equal(await g.locator('#title').innerText(), b.title)
    }
  }
  await p.getByLabel('What Mia may do').selectOption('new')
  const next = await visit(await p.locator('.sh-new code').textContent())
  await g.waitForSelector('.closed'); assert.equal(await g.isVisible('#title'), false)
  assert.equal((await request('/api/state')).status(), 401)
  await p.getByLabel('What Mia may do').selectOption('out')
  await next.waitForSelector('.closed')
})

test('restart with an open project, then lose the connection and catch up', async t => {
  const { p, send, board, visit, stop, start } = await flow(t, { reducedMotion: 'reduce' })
  await send('Pause here'); await p.waitForSelector('#live:visible')
  await p.fill('#text', message)
  await stop(); await start()
  await p.waitForSelector('#answer:has-text("Carry on")')
  assert.equal(await p.inputValue('#text'), message)
  const other = await visit(); await other.click('#tiles .cover')
  await p.context().setOffline(true)
  await p.waitForSelector('#toast:has-text("Offline")')
  await p.click('#send')
  assert.equal(await p.inputValue('#text'), message)
  await other.click('#title'); await other.fill('#pop input', 'Renamed offline'); await other.keyboard.press('Enter')
  await other.waitForSelector('#title:has-text("Renamed offline")')
  await p.context().setOffline(false)
  await p.waitForSelector('#title:has-text("Renamed offline")')
  await p.click('#send'); await board(b => b.turns[1]?.text === message && b.turns[1].reply)
})
