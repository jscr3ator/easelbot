// Which actions reach past the project and into the computer itself. Those are always asked about first.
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
export const needsAsking = (command, dir) => touchesComputer(command) || !!plainCommand(command, dir).risky
