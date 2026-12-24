// An AppImage is one loose file, so nothing puts it in the app menu. Easelbot does that itself: once, and again only when the file has moved.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
const ours = 'X-Easelbot=menu'
/** Quoting as the desktop entry rules ask for it. */
const quoted = p => '"' + p.replace(/["`$\\]/g, '\\$&').replace(/\\/g, '\\\\').replace(/%/g, '%%') + '"'
/** `note` remembers for which file it was done, so an entry the person deletes stays deleted. */
export function addToMenu({ image, icon, note, share = process.env.XDG_DATA_HOME || join(homedir(), '.local/share') }) {
  if (!image || /[\n\r]/.test(image) || (existsSync(note) && readFileSync(note, 'utf8') === image)) return false
  const entry = join(share, 'applications/easelbot.desktop'), picture = join(share, 'icons/hicolor/512x512/apps/easelbot.png')
  if (!existsSync(entry) || readFileSync(entry, 'utf8').includes(ours)) { // someone's own entry is left alone
    for (const f of [entry, picture]) mkdirSync(dirname(f), { recursive: true }); copyFileSync(icon, picture)
    writeFileSync(entry, `[Desktop Entry]\nType=Application\nName=Easelbot\nComment=A visual canvas for the AI you already use\nExec=${quoted(image)}\nTryExec=${image.replace(/\\/g, '\\\\')}\nIcon=${picture}\nTerminal=false\nCategories=Development;\nStartupWMClass=easelbot\n${ours}\n`)
  }
  writeFileSync(note, image); return true
}
