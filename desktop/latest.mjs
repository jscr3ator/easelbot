// Writes latest.json next to the finished apps: the version, and what each file must look like. Installed apps read it to update themselves.
// Usage: node latest.mjs <folder> <version> [all]. With `all`, every app a release needs has to be there.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const [, , dir, version, all] = process.argv, files = {}, needed = ['Easelbot-Windows.exe', 'Easelbot-Mac-arm64.dmg', 'Easelbot-Mac-x64.dmg', 'Easelbot-Linux.AppImage', 'Easelbot-Linux.deb']
for (const f of readdirSync(dir).filter(f => /^Easelbot-.*\.(exe|dmg|AppImage|deb)$/.test(f))) { const b = readFileSync(join(dir, f)); files[f] = { size: b.length, sha256: createHash('sha256').update(b).digest('hex') } }
if (!Object.keys(files).length) throw new Error('There are no apps in ' + dir); const gone = all ? needed.filter(f => !(files[f]?.size > 2e7)) : []; if (gone.length) throw new Error('Not in the release: ' + gone.join(', '))
 writeFileSync(join(dir, 'latest.json'), JSON.stringify({ version, files }, null, 2)); console.log(version, Object.keys(files).join(', '))
