import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { flow, pick, message, until } from './flow.mjs'

test('agent editor, invalid names, autosave, choosing an AI, switching off, removing and resetting', async t => {
  const { p, home, shot, state } = await flow(t)
  const saved = () => JSON.parse(readFileSync(home + '/crew.json')).agents.at(-1)
  await pick(p, '#home-menu', 'Agents')
  await p.fill('.cw-top input', 'a website'); await p.waitForSelector('.cw-p.on[data-id=designer]')
  await shot('agents'); await p.click('.cw.new')
  const name = p.locator('.cw-e [aria-label=Name]')
  for (const bad of ['  ', 'builder']) {
    await name.fill(bad); assert.equal(await name.getAttribute('aria-invalid'), 'true')
    assert.equal(saved().name, 'Helper')
  }
  await name.fill(message); await p.getByLabel('What it does').fill('Tea')
  await p.getByLabel('How it works').fill(message.repeat(100))
  await p.click('.cw-t:nth-child(3)'); await p.click('.cw-h:nth-child(4)')
  await p.getByLabel('Add a word').fill('tea, coffee'); await p.keyboard.press('Enter')
  await p.getByLabel('Remove coffee').click()
  await pick(p, '.cw-ai .btn', 'Codex Large')
  await p.getByText('High', { exact: true }).click()
  await until(() => saved().think === 'high')
  const a = saved()
  assert.deepEqual([a.name, a.job, a.rules, a.good, a.model.id], [message, 'Tea', message.repeat(100), 'tea', 'large'])
  await shot('editor')
  await p.reload(); await pick(p, '#home-menu', 'Agents')
  await p.getByLabel('Change ' + message).click()
  for (const s of ['.cw-t:nth-child(3)', '.cw-h:nth-child(4)']) assert.equal(await p.getAttribute(s, 'aria-pressed'), 'true')
  await p.getByText('All agents').click()
  await p.locator('.cw .switch').last().click(); await until(() => saved().off)
  await p.getByLabel('Change ' + message).click(); await p.click('.cw-e .bad'); await p.click('.cw-e .bad')
  await until(async () => (await state()).crew.length === 4)
  await p.getByLabel('Change Builder').click(); await name.fill('Tony'); await until(() => p.locator('.cw-k').textContent().then(s => s === 'Saved'))
  await p.getByText('Start over').click(); await until(async () => (await state()).crew[1].name === 'Builder')
})

test('edits in two tabs and quick switches between agents keep independent changes', async t => {
  const { p, visit, state } = await flow(t, { reducedMotion: 'reduce' })
  const other = await visit(undefined, p.context())
  for (const tab of [p, other]) { await pick(tab, '#home-menu', 'Agents'); await tab.getByLabel('Change Designer').click() }
  await p.click('.cw-h:nth-child(5)')
  await p.getByLabel('Add a word').fill('teapots'); await p.keyboard.press('Enter')
  await p.getByLabel('What it does').fill('Tea labels')
  await other.getByLabel('How it works').fill(message)
  await p.getByText('All agents').click()
  await p.getByLabel('Change Checker').click()
  await p.getByLabel('What it does').fill('Check labels')
  await until(async () => {
    const { crew } = await state()
    return crew[0].job === 'Tea labels' && crew[0].rules === message && crew[3].job === 'Check labels'
  })
  assert.equal(await other.getByLabel('What it does').inputValue(), 'Tea labels')
  await other.getByLabel('Remove teapots', { exact: true }).waitFor()
  assert.equal(await other.getAttribute('.cw-h:nth-child(5)', 'aria-pressed'), 'true')
  await other.getByLabel('How it works').fill('Last change before leaving')
  await other.reload()
  await until(async () => (await state()).crew[0].rules === 'Last change before leaving')
})

test('an unreadable agent list is kept for recovery and Auto still works', async t => {
  const { p, stop, start, home, visit, board } = await flow(t)
  await p.close(); await stop()
  const damaged = JSON.stringify({ agents: [null, { name: '' }] })
  writeFileSync(home + '/crew.json', damaged)
  await start()
  const tab = await visit()
  await pick(tab, '#home-menu', 'Agents')
  await tab.fill('.cw-top input', 'a website')
  await tab.waitForSelector('.cw-p.on[data-id=designer]')
  assert.equal(readFileSync(home + '/crew.json.damaged', 'utf8'), damaged)
  await tab.keyboard.press('Escape'); await tab.fill('#text', 'a website'); await tab.keyboard.press('Enter')
  await board(b => b.turns[0]?.who?.id === 'designer')
})
