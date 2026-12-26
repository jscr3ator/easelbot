// Which folders can be seen when someone picks the one to work in, on every system.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, parse } from 'node:path'
import { look } from '../server/disk.mjs'
import { refuse } from '../server/people.mjs'
const fine = () => {}
test('shows the folders in a folder, in order, and never files or hidden things', async t => {
  const at = mkdtempSync(join(tmpdir(), 'easelbot disk ')); t.after(() => rmSync(at, { recursive: true, force: true })); for (const n of ['Shop 10', 'Shop 2', 'شاي 🍵', '.git', '$Recycle']) mkdirSync(join(at, n)); writeFileSync(join(at, 'secret.txt'), 'x')
  const d = await look(at, fine); assert.deepEqual(d.folders.map(f => f.name).filter(n => /^Shop/.test(n)), ['Shop 2', 'Shop 10']); assert.equal(d.folders.length, 3); assert.ok(!JSON.stringify(d).includes('secret')); assert.equal(d.name, basename(at)); assert.equal(d.up, dirname(at)); assert.equal(d.ok, true)
  assert.equal((await look(d.folders.find(f => f.name === 'Shop 2').path, fine)).folders.length, 0)
  await assert.rejects(look(join(at, 'secret.txt'), fine), /does not exist/); await assert.rejects(look(join(at, 'gone'), fine), /does not exist/); await assert.rejects(look('Shop 2', fine), /Start at the top/)
})
test('starts at home, knows ~, stops at the top, and says when a project may not be there', async () => {
  const home = await look('', () => { throw new Error('no') }); assert.equal(home.path, homedir()); assert.equal(home.ok, false); assert.equal(home.places[0].path, homedir()); assert.equal((await look('~', fine)).path, homedir())
  const top = parse(homedir()).root; assert.equal((await look(top, fine)).up, null); if (process.platform === 'win32') assert.ok(home.places.some(p => p.path === 'C:\\'))
})
test('a guest never gets to see the folders of this computer', () => { for (const role of ['watch', 'comment', 'ask', 'bring']) for (const m of ['GET', 'POST']) assert.ok(refuse({ id: 'g', role }, m, '/api/disk', {}), role) })
