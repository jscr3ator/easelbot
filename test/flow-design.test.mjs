import test from 'node:test'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { flow } from './flow.mjs'

test('Design starts a project that has to run, and shows its page when the server has nothing at the front', async t => {
  const { p, board, send } = await flow(t, { reducedMotion: 'reduce' })
  await send('Write site'); const b = await board(b => b.status === 'idle' && b.turns[0].reply)
  rmSync(join(b.dir, 'index.html'), { force: true }); mkdirSync(join(b.dir, 'public'))
  writeFileSync(join(b.dir, 'package.json'), '{"scripts":{"start":"node server.js"}}')
  writeFileSync(join(b.dir, 'server.js'), `require('http').createServer((q,r)=>{if(q.url==='/api')return r.end('mint');r.writeHead(404);r.end('Not found')}).listen(process.env.PORT,'127.0.0.1')`)
  writeFileSync(join(b.dir, 'public/index.html'), '<!doctype html><title>Tea</title><h1>Tea shop</h1><p id="o">waiting</p><script>fetch("/api").then(r=>r.text()).then(t=>o.textContent=t)</script>')
  await p.click('#look-one'); await p.click('.vm-i[data-view=studio]'); await p.getByText('Start it').click()
  const page = p.frameLocator('iframe[title="Page preview"]'); await page.getByText('Tea shop').waitFor(); await page.getByText('mint').waitFor()
})
