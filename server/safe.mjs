// Which actions reach past the project and into the computer itself. Those are always asked about first.
import { existsSync, realpathSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { posix, win32 } from 'node:path'
import { plainCommand } from '../public/plain.js'
const at = w => new RegExp(`(^|[;&|\\n(]|\\b(?:do|then|xargs|env|time)\\s)\\s*(?:\\w+=\\S+\\s+)*(?:${w})(?=\\s|$)`)
const system = [at('sudo|pkexec|doas|su'), at('(?:pacman|paru|yay)\\s+-(?:S|R|U)\\S*'), at('(?:apt|apt-get|dnf|yum|zypper|apk|snap|flatpak|port|winget|choco|scoop|nix-env)\\s+(?:-\\S+\\s+)*(?:install|add|remove|upgrade|in|-i)'), at('brew\\s+(?:install|upgrade|uninstall|reinstall|tap)'), at('(?:npm|pnpm|yarn|bun)\\s+(?:\\S+\\s+)*?(?:-g|--global|global)'), at('(?:cargo|go|gem|pipx|uv\\s+tool)\\s+install'), /--break-system-packages/, at('(?:systemctl|launchctl|crontab|usermod|chsh|mkfs\\S*|dd|shutdown|reboot)')]
/** Installing for the whole computer, administrator rights, or a Python install outside a project's own environment. */
export function touchesComputer(command = '') {
  const c = String(command).replace(/<<-?\s*['"]?(\w+)['"]?[\s\S]*?(\n\1\b|$)/g, ' ')
  return system.some(r => r.test(c)) || (at('(?:python3?\\s+-m\\s+)?pip3?\\s+install').test(c) && !/venv|activate|--target|VIRTUAL_ENV/.test(c))
}
/** The same, as patterns for OpenCode's own permission rules. */
export const systemRules = ['sudo *', 'pkexec *', 'doas *', 'pacman -S*', 'pacman -R*', 'pacman -U*', 'paru *', 'yay *', 'apt *', 'apt-get *', 'dnf *', 'yum *', 'zypper *', 'apk add*', 'snap install*', 'flatpak install*', 'brew install*', 'brew upgrade*', 'brew uninstall*', 'npm install -g*', 'npm i -g*', 'pnpm add -g*', 'bun add -g*', 'cargo install*', 'go install*', 'gem install*', 'pip install*', 'pip3 install*', 'python -m pip install*', 'python3 -m pip install*', 'git stash', 'git stash push*', 'git stash -*', 'git stash save*', 'git stash drop*', 'git stash clear*', 'git reset --hard*', 'git clean *', 'systemctl *', 'crontab *', 'winget install*', 'choco install*', 'scoop install*', 'reg add*', 'reg delete*', 'setx *', 'schtasks *', 'Set-ExecutionPolicy*', 'bcdedit*', 'diskpart*', 'netsh *', 'iex *', '*| iex*', '*|iex*']
/* ----- does it write outside the project? ----- */
const last = new Set(['cp', 'ln', 'install', 'rsync', 'scp', 'copy', 'xcopy', 'robocopy', 'copy-item', 'cpi']), every = new Set(['mv', 'tee', 'touch', 'mkdir', 'rmdir', 'unlink', 'truncate', 'shred', 'chmod', 'chown', 'move', 'ren', 'md', 'move-item', 'mi', 'new-item', 'ni', 'set-content', 'add-content', 'out-file', 'rename-item', 'tee-object', 'clear-content'])
const places = { curl: ['-o', '--output', '--output-dir'], wget: ['-O', '-P', '--output-document', '--directory-prefix'], tar: ['-C', '--directory'], unzip: ['-d'], cp: ['-t', '--target-directory'], mv: ['-t', '--target-directory'], 'invoke-webrequest': ['-OutFile'], iwr: ['-OutFile'], 'expand-archive': ['-DestinationPath'] }
const before = /^(env|time|nohup|nice|command|builtin|exec|xargs|then|do|else|!|\{)$/, shells = /^(ba|z|da|k)?sh$|^(powershell|pwsh|cmd)$/
/** A command line as a list of commands. Each has its words, and the files its output goes to. Quotes are respected, so “a > b” inside a script is not a file. */
function parts(text, win) {
  const list = []; let c = { words: [], out: [] }, w = null, into = false; const end = () => { if (w !== null) { if (into) c.out.push(w); else c.words.push(w) } w = null; into = false }, over = () => { end(); if (c.words.length || c.out.length) list.push(c); c = { words: [], out: [] } }
  for (let i = 0; i < text.length; i++) {
    const x = text[i]
    if (x === "'") { const e = text.indexOf("'", i + 1), to = e < 0 ? text.length : e; w = (w ?? '') + text.slice(i + 1, to); i = to }
    else if (x === '"') { w ??= ''; for (i++; i < text.length && text[i] !== '"'; i++) w += !win && text[i] === '\\' && /["\\$`]/.test(text[i + 1] || '') ? text[++i] : text[i] }
    else if (x === '\\' && !win) { if (text[++i] !== '\n') w = (w ?? '') + (text[i] ?? '') }
    else if (x === '#' && w === null) { while (i + 1 < text.length && text[i + 1] !== '\n') i++ }
    else if (x === '>') { if (/^(\d+|&)$/.test(w || '')) w = null; end(); while (/[>|]/.test(text[i + 1] || '')) i++; if (text[i + 1] === '&') { i++; if (/[\d-]/.test(text[i + 1] || '')) { while (/[\d-]/.test(text[i + 1] || '')) i++; continue } } into = text[i + 1] !== '(' }
    else if (x === '&' && text[i + 1] === '>') end()
    else if (/[;&|()\n]/.test(x)) over()
    else if (/\s/.test(x)) { if (w !== null) end() }
    else w = (w ?? '') + x
  }
  over(); return list
}
/** Follows links as far as the path exists, so a shortcut inside the project can not lead out of it. */
const real = (path, f) => { let rest = ''; try { while (!existsSync(f)) { const up = path.dirname(f); if (up === f) return path.join(f, rest); rest = path.join(path.basename(f), rest); f = up } return path.join(realpathSync(f), rest) } catch { return path.join(f, rest) } }
/** Whether a command writes to a place outside the project. The folder for temporary files is fine. It reads the command as written: a script can still do more than its name says. */
export function leaves(command, dir, deep = 0) {
  if (!dir || deep > 3) return false; const win = /^[a-z]:[\\/]/i.test(dir), path = win ? win32 : posix, text = String(command || '').replace(/<<-?\s*['"]?(\w+)['"]?([^\n]*)[\s\S]*?(\n\s*\1\b|$)/g, '$2\n'), known = { HOME: homedir(), PWD: null, TMPDIR: tmpdir(), USERPROFILE: homedir(), TEMP: tmpdir(), TMP: tmpdir() }, top = real(path, path.resolve(dir))
  const fine = [top, ...['/tmp', '/var/tmp', '/private/tmp', tmpdir()].flatMap(d => [d, real(path, d)])]; let at = path.resolve(dir)
  const full = p => { p = p.replace(/^~(?=$|[\\/])/, homedir()).replace(/\$env:(\w+)|%(\w+)%|\$\{(\w+)\}|\$(\w+)/gi, (all, ...n) => { const k = n.slice(0, 4).find(Boolean); return k === 'PWD' ? at : known[k] ?? known[k.toUpperCase()] ?? all }); return p }
  const out = p => { p = full(p); if (!p || /^[$`]/.test(p) || /^(\/dev\/(null|std\w+|tty|fd\/\d+)|nul)$/i.test(p)) return false; const f = real(path, path.resolve(at, p)), same = win ? x => x.toLowerCase() : x => x; return !fine.some(d => same(f) === same(d) || same(f).startsWith(same(d.endsWith(path.sep) ? d : d + path.sep))) }
  for (const m of text.matchAll(/\$\(([^()]*)\)|`([^`]*)`/g)) if (leaves(m[1] ?? m[2], dir, deep + 1)) return true
  for (const c of parts(text, win)) {
    if (c.out.some(out)) return true; let w = c.words
    for (let m; w.length && ((m = w[0].match(/^(\w+)=([\s\S]*)$/)) || before.test(w[0])); w = w.slice(1)) if (m) known[m[1]] = full(m[2]); if (w[0] === 'timeout') w = w.slice(2)
    if (!w.length) continue; const name = w[0].split(/[\\/]/).pop().replace(/\.exe$/i, '').toLowerCase(), rest = w.slice(1), flag = win ? /^(-|\/\w+$)/ : /^-/, plain = rest.filter(x => !flag.test(x))
    if (/^(cd|pushd|set-location|sl|chdir)$/.test(name)) { const to = full(plain[0] ?? '~'); if (to && !/^[$`]/.test(to)) at = path.resolve(at, to); continue }
    if (shells.test(name)) { const k = rest.findIndex(x => /^(-\w*c|-command|\/c)$/i.test(x)), inner = k < 0 ? '' : /^(cmd|p)/.test(name) ? rest.slice(k + 1).join(' ') : rest[k + 1]; if (inner && leaves(`cd ${win ? `"${at}"` : `'${at.replaceAll("'", `'\\''`)}'`}\n${inner}`, dir, deep + 1)) return true; continue }
    if (every.has(name) && (/^ch(mod|own)$/.test(name) ? plain.slice(1) : plain).some(out)) return true
    if (last.has(name) && plain.length > 1 && !/^[\w.@-]+:(?![\\/])/.test(plain.at(-1)) && out(plain.at(-1))) return true
    if ((name === 'sed' || name === 'perl') && rest.some(x => /^(-\w*i|--in-place)/.test(x)) && plain.slice(rest.some(x => /^-\w*e$/.test(x)) ? 0 : 1).some(out)) return true
    for (const k of places[name] || []) for (let i = 0; i < rest.length; i++) { const v = rest[i].toLowerCase() === k.toLowerCase() && (k.length > 2 || rest[i] === k) ? rest[i + 1] : k.startsWith('--') && rest[i].startsWith(k + '=') ? rest[i].slice(k.length + 1) : null; if (v && v !== '-' && out(v)) return true }
  }
  return false
}
export const needsAsking = (command, dir) => touchesComputer(command) || !!plainCommand(command, dir).risky || leaves(command, dir)
