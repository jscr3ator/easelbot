// The red pencil must draw exactly under the cursor, also on a very long page of which only the first part shows.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getBrowser, closeBrowser } from '../server/shots.mjs'
const pub = fileURLToPath(new URL('../public', import.meta.url)), mime = { '.js': 'text/javascript', '.css': 'text/css' }
test('the pencil draws under the cursor on short, long and opened pages', async () => {
  const ctx = await (await getBrowser()).newContext({ viewport: { width: 1200, height: 800 } }), p = await ctx.newPage()
  try {
    await p.route('**/*', r => { const q = new URL(r.request().url()).pathname; if (q === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel=stylesheet href=/style.css><div id=stage><div id=world></div></div>' }); if (q === '/hl.js') return r.fulfill({ contentType: 'text/javascript', body: 'export default {}' }); return existsSync(pub + q) ? r.fulfill({ contentType: mime[extname(q)] || 'text/plain', body: readFileSync(pub + q) }) : r.fulfill({ status: 404, body: '' }) })
    await p.goto('http://easelbot.test/')
    for (const [h, open] of [[800, false], [4867, false], [4867, true]]) {
      const spot = await p.evaluate(async ([h, open]) => {
        const { makeCanvas } = await import('/canvas.js'), stage = document.querySelector('#stage'), world = document.querySelector('#world'), no = () => {}; world.replaceChildren(); localStorage.clear()
        const c = makeCanvas({ stage, world, onOpen: no, onNote: n => { window.note = n }, onMove: no, onDev: no, onZoom: no, onLook: no, onUndo: no, onItem: no, onPlace: no, onFile: no, onRun: no, onFix: no, onUse: no, onTalk: no })
        c.render({ id: 'b' + h + open, title: 'x', status: 'idle', turns: [{ id: 't', text: 'x', at: 1, trail: [], say: '' }], frames: [{ id: 'f', shot: 'f', turn: 't', w: 1280, h, view: 'desktop', at: 1, files: [] }], notes: [], items: [], asks: [], team: [], pages: [] }); await new Promise(z => setTimeout(z, 900))
        if (open) { document.querySelector('.longer').click(); await new Promise(z => setTimeout(z, 500)) }
        const r = document.querySelector('.pic').getBoundingClientRect(); return { x: r.left + r.width * .3, y: Math.min(r.top + r.height * .6, 640), top: r.top, k: r.width / 1280 }
      }, [h, open])
      await p.mouse.move(spot.x, spot.y); await p.mouse.down(); for (let i = 1; i < 6; i++) await p.mouse.move(spot.x + i * 20, spot.y + i * 8)
      const at = await p.evaluate(() => { const l = document.querySelector('svg.ink path'), q = l.getPointAtLength(0).matrixTransform(l.getScreenCTM()); return [q.x, q.y] }); await p.mouse.up()
      assert.ok(Math.hypot(at[0] - spot.x, at[1] - spot.y) < 2, `height ${h}${open ? ', opened' : ''}: cursor ${spot.x},${spot.y} but ink ${at}`)
      const said = await p.evaluate(() => window.note.path[0][1]); assert.ok(Math.abs(said - (spot.y - spot.top) / spot.k) < 2, 'the agent is told the same spot')
    }
  } finally { await ctx.close(); await closeBrowser?.() }
})
