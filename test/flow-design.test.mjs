import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { flow, until } from './flow.mjs'

const page = '<!doctype html><title>Tea</title><h1>Tea shop</h1><p id="o">waiting</p><script>fetch("/api").then(r=>r.text()).then(t=>o.textContent=t)</script>'
const server = word => `require('http').createServer((q,r)=>{if(q.url==='/api')return r.end('${word}');r.writeHead(404);r.end('Not found')}).listen(process.env.PORT,'127.0.0.1')`
const get = (path, url) => fetch(new URL(path, url)).then(r => r.text(), () => '')

test('Design asks before it starts a project of someone careful, and shows its page when the server has nothing at the front', async t => {
  const f = await flow(t, { reducedMotion: 'reduce' }), { p, board, send } = f
  await send('Write site'); const b = await board(b => b.status === 'idle' && b.turns[0].reply)
  await p.request.patch(f.base + '/api/boards/' + b.id, { headers: { authorization: 'Bearer ' + f.key }, data: { trust: 'careful' } }); await board(b => b.trust === 'careful')
  rmSync(join(b.dir, 'index.html'), { force: true }); mkdirSync(join(b.dir, 'public'))
  writeFileSync(join(b.dir, 'package.json'), '{"scripts":{"start":"node server.js"}}'); writeFileSync(join(b.dir, 'server.js'), server('mint')); writeFileSync(join(b.dir, 'public/index.html'), page)
  await p.click('#look-one'); await p.click('.vm-i[data-view=studio]'); await p.getByText('Start it').waitFor(); assert.ok(!(await board()).previewURL); await p.getByText('Start it').click()
  const shown = p.frameLocator('iframe[title="Page preview"]'); await shown.getByText('Tea shop').waitFor(); await shown.getByText('mint').waitFor()
})

test('a page that asks its own server for things gets them on the canvas, also after the server changed', async t => {
  const { p, board, send } = await flow(t, { reducedMotion: 'reduce' })
  await send('Write site'); const { dir } = await board(b => b.status === 'idle' && b.turns[0].reply); writeFileSync(join(dir, 'index.html'), page); writeFileSync(join(dir, 'server.cjs'), server('mint'))
  await send('Brew one'); const one = await board(b => b.turns.length === 2 && b.status === 'idle' && b.previewURL)
  assert.match(await get('/', one.previewURL), /Tea shop/); assert.equal(await get('/api', one.previewURL), 'mint')
  await send('Make server'); const two = await board(b => b.turns.length === 3 && b.status === 'idle') // a newer server.mjs, with a page of its own
  await until(async () => /Tea from a server/.test(await get('/', two.previewURL)), 'the new server')
  await p.click('#look-one'); await p.click('.vm-i[data-view=studio]'); await p.frameLocator('iframe[title="Page preview"]').getByText('Tea from a server').waitFor()
})
