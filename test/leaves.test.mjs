// “Ask first” promises to ask before an AI leaves the project folder. That has to hold for what commands write, too.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { leaves, needsAsking } from '../server/safe.mjs'
const dir = '/home/someone/shop'
test('writing outside the project is asked about, however it is written', () => {
  for (const c of ['echo hi > ../a.txt', 'echo hi >../a', 'echo hi >> $HOME/.bashrc', 'echo hi >> ~/.bashrc', 'echo hi > "${HOME}/x y.txt"', "echo hi > '/etc/x'", 'ls &> ../log', 'ls 2> ../log', 'echo a >| ../b', 'cp a ../b', 'cp -r a b ../../c', 'cp -t ../b a', 'mv ../secret .', 'mv a ../b', 'cat a | tee ../b', 'touch ../x', 'mkdir -p ../../x', 'cd .. && echo hi > x', 'cd /home/someone; touch x', 'X=../out; mkdir $X', 'sed -i s/a/b/ ../a.txt', "sed -i -e 's/a/b/' ~/.zshrc", 'curl -o ../x https://x.y', 'curl --output=../x https://x.y', 'wget -O ~/x https://x.y', 'tar xf a.tar -C ..', 'ln -s a ../b', 'bash -c "echo hi > ../x"', "cd src && sh -c 'touch ../../x'", 'echo $(touch ../x)', 'cat <<EOF > ../x\nhello\nEOF', 'npm test && echo ok > ../done', 'env A=1 touch ../x', 'timeout 5 touch ../x', 'chmod 777 ../x']) assert.ok(needsAsking(c, dir), c)
})
test('ordinary work inside the project is not', () => {
  for (const c of ['echo hi > a.txt', 'npm run build > /dev/null 2>&1', 'node a.js 2>&1 | tail -5', 'cat ../a.txt', 'ls ..', 'cp ../a.png img/a.png', 'cp /usr/share/x.svg .', `cp a ${dir}/b`, 'cd src && echo hi > ../a.txt', 'mkdir -p src/img && touch src/img/a', 'echo hi > /tmp/x', `cp a ${tmpdir()}/b`, 'node -e "const f = a => a > ../b"', "node -e 'x => y > ../z'", 'grep -r "a > ../b" .', 'cat <<EOF > a.html\n<p>a > ../b</p>\ncp a ../b\nEOF', 'sed -n 1,5p ../a', "sed -i 's/a/b/' a.txt", 'for f in *.png; do cp $f out/$f; done', 'git commit -m "moved > ../x"', 'curl -s https://x.y', 'curl -o a.png https://x.y', 'tar xf a.tar', '[ 3 > 2 ] && echo yes', 'npx vite build --outDir dist', 'echo hi # > ../x', 'python3 -m http.server 8000 >server.log 2>&1 &', 'X=out; mkdir $X']) assert.ok(!leaves(c, dir), c)
})
test('a shortcut in the project does not lead out of it', t => {
  const top = mkdtempSync(join(homedir(), '.easelbot-test-')), p = join(top, 'p'); t.after(() => rmSync(top, { recursive: true, force: true })); mkdirSync(p); mkdirSync(join(top, 'other')); symlinkSync(join(top, 'other'), join(p, 'way'), process.platform === 'win32' ? 'junction' : 'dir')
  if (process.platform === 'win32') return; assert.ok(leaves('echo hi > way/x', p)); assert.ok(!leaves('echo hi > x', p))
})
test('Windows paths too', () => {
  const w = 'C:\\Users\\a\\shop'; for (const c of ['echo hi > ..\\x.txt', 'copy a.txt C:\\Users\\a\\Desktop\\a.txt', 'Set-Content ..\\x.txt hi', 'Copy-Item a D:\\b', 'powershell -Command "Set-Content ..\\x hi"', 'cd .. ; New-Item x']) assert.ok(leaves(c, w), c)
  for (const c of ['echo hi > x.txt', 'copy a.txt img\\a.txt', 'Set-Content a.txt hi', 'Set-Content C:\\Users\\a\\shop\\a.txt hi', 'npm test > nul', 'node a.js 2>&1', 'New-Item -ItemType Directory img', 'xcopy /e /y a b']) assert.ok(!leaves(c, w), c)
})
