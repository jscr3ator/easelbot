import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { flow, pick } from './flow.mjs'

const near = (a, b, delta = 1) => assert.ok(Math.abs(a - b) < delta, a + ' should be near ' + b)
test('draw on a real screenshot at minimum, intermediate and maximum zoom', async t => {
  const { p, board, send, shot, prompts } = await flow(t, { reducedMotion: 'reduce' })
  await send('Write site')
  const b = await board(b => b.frames.length && b.status === 'idle'), f = b.frames[0]
  await p.waitForSelector('.frame .pic'); await shot('site')
  for (const [i, zoom] of [8, 50, 100, 175, 300].entries()) {
    await p.click('#z-fit')
    const pic = p.locator('.frame:not(.leave) .pic').last(), r = await pic.boundingBox()
    const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2)
    await pic.dispatchEvent('wheel', { clientX: x, clientY: y, ctrlKey: true, deltaY: -Math.log(zoom / (r.width / 680 * 100)) / .0045 })
    near(parseInt(await p.innerText('#z-fit')), zoom)
    let box; while (!(box = await pic.boundingBox())) await p.waitForTimeout(20) // a newer picture may be taking its place right now
    const tap = !(i % 2)
    await p.mouse.move(x, y); await p.mouse.down()
    if (!tap) await p.mouse.move(x + 48, y + 30, { steps: 8 })
    await p.mouse.up()
    await p.waitForSelector('#pop.note')
    const point = await p.locator('.frame:not(.leave) .ink path').last().evaluate((path, tap) => {
      const b = path.getBBox(), q = tap ? new DOMPoint(b.x + b.width / 2, b.y + b.height / 2) : path.getPointAtLength(0)
      const pt = q.matrixTransform(path.getScreenCTM()); return [pt.x, pt.y]
    }, tap)
    near(point[0], x); near(point[1], y)
    await p.fill('#pop textarea', 'Mark ' + i); await p.keyboard.press('Enter')
    const done = await board(b => b.notes.length === i + 1 && b.turns.at(-1).reply && b.status === 'idle')
    const n = done.notes.at(-1)
    near(n.box.x + (tap ? 3 : 0), (x - box.x) * f.w / box.width)
    near(n.box.y + (tap ? 3 : 0), (y - box.y) * f.h / box.height)
    assert.ok(prompts().at(-1).includes('Mark ' + i))
  }
})

test('paste and drop pictures, place notes while zoomed, search steps and change views', async t => {
  const { p, send, home, shot, board } = await flow(t, { reducedMotion: 'reduce' })
  await send('Tea'); await board(b => b.turns[0]?.reply)
  await send('More coffee'); await board(b => b.turns[1]?.reply)
  await p.click('#z-fit')
  for (const [i, key] of ['=', '=', '-', '-'].entries()) {
    await p.locator('#stage').press(key)
    const x = 150 + i * 145, y = 260 + i * 40
    await p.click('#tools [data-mode=note]'); await p.mouse.click(x, y)
    const n = await board(b => b.items.length === i + 1)
    const rect = await p.locator('[data-item="' + n.items.at(-1).id + '"]').boundingBox()
    near(rect.x, x, 2); near(rect.y, y, 2)
  }
  const bytes = await p.locator('#back').screenshot()
  const files = await p.evaluateHandle(data => {
    const d = new DataTransfer()
    d.items.add(new File([Uint8Array.from(atob(data), x => x.charCodeAt(0))], 'tea.png', { type: 'image/png' }))
    return d
  }, bytes.toString('base64'))
  await p.focus('#stage'); await p.evaluate(clipboardData => document.activeElement.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData })), files)
  await board(b => b.items.some(x => x.shot))
  for (const name of ['dragover', 'drop']) await p.dispatchEvent('#stage', name, { clientX: 250, clientY: 300, dataTransfer: files })
  const b = await board(b => b.items.filter(x => x.shot).length === 2)
  for (const x of b.items.filter(x => x.shot)) assert.deepEqual(readFileSync(home + '/shots/' + x.shot + '.png'), bytes)
  await p.click('#look-one'); await p.getByText('More ways to look').click()
  await shot('views'); await p.click('#pop [data-view=list]')
  await p.fill('#pane input[type=search]', 'coffee')
  await p.waitForSelector('.ls-i:has-text("coffee")')
  assert.equal(await p.locator('.ls-i:has-text("Finished")').count(), 0)
  await shot('list')
  for (const id of ['result', 'canvas']) {
    await p.click('#look-one'); await p.click('#pop [data-view=' + id + ']')
    await p.waitForSelector('body[data-view=' + id + ']')
    if (id === 'result') await p.waitForSelector('.vw-result:not(:empty)')
  }
  await p.keyboard.press('Control+f'); await p.fill('#pop input', 'Tea'); await p.locator('#pop').getByText('Tea', { exact: true }).click()
  await p.waitForSelector('.ask-t:has-text("Tea")')
  await pick(p, '#t-more', 'What is on this canvas')
  await p.waitForSelector('#list .thing'); assert.ok(await p.locator('#list').innerText().then(x => x.includes('tea.png')))
})
