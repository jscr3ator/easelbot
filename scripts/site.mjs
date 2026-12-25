#!/usr/bin/env node
// Gathers the files of the website into relay/cloudflare/site, ready to be put online.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { files, pageOf, plain } from '../relay/page.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
export function gather(to) {
  mkdirSync(to, { recursive: true }); for (const [at, from] of Object.entries(files)) { mkdirSync(dirname(join(to, at)), { recursive: true }); cpSync(join(root, from), join(to, at)) }
  // The front page of easelbot.com. A copy without it shows the sign-in page there.
  const front = join(root, 'landing'); if (existsSync(front)) { cpSync(join(front, 'home'), join(to, 'home'), { recursive: true }); cpSync(join(front, 'home.html'), join(to, 'home.html')); cpSync(join(front, 'android.json'), join(to, 'android.json')); const film = join(front, 'film'); if (existsSync(film)) { cpSync(film, join(to, 'film'), { recursive: true }); writeFileSync(join(to, 'film/sizes.json'), JSON.stringify(Object.fromEntries(readdirSync(film).map(f => [f, statSync(join(film, f)).size])))) } }
  // These files go out without starting the program, so their rules are written down here.
  writeFileSync(join(to, '_headers'), `/*\n${Object.entries(plain).map(([k, v]) => `  ${k}: ${v}\n`).join('')}/font.woff2\n  cache-control: max-age=604800\n`)
  writeFileSync(join(to, 'page.html'), pageOf(readFileSync(join(root, 'public/index.html'), 'utf8'))); return to
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) { const to = join(root, 'relay/cloudflare/site'); rmSync(to, { recursive: true, force: true }); gather(to); console.log(`${Object.keys(files).length + 1} files ready`) }
