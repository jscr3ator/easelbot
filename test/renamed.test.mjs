// Canvases and links made while Easelbot was still called Loupe keep working.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'
import { Boards } from '../server/boards.mjs'; import { onEaselbot } from '../public/plain.js'; import { roomOf } from '../relay/room.mjs'
test('an old canvas opens with the new name', () => {
  const home = mkdtempSync(join(tmpdir(), 'easelbot-old-')); mkdirSync(join(home, 'p')); writeFileSync(join(home, 'canvases.json'), JSON.stringify({ boards: [{ id: 'a', title: 'Loupe repair', dir: join(home, 'p'), notes: [], frames: [], items: [], turns: [{ id: 't', at: 1, text: 'Team finished', by: { id: 'loupe', name: 'Loupe', color: '#6b7075' }, trail: [] }] }], folders: [] }))
  const b = new Boards({ home, send() {}, agent: {} }).boards.get('a'); assert.equal(b.turns[0].by.id, 'easelbot'); assert.equal(b.turns[0].by.name, 'Easelbot'); assert.equal(b.title, 'Loupe repair', 'what people wrote themselves stays')
})
test('old steps still read the same', () => assert.deepEqual(onEaselbot('loupe_panel', { title: 'Plan' }).doing, onEaselbot('easelbot_panel', { title: 'Plan' }).doing))
test('links that were already sent still find their computer', () => assert.equal(roomOf('0123'), '165f032ebc98a44850dbc9071bfa2101'))
