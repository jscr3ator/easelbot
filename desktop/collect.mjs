// Puts together what goes into the app: the program itself and nothing private. No canvases, keys or invites.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyPackage } from '../scripts/needed.mjs'
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..'), app = join(here, 'app'), about = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
rmSync(app, { recursive: true, force: true }); mkdirSync(app)
for (const f of ['public', 'server']) cpSync(join(root, f), join(app, f), { recursive: true, dereference: true }); mkdirSync(join(app, 'relay')); for (const f of ['room.mjs', 'count.mjs']) cpSync(join(root, 'relay', f), join(app, 'relay', f)) // the meeting point itself runs elsewhere
for (const d of Object.keys(about.dependencies)) copyPackage(root, app, d)
for (const f of ['main.mjs', 'preload.cjs', 'menu.mjs', 'update.mjs', 'opening.html']) cpSync(join(here, f), join(app, f)); cpSync(join(here, 'build/icon.png'), join(app, 'icon.png')); cpSync(join(root, 'LICENSE'), join(app, 'LICENSE'))
const { name, version, description, site, type, dependencies } = about
writeFileSync(join(app, 'package.json'), JSON.stringify({ name, productName: 'Easelbot', version, description, site, type, main: 'main.mjs', author: 'jscr3ator', homepage: 'https://github.com/jscr3ator/easelbot', dependencies }, null, 2))
console.log('Collected Easelbot ' + version)
