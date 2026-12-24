// A problem report the person reads and sends themself. Easelbot never sends it anywhere.
import { homedir, platform, release, userInfo } from 'node:os'
const kept = []
/** Takes out what could say who someone is or let someone in: the home folder, names, keys, addresses and links with secrets. */
export function scrub(t, home = homedir(), name = userInfo().username) {
  t = String(t ?? '').replaceAll(home, '~')
  t = t.replace(/\b(sk|pk|ghp|gho|github_pat|xox[a-z]|AIza|AKIA|key|tok)[-_A-Za-z0-9]{12,}/g, '[key]').replace(/\b(bearer|authorization|password|passwd|secret|token|api[-_ ]?key)(["']?\s*[:=]?\s*)(["']?)[^\s"',;]{4,}/gi, '$1$2$3[hidden]').replace(/\b[A-Za-z0-9+/_-]{32,}={0,2}\b/g, '[hidden]')
  t = t.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').replace(/\/(tmp|run|var|mnt|media|home|Users)\/[^\s"'):,]+/g, m => '…/' + m.split('/').pop()).replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, '$1')
  return name?.length > 2 ? t.replace(new RegExp('\\b' + name.replace(/[^\w]/g, '\\$&') + '\\b', 'gi'), '[me]') : t
}
export function note(...a) { kept.push([new Date().toISOString().slice(0, 16).replace('T', ' '), scrub(a.map(x => x?.stack ? x.stack.split('\n').slice(0, 4).join(' ') : typeof x === 'string' ? x : JSON.stringify(x)).join(' ')).replace(/\s+/g, ' ').trim().slice(0, 400)]); if (kept.length > 40) kept.shift() }
/** Keeps the latest errors, and still prints them. */
export function listen(c = console) { const was = c.error.bind(c); c.error = (...a) => { note(...a); was(...a) } }
/** No requests, answers, file names or pictures: only what went wrong and what it ran on. */
export function report({ version, boards = [], programs = [] }) {
  const bad = boards.filter(b => b.error || b.shotError).sort((a, b) => b.updated - a.updated).slice(0, 8)
  return ['Easelbot problem report', '', `Easelbot ${version}, Node ${process.versions.node}, ${platform()} ${release().split('-')[0]}`, `AI programs: ${programs.filter(p => p.installed).map(p => `${p.name} (${p.signedIn ? 'ready' : p.signedIn === null ? 'not checked' : 'not signed in'})`).join(', ') || 'none'}`, `Canvases: ${boards.length}`, '',
    'What failed on canvases', ...(bad.length ? bad.map(b => { const id = String(b.model?.id || ''), short = id.trim().split(/\s/)[0]; let e = String(b.error || b.shotError); if (id) e = e.replaceAll(id, short); for (const t of b.turns || []) if (t.text?.trim().length > 3) e = e.replaceAll(t.text.trim(), '[request]'); return `- ${b.model?.providerID || '?'} ${short}: ${scrub(e).replace(/\s+/g, ' ').slice(0, 300)}` }) : ['- nothing']), '', 'Latest errors', ...(kept.length ? kept.slice(-15).map(([at, t]) => `- ${at} ${t}`) : ['- none'])].join('\n')
}
