// Git for people who have never used it, and enough of it for people who have. Every call is a fixed program with separate words, never a shell line.
import { execFile } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, delimiter, dirname, join } from 'node:path'
import { inside } from './files.mjs'
import { calm } from './calm.mjs'
const bad = (m, status = 400) => Object.assign(new Error(m), { status })
const run = async (bin, dir, args, { timeout = 20000, input } = {}) => { const quiet = await calm(dir, /^(add|commit|stash|switch|worktree|pull|apply)$/.test(args.find(a => !a.startsWith('-') && !a.includes('=')))); return new Promise((ok, no) => { const c = execFile(bin, args, { cwd: dir, timeout, maxBuffer: 3e7, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GH_PROMPT_DISABLED: '1', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C', ...quiet } }, (e, out, err) => e ? no(Object.assign(new Error((err || e.message).trim()), { missing: e.code === 'ENOENT', out })) : ok(out)); c.stdin?.on('error', () => {}); c.stdin?.end(input) }) }
export const git = (dir, ...a) => run('git', dir, a)
const quiet = p => p.then(x => x.trim(), () => '')
/** An empty .git is no history: some sandboxes leave one behind in shared folders. A file points to the real place. */
const real = g => { try { return statSync(g).isFile() || existsSync(join(g, 'HEAD')) } catch { return false } }
/** Whether a folder, or one above it, keeps a history. Without one nothing can be undone. */
export const tracked = dir => {
  const limits = process.env.GIT_CEILING_DIRECTORIES?.split(delimiter)
  for (let d = dir; ; d = dirname(d)) { if (real(join(d, '.git'))) return true; if (d === dirname(d) || limits?.includes(dirname(d))) return false }
}
/** Whether this is the project's own top folder. Windows can write one folder in several ways, so the real places are compared. */
export const isTop = async dir => { const top = (await git(dir, 'rev-parse', '--show-toplevel')).trim(); return realpathSync.native(dir) === realpathSync.native(top) }
const say = e => { const m = String(e.message); return bad(e.missing ? 'Git is not installed on this computer.' : /filter .* failed/i.test(m) ? 'This project changes its files with a program of its own when they are saved. Do this step in a terminal, so nothing is saved without it.' : /Please tell me who you are|unable to auto-detect email|empty ident/i.test(m) ? 'Git does not know your name yet. Set it once with: git config --global user.name and user.email' : /Authentication failed|could not read Username|Permission denied|403/i.test(m) ? 'The place this project is kept online did not accept your sign-in.' : /rejected|non-fast-forward|fetch first/i.test(m) ? 'There is newer work online. Get it first, then send yours.' : /Not possible to fast-forward|divergent/i.test(m) ? 'You and someone else both changed this. Ask the agent to combine them.' : /would be overwritten/i.test(m) ? 'You have unsaved changes in the way. Save a checkpoint first.' : /does not appear to be a git repository|No configured push destination|no tracking information/i.test(m) ? 'This project is not kept online yet. Ask the agent to put it on GitHub.' : /nothing to commit/i.test(m) ? 'There is nothing new to save.' : m.split('\n').filter(l => !/^hint:/.test(l))[0].slice(0, 200)) }
const nice = f => (...a) => f(...a).catch(e => { throw e.status ? e : say(e) })
const branchName = async (dir, n) => { n = String(n || '').trim().replace(/\s+/g, '-'); if (!n || n.startsWith('-') || n.length > 120) throw bad('That name does not work for a version.'); await git(dir, 'check-ref-format', '--branch', n).catch(() => { throw bad('That name does not work for a version.') }); return n }

export const changes = nice(async dir => {
  if (!tracked(dir)) return { none: true }
  const [raw, branch, all, log, up, remote, gh] = await Promise.all([git(dir, 'status', '--porcelain=v1', '-z', '-uall', '--', '.'), quiet(git(dir, 'branch', '--show-current')), quiet(git(dir, 'branch', '--format=%(refname:short)', '--sort=-committerdate')), quiet(git(dir, 'log', '-20', '--format=%h%x1f%s%x1f%ct')), quiet(git(dir, 'rev-list', '--left-right', '--count', '@{upstream}...HEAD')), quiet(git(dir, 'remote', 'get-url', 'origin')), quiet(run('gh', dir, ['--version']))])
  const top = (await git(dir, 'rev-parse', '--show-prefix')).replace(/\n$/, ''), files = [], parts = raw.split('\0'); for (let i = 0; i < parts.length && files.length < 400; i++) { const x = parts[i]; if (!x) continue; const s = x.slice(0, 2), p = x.slice(3); if (/^R|^C/.test(s)) i++; files.push({ path: top && p.startsWith(top) ? p.slice(top.length) : p, how: s === '??' || s.includes('A') ? 'new' : s.includes('D') ? 'gone' : 'changed' }) }
  const [behind, ahead] = up ? up.split(/\s+/).map(Number) : [0, 0]; return { files, branch, branches: all ? all.split('\n').slice(0, 60) : [], log: log ? log.split('\n').map(l => { const [id, text, at] = l.split('\x1f'); return { id, text, at: at * 1000 } }) : [], ahead: up ? ahead : null, behind, online: remote.replace(/\/\/[^@/]+@/, '//').replace(/^git@([^:]+):/, 'https://$1/').replace(/\.git$/, '') || null, github: !!gh && /github\.com/.test(remote) }
})
export const diff = nice(async (dir, { path, commit }) => {
  if (commit) { if (!/^[0-9a-f]{4,40}$/.test(commit)) throw bad('That checkpoint is gone.', 404); return { text: (await git(dir, 'show', '--format=', '--no-ext-diff', '--no-textconv', '--no-color', commit, '--', '.')).slice(0, 300000) } }
  if (typeof path !== 'string' || path.startsWith('/') || path.split('/').includes('..')) throw bad('That file could not be found.', 404)
  const head = await quiet(git(dir, 'rev-parse', '--verify', '-q', 'HEAD')), t = head && await git(dir, 'diff', '--no-ext-diff', '--no-textconv', '--no-color', 'HEAD', '--', ':(literal)' + path); if (t) return { text: t.slice(0, 300000) }
  const { f } = inside(dir, path); if (statSync(f).size > 1e6) return { text: '', big: true }; const d = readFileSync(f); return d.subarray(0, 8000).includes(0) ? { text: '', big: true } : { text: d.toString('utf8').split('\n').map(l => '+' + l).join('\n').slice(0, 300000) }
})
export const commit = nice(async (dir, { files, message }) => {
  if (typeof message !== 'string' || !message.trim()) throw bad('Say in a few words what changed.'); if (!Array.isArray(files) || !files.length || files.length > 400 || !files.every(f => typeof f === 'string' && !f.startsWith('/') && !f.split('/').includes('..'))) throw bad('Pick at least one file.')
  const at = files.map(f => ':(literal)' + f)
  // Git refuses partial commits during a merge. Staging first would mark conflicts resolved.
  if (!await quiet(git(dir, 'rev-parse', '--verify', '-q', 'MERGE_HEAD'))) await git(dir, 'add', '-A', '--', ...at)
  await git(dir, 'commit', '-q', '-m', message.trim().slice(0, 4000), '--', ...at); return {}
})
export const push = nice(async dir => { await run('git', dir, ['push', '-q', '-u', 'origin', 'HEAD'], { timeout: 90000 }); return {} })
export const pull = nice(async dir => { await run('git', dir, ['pull', '-q', '--ff-only'], { timeout: 90000 }); return {} })
export const branch = nice(async (dir, { name, make }) => { name = await branchName(dir, name); await git(dir, 'switch', '-q', ...(make ? ['-c'] : []), name); return {} })
const gh = (dir, args, o) => run('gh', dir, args, { timeout: 45000, ...o }).catch(e => { throw bad(e.missing ? 'The GitHub program (gh) is not installed.' : /auth login|not logged/i.test(e.message) ? 'Sign in to GitHub first, in a terminal: gh auth login' : e.message.split('\n')[0].slice(0, 200)) })
export const github = nice(async dir => {
  const list = (kind, f) => gh(dir, [kind, 'list', '--limit', '30', '--json', f]).then(JSON.parse), [issues, prs, own] = await Promise.all([list('issue', 'number,title,url,body,labels').catch(e => { if (/disabled issues/i.test(e.message)) return []; throw e }), list('pr', 'number,title,url,headRefName,isDraft,reviewDecision,statusCheckRollup'), quiet(run('gh', dir, ['pr', 'view', '--json', 'number,title,url,state,isDraft,mergeable,statusCheckRollup'], { timeout: 45000 }))])
  const checks = p => { const c = p.statusCheckRollup || [], bad = c.filter(x => /FAILURE|ERROR|TIMED_OUT/.test(x.conclusion || x.state || '')); return { bad: bad.map(x => x.name || x.context).slice(0, 10), wait: c.some(x => /QUEUED|IN_PROGRESS|PENDING/.test(x.status || x.state || '')), n: c.length } }, pr = p => ({ n: p.number, title: p.title, url: p.url, draft: !!p.isDraft, state: p.state || 'OPEN', branch: p.headRefName, ...checks(p) })
  return { issues: issues.map(i => ({ n: i.number, title: i.title, url: i.url, text: String(i.body || '').slice(0, 6000), tags: i.labels.map(l => l.name) })), prs: prs.map(pr), own: own ? pr(JSON.parse(own)) : null }
})
export const openPR = nice(async (dir, { title, text, draft }) => { if (!String(title || '').trim()) throw bad('Give it a title.'); await push(dir); return { url: (await gh(dir, ['pr', 'create', '--title', String(title).slice(0, 250), '--body-file', '-', ...(draft ? ['--draft'] : [])], { input: String(text || '') })).trim().split('\n').pop() } })
export const mergePR = nice(async (dir, { n }) => { if (!Number.isInteger(n)) throw bad('That request is gone.', 404); await gh(dir, ['pr', 'merge', String(n), '--squash']); return {} })

/** A separate copy of a project to try something in. Easelbot's own projects are copied whole; your own repositories get a linked copy on its own branch. */
export const copy = nice(async (dir, to, own, name) => {
  mkdirSync(dirname(to), { recursive: true }); if (own) { cpSync(dir, to, { recursive: true, verbatimSymlinks: true, filter: f => basename(f) !== 'node_modules' }); return null }
  if (!tracked(dir)) throw bad('This folder keeps no history yet, so it can not be copied safely. Turn on undo for it first.'); if (!await isTop(dir)) throw bad('Open the top folder of this project to try things in a copy.')
  const base = (await git(dir, 'rev-parse', '--verify', 'HEAD').catch(() => { throw bad('Save a first checkpoint, then copies work.') })).trim(), now = (await git(dir, 'stash', 'create')).trim(); await git(dir, '-c', 'core.hooksPath=/dev/null', 'worktree', 'add', '-q', '-b', name, to, base); if (now) await git(to, 'stash', 'apply', '-q', now); return { base: now || base, branch: name }
})
/** Brings what changed in a copy back to the original, as ordinary unsaved changes. All or nothing. */
export const bringBack = nice(async (from, to, base) => {
  await git(from, 'add', '-A', '-N'); const patch = await git(from, 'diff', '--binary', '--no-ext-diff', '--no-textconv', '--no-color', base); if (!patch.trim()) throw bad('This copy has no changes to bring back.')
  const args = ['apply', '--whitespace=nowarn']; await run('git', to, [...args, '--check', '-'], { input: patch }).catch(() => { throw bad('The original has changed in the same places since. Nothing was touched. Ask the agent to combine them.') }); await run('git', to, [...args, '-'], { input: patch }); return {}
})
export const dropCopy = nice(async (dir, main, name) => { await git(main, 'worktree', 'remove', '--force', dir); if (/^(easelbot|loupe)\//.test(name || '')) await quiet(git(main, 'branch', '-D', name)); return {} })
/** Starts keeping a history in a folder, so requests there can be undone from now on. */
export const startHistory = nice(async dir => { await git(dir, 'init', '-q'); if (process.platform === 'win32') await git(dir, 'config', 'core.autocrlf', 'false'); return {} }) // files stay exactly as they were written
