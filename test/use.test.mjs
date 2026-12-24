// Using what the agent made right on the canvas: where a page lives, and what may never be opened there.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serveFolder } from '../server/preview.mjs'
import { Boards } from '../server/boards.mjs'

const folder = () => { const d = mkdtempSync(join(tmpdir(), 'easelbot-use-')); writeFileSync(join(d, 'index.html'), '<h1>Hello</h1>'); return d }
const self = b => ({ get: () => Object.assign(b, { frames: b.frames || [] }), awake: Boards.prototype.awake, touch() {}, reserved: () => [4747], startDev: async () => { b.previewURL = 'http://localhost:5173/' } }), at = b => Boards.prototype.address.call(self(b), 'x')

test('a project keeps one address, also when asked twice at once', async () => {
  const d = folder(), [a, b] = await Promise.all([serveFolder(d), serveFolder(d)]); assert.equal(a, b); assert.match(a, /^http:\/\/127\.0\.0\.1:\d+\/$/); assert.notEqual(await serveFolder(folder()), a); assert.match(await (await fetch(a)).text(), /Hello/)
})
test('a page from the project can be used on the canvas', async () => { const x = await at({ dir: folder() }); assert.equal(x.here, true) })
test('Easelbot itself is never opened inside a canvas', async () => { for (const u of ['http://localhost:4747/', 'http://127.0.0.1:4747/#key']) await assert.rejects(at({ dir: '/', previewURL: u }), /belongs to Easelbot/) })
test('another website opens in its own tab, not inside the canvas', async () => { for (const u of ['https://example.com/', 'http://localhost.evil.com/', 'http://192.168.1.4:3000/']) assert.equal((await at({ dir: '/', previewURL: u })).here, false) })
test('with nothing to use it says so', async () => { await assert.rejects(at({ dir: mkdtempSync(join(tmpdir(), 'easelbot-use-')) }), /no page to use/) })
