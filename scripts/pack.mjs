// Makes the file other people download: easelbot-<version>.tar.gz with install.sh inside. Usage: npm run pack [folder]
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyPackage } from './needed.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), { version, dependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')), out = resolve(process.argv[2] || '.'), tmp = mkdtempSync(join(tmpdir(), 'easelbot-pack-')), name = `easelbot-${version}`, app = join(tmp, name, 'app')
mkdirSync(app, { recursive: true }); mkdirSync(out, { recursive: true })
for (const f of ['bin', 'public', 'server', 'relay', 'docs', 'package.json', 'README.md']) cpSync(join(root, f), join(app, f), { recursive: true, dereference: true, filter: p => !p.endsWith('cloudflare/site') && !(f === 'docs' && p.endsWith('.webp')) }) // never data: no canvases, keys or invites
for (const d of Object.keys(dependencies)) copyPackage(root, app, d)
cpSync(join(root, 'scripts/install.sh'), join(tmp, name, 'install.sh')); chmodSync(join(tmp, name, 'install.sh'), 0o755)
const file = join(out, name + '.tar.gz'), r = spawnSync('tar', ['--owner=0', '--group=0', '--numeric-owner', '-czf', file, '-C', tmp, name], { stdio: 'inherit' }); rmSync(tmp, { recursive: true, force: true }); if (r.status !== 0) process.exit(1)
console.log(`${file}  ${(statSync(file).size / 1e6).toFixed(1)} MB`)
