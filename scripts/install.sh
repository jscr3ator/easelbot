#!/bin/sh
# Puts Easelbot on this computer, for you only. No administrator rights, nothing outside your home folder.
set -eu
from=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
share=${XDG_DATA_HOME:-"$HOME/.local/share"}/easelbot
if ! command -v node >/dev/null 2>&1; then echo "Easelbot needs Node 22 or newer. Get it from nodejs.org, then run this again."; exit 1; fi
v=$(node -p 'process.versions.node.split(".")[0]')
if [ "$v" -lt 22 ]; then echo "Easelbot needs Node 22 or newer, and this computer has $v. Get a newer one from nodejs.org, then run this again."; exit 1; fi
mkdir -p "$share"
rm -rf "$share/app.new"
cp -R "$from/app" "$share/app.new"
touch "$share/app.new/installed"
rm -rf "$share/app.old"
if [ -d "$share/app" ]; then mv "$share/app" "$share/app.old"; fi
mv "$share/app.new" "$share/app"
rm -rf "$share/app.old"
node "$share/app/bin/easelbot.mjs" install >/dev/null
bin="$HOME/.local/bin"; mkdir -p "$bin"
if [ ! -e "$bin/easelbot" ] || [ -L "$bin/easelbot" ]; then ln -sf "$share/app/bin/easelbot.mjs" "$bin/easelbot"; chmod +x "$share/app/bin/easelbot.mjs"; fi
echo "Easelbot is installed. Open it from your app menu. Your projects are kept in $share/data."
