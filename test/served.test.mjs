// Every file the page can ask for is served, by the program itself and by the website for people elsewhere.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { files } from '../relay/page.mjs'
import { looks } from '../public/looks.js'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

test('the website has every file the page imports, and each one exists', () => {
  const seen = new Set(), missing = []
  const follow = at => {
    if (seen.has(at)) return; seen.add(at); if (!files[at]) return missing.push(at); assert.ok(existsSync(join(root, files[at])), files[at]); if (!at.endsWith('.js') || at === '/hl.js') return
    for (const [, from] of readFileSync(join(root, files[at]), 'utf8').matchAll(/(?:^|\n)\s*(?:import|export)[^'"\n]*?from '(\.{1,2}\/[^']+|\/[^']+)'|(?:^|\n)import '(\.[^']+)'/g)) if (from) follow(from.startsWith('/') ? from : posix.join(posix.dirname(at), from))
  }
  for (const at of ['/app.js', '/style.css', ...Object.keys(files).filter(f => f.startsWith('/views/')), ...looks.map(l => `/looks/${l.id}.webp`)]) follow(at)
  assert.deepEqual(missing, []); assert.ok(seen.size > 45, String(seen.size))
})
