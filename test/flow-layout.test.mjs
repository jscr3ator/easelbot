import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { flow, pick, message, until } from './flow.mjs'

test('all setup tabs, safety and appearance persist, main menu and keyboard navigation', async t => {
  const { p, shot } = await flow(t, { reducedMotion: 'reduce' })
  const key = k => p.keyboard.press(k)
  await key('Tab'); await until(async () => {
    if (await p.locator('#home-menu:focus').count()) return true
    await key('Tab')
  }, 'menu focus')
  await key('Enter'); await key('Escape')
  assert.equal(await p.locator('#home-menu:focus').count(), 1)
  await key('Enter'); await key('ArrowDown'); await key('Enter')
  for (const [id, name] of Object.entries({ apps: 'Apps', accounts: 'AI accounts', know: 'Know-how', times: 'Schedule', safety: 'Safety', usage: 'Usage', prefs: 'Preferences', agents: 'Agents' })) {
    await p.click('[data-tab=' + id + ']')
    await p.locator('.set-h h2').getByText(name, { exact: true }).waitFor()
    if (id === 'safety') await p.getByText('Check with me', { exact: true }).click()
    if (id === 'prefs') await p.getByText('Dark', { exact: true }).click()
    await shot(id)
  }
  await key('Escape')
  await p.reload()
  assert.deepEqual(await p.evaluate(() => [localStorage.trust, document.documentElement.style.colorScheme]), ['careful', 'dark'])
  await pick(p, '#home-menu', 'Light')
  assert.equal(await p.evaluate(() => localStorage.theme), 'light')
  await pick(p, '#home-menu', 'Open a link'); await p.fill('#pop input', message); await key('Escape')
  await pick(p, '#home-menu', 'Use anywhere'); await p.waitForSelector('#sharebox[open]'); await key('Escape')
  await pick(p, '#home-menu', 'Share'); await p.waitForSelector('.sh-in'); await key('Escape')
  await pick(p, '#home-menu', 'Find anything'); await p.fill('#pop input', 'Agents'); await key('Enter')
  await p.waitForSelector('.cw-top')
})

test('200 projects, instant keyboard search, arrows, chat and visual', async t => {
  const { p, shot } = await flow(t, { count: 200, reducedMotion: 'reduce' })
  assert.equal(await p.locator('.tile').count(), 200)
  await shot('tiles')
  await p.fill('#q', 'شاي'); await p.keyboard.press('Enter')
  await p.waitForSelector('#title:visible'); assert.equal(await p.innerText('#title'), 'Tea 7')
  await p.click('#back'); await p.fill('#q', 'Tea 19'); await p.keyboard.press('ArrowDown')
  await p.keyboard.press('ArrowDown')
  assert.ok(await p.locator('.tile .cover:focus').count())
  await p.click('#home [data-way=chat]:visible'); await p.click('#talks .tk-n:has-text("Show 100")')
  assert.equal(await p.locator('.tk-i').count(), 160)
  await p.locator('.tk-i button').first().click()
  await p.waitForSelector('.vw-chat:not(:empty)'); await shot('chat')
  await p.click('#talks [data-way=visual]'); await p.waitForSelector('#stage:visible')
  assert.equal(await p.getAttribute('body', 'data-view'), 'canvas')
})

test('phone with touch, dark, long mixed text, 200 percent text', async t => {
  const { p, board, shot } = await flow(t, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, colorScheme: 'dark', reducedMotion: 'reduce' })
  const text = message + 'x'.repeat(2500)
  await shot('mobile')
  await p.tap('#starts .start'); await p.tap('.lk-o'); await p.fill('#text', text)
  await shot('mobile-text'); await p.tap('#send'); await board(b => b.turns[0]?.reply)
  assert.equal(await p.locator('.ask-t').first().getAttribute('title'), text)
  await shot('mobile-project'); await p.tap('#more'); await shot('mobile-menu')
  await p.keyboard.press('Escape'); await p.tap('#back')
  await pick(p, '#home-menu', 'Agents'); await p.tap('.cw-o'); await shot('mobile-agent')
  await p.keyboard.press('Escape')
  // Chromium has no text-only zoom API. Double rendered type independently of element widths.
  await p.evaluate(() => {
    const all = [...document.querySelectorAll('#home *')].map(e => [e, parseFloat(getComputedStyle(e).fontSize)])
    for (const [e, n] of all) e.style.fontSize = 2 * n + 'px'
  })
  await shot('zoom-text')
  assert.ok(await p.evaluate(() => document.querySelector('#home').scrollWidth <= innerWidth))
  await p.fill('#text', message); await p.tap('#send'); await board(b => b.turns[0]?.text === message)
})

test('keyboard only from a starter to a saved project and back', async t => {
  const { p, board, prompts } = await flow(t)
  const key = k => p.keyboard.press(k)
  async function tabTo(selector) {
    for (let i = 0; i < 35; i++) {
      if (await p.locator(selector + ':focus').count()) return
      await key('Tab')
    }
    assert.fail('Could not reach ' + selector)
  }
  await tabTo('#starts .start:first-child'); await key('Enter')
  await p.waitForSelector('.lk-o:focus'); await key('Enter')
  assert.equal(await p.inputValue('#text'), 'A website for ')
  await p.keyboard.insertText(message); await key('Enter')
  await board(b => b.turns[0]?.reply)
  assert.ok(prompts()[0].startsWith('A website for ' + message))
  await p.waitForSelector('#title:visible')
  await tabTo('#back'); await key('Enter')
  await p.waitForSelector('#home:visible')
  await tabTo('.tile .cover'); await key('Enter')
  await p.waitForSelector('#title:visible')
})

test('save a snippet, use it, schedule a request and run it now', async t => {
  const { p, home, prompts, shot } = await flow(t, { reducedMotion: 'reduce' })
  const settings = () => JSON.parse(readFileSync(home + '/setup.json'))
  await pick(p, '#home-menu', 'Setup')
  await p.click('[data-tab=know]')
  for (const label of ['Commands', 'Helpers', 'Skills', 'Snippets']) {
    await p.getByRole('tab', { name: label }).click()
    await p.waitForSelector('[role=tab][aria-selected=true]:has-text("' + label + '")')
  }
  await p.getByText('New snippet').click(); await p.fill('.card-f input', 'green-tea'); await p.fill('.card-f textarea', message)
  await p.click('.card-f .main'); await p.getByText('Use', { exact: true }).click()
  assert.equal(settings().snippets[0].text, message)
  assert.equal((await p.inputValue('#text')).trim(), message)
  await pick(p, '#home-menu', 'Setup'); await p.click('[data-tab=times]')
  await p.getByText('New', { exact: true }).click()
  await p.getByPlaceholder('Monday check').fill(message); await p.fill('.card-f textarea', 'Check tea')
  await p.locator('.card-f select').first().selectOption('hours')
  await p.fill('.card-f input[type=number]', '12'); await shot('schedule')
  await p.click('.card-f .main'); await p.getByText('Run now').click()
  const s = settings().schedules[0]
  assert.deepEqual([s.name, s.when.every, s.text], [message, 12, 'Check tea'])
  await until(() => prompts().some(x => x.startsWith('Check tea')))
  await p.waitForSelector('#title:visible')
})
