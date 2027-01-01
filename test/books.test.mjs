import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { Books, chapter, pick, spans } from '../server/books.mjs'
import { Uploads } from '../server/uploads.mjs'

const line = 'Maps and data help students compare places over many years and countries. '
const book = () => [['A book'], ['Contents', ...Array.from({ length: 12 }, (_, i) => `Chapter ${i + 1} Things ........ ${1 + i * 20}`)], ...Array.from({ length: 240 }, (_, i) => [...(i % 20 ? [] : [`Chapter ${i / 20 + 1}`, 'Things']), ...(i === 130 ? ['Dairy farms sit closest to the market because milk spoils.'] : []), ...Array(20).fill(line), String(i + 1)])].map(l => l.join('\n'))

test('a question about a long book gets the pages that answer it, by their printed number', () => {
  const p = book(), k = pick(p, 'why are dairy farms close to the market?'); assert.equal(k.whole, false); assert.ok(k.list.map(k.label).includes(131)); assert.ok(k.list.length < 20)
  const c = pick(p, 'quiz me on chapter 6'); assert.equal(spans(c.list.map(c.label)), '101–120'); assert.equal(spans(pick(p, 'explain pages 50 to 52').list.map(k.label)), '50–52'); assert.deepEqual(pick(p, 'quiz me on chapter six').list, c.list); assert.equal(chapter(p, 'chapter', '40').length, 0)
  const again = pick(p, 'quiz me on chapter 6', { had: c.list }); assert.equal(again.list.length, 0); const all = pick(p, 'summarize this book').list; assert.ok(all.at(-1) > 200)
  assert.equal(pick(p.slice(0, 5), 'anything').whole, true); assert.equal(spans([5, 3, 4, 9]), '3–5, 9')
})

test('a file of any size is written down as it comes, and only what must be small has a limit', async () => {
  const home = mkdtempSync(join(tmpdir(), 'books-')), u = new Uploads(home), flow = (n, head = '') => Readable.from((function* () { if (head) yield Buffer.from(head, 'latin1'); for (let i = 0; i < n; i++) yield Buffer.alloc(1e6, 'a\n') })())
  const big = await u.take('big.txt', flow(60)); assert.equal(statSync(u.find(big.id).file).size, 6e7); const left = readdirSync(u.dir).length
  await assert.rejects(u.take('big.txt', flow(60), 25e6), /25 MB/); await assert.rejects(u.take('p.png', flow(30, '\x89PNG\r\n\x1a\n')), /pictures/); await assert.rejects(u.take('no.txt', flow(0)), /empty/); assert.equal(readdirSync(u.dir).length, left)
  const pages = await new Books(join(home, 'b')).read({ id: 'a'.repeat(32), name: 'big.txt', file: u.find(big.id).file }); assert.ok(pages.length > 15000)
})
