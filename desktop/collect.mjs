// Puts together what goes into the app: the program itself and nothing private. No canvases, keys or invites.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..'), app = join(here, 'app'), about = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
rmSync(app, { recursive: true, force: true }); mkdirSync(app)
for (const f of ['public', 'server', 'relay', 'docs']) cpSync(join(root, f), join(app, f), { recursive: true, dereference: true, filter: p => !/cloudflare[\\/]site$/.test(p) && !(f === 'docs' && /\.webp$/.test(p)) })
for (const d of Object.keys(about.dependencies)) cpSync(join(root, 'node_modules', d), join(app, 'node_modules', d), { recursive: true, dereference: true })
for (const f of ['main.mjs', 'update.mjs', 'opening.html']) cpSync(join(here, f), join(app, f)); cpSync(join(here, 'build/icon.png'), join(app, 'icon.png')); cpSync(join(root, 'LICENSE'), join(app, 'LICENSE'))
const { name, version, description, site, type, dependencies } = about
writeFileSync(join(app, 'package.json'), JSON.stringify({ name, productName: 'Easelbot', version, description, site, type, main: 'main.mjs', author: 'jscr3ator', homepage: 'https://github.com/jscr3ator/easelbot', dependencies }, null, 2))
console.log('Collected Easelbot ' + version)
