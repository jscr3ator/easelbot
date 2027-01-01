// One plain picture of what is going on, made from the canvases. Every view draws from this, so they all tell the same story.
import { isSite, neat, picsOf, tell, wayOf, withoutAnswers, withoutStages } from './plain.js'
/** What an AI is called, for people. The page fills this in as soon as it knows the list. */
export const names = { of: () => '' }
const local = c => c.kind === 'page' && !isSite(c), last = b => b?.turns?.at(-1)
/** What kind of thing an agent does with this step: research, read, write, run, check or tool. */
export const doingOf = c => !c ? 'think' : c.kind === 'web' || (c.kind === 'page' && isSite(c)) ? 'research' : c.kind === 'file' ? 'write' : local(c) ? 'check' : c.kind === 'run' ? 'run' : c.kind === 'tool' || c.kind === 'helper' ? 'tool' : 'read'
export const doings = { think: 'Thinking', research: 'Looking things up', read: 'Reading', write: 'Making', run: 'Trying it out', check: 'Checking how it looks', tool: 'Using an app', ask: 'Waiting for you', rest: 'Paused', done: 'Finished', stuck: 'Needs a hand' }
export const shotOf = b => { const f = b?.frames?.at(-1); return f ? f.shot || f.id : null }
/** A page this agent made next to the start page, as it looked when it last opened it. The start page is on the canvas already. */
export const ownPage = b => (b?.turns || []).flatMap(t => t.undone ? [] : t.trail || []).findLast(c => { if (!local(c) || !c.shot) return false; try { return !/^\/(index\.html?)?$/.test(new URL(c.url).pathname) } catch { return false } })
/** The newest picture of what an agent makes: its own page, unless the start page changed after it. */
/** Whether it made a page of its own, opened or not. The start page belongs to everyone, so it does not count. */
export const madePage = b => !!ownPage(b) || (b?.frames || []).some(f => (f.files || []).some(n => /\.html?$/i.test(n) && !/(^|[\\/])index\.html?$/i.test(n)) && !b.turns?.find(t => t.id === f.turn)?.undone)
/** The tool it uses now says more than a picture from before, but never hides a page it made. */
export const toolFirst = (b, last, pic) => !!last && !madePage(b) && ['tool', 'run'].includes(last.card?.kind) && last.at > (pic?.at || 0)
export const madeOf = b => { const p = ownPage(b), f = b?.frames?.at(-1); return p && (!f || p.at > f.at || !f.files?.length) ? p.shot : shotOf(b) }
/** What to show when there is no picture: what the program printed, or else the document it wrote. Never program code: most people here do not read that. */
export const sheetIn = (c, dir) => { const ran = c?.kind === 'run' && (c.screen || c.tried || /^Tried out/.test(tell(c, dir)?.say || '')), t = ran ? Array.isArray(c.screen) && c.screen.length ? c.screen.map(l => typeof l === 'string' ? l : (l || []).map?.(x => x.text ?? x.t ?? x[0] ?? '').join('') ?? '').join('\n') : c.out : c?.kind === 'file' && c.op !== 'read' && /\.(md|txt|csv)$/i.test(c.path || '') ? c.text : ''; const s = typeof t === 'string' ? t.replace(/\u001b\[[\d;?]*[a-zA-Z]/g, '').trim() : ''; return s && s !== '(nothing)' ? { ran, text: s.slice(0, 1600), name: ran ? 'What it prints' : String(c.path || '').split('/').pop() } : null }
export function sheetOf(b) { let file = null; for (const t of turnsOf(b).toReversed()) for (const c of (t.trail || []).toReversed()) { const s = c.state !== 'failed' && sheetIn(c, b.dir); if (s?.ran) return s; file ??= s || null } return file }
export const replyOf = t => withoutAnswers(withoutStages(t?.reply || '')).trim()
export const turnsOf = b => (b?.turns || []).filter(t => !t.gone && !t.undone)
/** Markdown as one plain line. */
const flat = t => neat(String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/\*\*|__|`/g, '').replace(/(^|\s)\*([^*\s][^*]*)\*(?=\W|$)/g, '$1$2').replace(/([^\s.!?:,])[ \t]*\n+(?=\s*\S)/g, '$1. ').replace(/^\s*(#+|[-*]|\d+\.)\s+/gm, '').replace(/([.!?:]) +([-*]|#+|\d+\.) +/g, '$1 ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim())
const said = (w, c) => neat(typeof w === 'string' ? w : (c.state === 'busy' ? w?.doing : w?.say) || w?.say || '')
const brief = t => { t = neat(t).replace(/\s+/g, ' ').trim(); return t.length <= 90 ? t : t.slice(0, 90).replace(/\s+\S*$/, '') + '…' }
const stateOf = (b, h) => h && h.state === 'mix' ? 'work' : h && ['clash', 'failed', 'stopped'].includes(h.state) ? 'stuck' : h && ['in', 'out', 'same', 'left'].includes(h.state) ? 'done' : b?.asks?.length ? 'ask' : b?.status === 'working' || h?.state === 'start' || h?.state === 'join' ? 'work'  : b?.status === 'failed' ? 'stuck' : b?.status === 'stopped' ? 'rest' : b?.turns?.length ? 'done' : 'rest'
/** The agents a helper waits for, because they own a decision it needs. */
export const needsOf = h => h?.state === 'run' ? (h.needs || []).filter(n => !n.idle) : []
export const waitsFor = h => { const l = [...new Set(needsOf(h).map(n => n.name))]; return l.length ? 'Waiting for ' + l.join(' and ') : '' }
function agent(b, name, h, main) {
  const t = last(b), live = b?.live, trail = (b?.turns || []).flatMap(t => t.trail || []), step = live && live.line !== 'Thinking it through' && live.steps?.at(-1)?.card, card = step && trail.find(c => c.id === step), state = stateOf(b, h)
  return { id: h?.id || b.id, board: b?.id || null, main: main?.id || b.id, name, lead: !h, state, doing: state === 'ask' ? 'ask' : state === 'stuck' ? 'stuck' : state === 'work' ? doingOf(card) : state, line: neat(state === 'ask' ? b.asks[0]?.title || 'It has a question for you' : h && h.state === 'join' ? 'Putting its part in the project' : waitsFor(h) || live?.line || (h?.state === 'in' ? 'Its part is in the project' : h?.why) || doings[state] || ''), shot: (card && picsOf(card).at(-1)?.shot) || (h ? madeOf(b) : shotOf(b)), result: h ? madeOf(b) : shotOf(b), parts: ((t && wayOf(t)) || []).map(p => state === 'done' ? { ...p, state: 'done' } : p), task: h?.task || t?.text || '', started: live?.started || h?.at || t?.at || null, ended: h?.when || (b?.status !== 'working' && t?.took ? t.at + t.took : null), model: b?.model?.id || '', ai: (state === 'work' && t?.ai) || h?.ai || names.of(b?.model) || t?.ai || '', helper: h || null }
}
/** Everyone who works on this canvas: the main agent first, then the ones beside it. `boards` is the Map with all canvases. */
export function agentsOf(b, boards) {
  const from = turnsOf(b).findLast(t => t.by?.id !== 'easelbot')?.at || 0; return [agent(b, (b.team || []).length ? 'Main agent' : b.title, null, b), ...(b.team || []).filter(h => h.state !== 'left' && (h.at >= from || (h.when || 0) >= from || ['start', 'run', 'join', 'mix', 'clash', 'failed', 'stopped'].includes(h.state))).map(h => agent(boards.get(h.board), h.name, h, b))]
}
const bare = l => l.replace(/^[\s#>*•-]+|[*`]+/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim(), short = (l, n = 90) => l.length > n ? l.slice(0, n - 1) + '…' : l
/** The first few things an app sent back, short enough for a small card. */
export function gotOf(c) {
  const v = c.view || [], links = v.find(p => p.is === 'links')?.items, doc = v.find(p => p.is === 'doc')?.text || (v.length ? '' : c.out) || ''
  if (c.state !== 'ok') return []; if (links?.length) return links.slice(0, 5).map(l => short(bare(l.title || l.url || '')))
  const found = [...doc.matchAll(/^Repository: (.+)$/gm)].map(m => m[1]); if (found.length) return [...new Set(found)].slice(0, 5)
  return doc.split('\n').filter(l => !/^\s*(```|---+|(Source|URL|License|Path):|https?:)/.test(l)).map(bare).filter(l => l.length > 2).slice(0, 5).map(l => short(l))
}
/** One step as a small card on the canvas: which tool, what it asked, what came back. */
export function stepOf(m) {
  const c = m.card, base = { id: m.id, title: m.title, state: c.state, ask: '', got: [] }
  if (c.kind === 'tool' && c.appName) return { ...base, app: c.appName, title: c.act, ask: short([...(c.ask || [])].filter(([k]) => /quer|question|search|topic|prompt|text/i.test(k)).map(a => a[1])[0] || c.ask?.at(-1)?.[1] || ''), got: gotOf(c) }
  if (c.kind === 'run') return { ...base, sort: 'Terminal', icon: 'term', code: true, ask: short((c.command || '').split('\n').at(-1), 80), got: c.state === 'busy' ? [] : (c.out || '').split('\n').map(l => l.trim()).filter(l => l && !/^(npm notice|Shell cwd|\(Bash completed)/.test(l)).slice(-5).map(l => short(l, 80)) }
  if (c.kind === 'file') return { ...base, sort: 'Files', icon: 'file', ask: (c.path || '').split(/[\\/]/).pop(), got: (c.text || '').split('\n').map(bare).filter(Boolean).slice(c.state === 'busy' ? -5 : 0).slice(0, 5).map(l => short(l)) }
  if (doingOf(c) === 'research') return { ...base, sort: 'Web', icon: 'globe', ask: short(c.query || c.url || '') }
  return { ...base, sort: 'Steps', icon: 'model' }
}
/** Everything that happened, oldest first: what you asked, each step in plain words, each picture and each answer. */
export function momentsOf(b, boards, { helpers = true } = {}) {
  const out = [], put = (x, who, name) => { if (x.at) out.push({ who, name, board: x.board || b.id, ...x }) }
  const read = (c, who, name) => { for (const t of turnsOf(c)) {
    if (who === c.id && t.by?.id !== 'easelbot') put({ id: t.id, at: t.at, kind: 'ask', title: neat(t.text), by: t.by?.name || 'You', turn: t.id, gave: t.gave || [] }, who, name)
    for (const x of t.trail || []) put({ id: x.id, at: x.at, kind: doingOf(x), title: said(tell(x, c.dir), x), shot: picsOf(x).at(-1)?.shot || (x.kind === 'page' ? x.shot : null) || null, pics: picsOf(x), files: x.kind === 'file' ? [x.path] : [], failed: x.state === 'failed', busy: x.state === 'busy', turn: t.id, card: x }, who, name)
    for (const a of t.added || []) put({ id: a.id, at: a.at, kind: 'ask', title: neat(a.text), by: a.by?.name || 'You', turn: t.id, answer: a.answer || '' }, who, name)
    if (replyOf(t) && t.took) put({ id: t.id + '-r', at: t.at + t.took, kind: 'say', title: flat(replyOf(t)), turn: t.id, files: t.files || [] }, who, name)
  }
  for (const f of c.frames || []) for (const p of [...(f.past || []), f]) put({ id: (p.shot || f.id) + '-f', at: p.at, kind: 'result', title: 'How it looked', shot: p.shot || f.id, w: p.w, h: p.h, turn: f.turn, now: p === f }, who, name) }
  read(b, b.id, (b.team || []).length ? 'Main agent' : b.title); if (helpers) for (const h of b.team || []) { const c = boards.get(h.board); if (c && h.state !== 'left') read(c, h.id, h.name) } return out.sort((x, y) => x.at - y.at)
}
/** The work as cards for a board. `col` is next, now, you or done. */
export function tasksOf(b, boards) {
  const out = [], t = last(turnsOf(b).length ? { turns: turnsOf(b) } : b), busy = b.status === 'working', way = t && wayOf(t); if (!t) return out
  if (way) way.forEach((x, i) => out.push({ id: `${t.id}-${i}`, board: b.id, title: x.text, who: 'Main agent', col: x.state === 'done' ? 'done' : x.state === 'now' ? busy ? 'now' : 'done' : busy ? 'next' : 'done', shot: null }))
  else if (busy) out.push({ id: t.id, board: b.id, title: brief(t.text), who: 'Main agent', col: 'now', line: b.live?.line || '', shot: shotOf(b) })
  for (const a of b.asks || []) out.push({ id: a.id, board: b.id, title: a.title || 'It has a question for you', who: 'Main agent', col: 'you', shot: null, open: true })
  for (const a of agentsOf(b, boards).slice(1)) out.push({ id: a.id, board: a.board, title: a.name, who: 'Another agent', col: a.state === 'ask' || a.state === 'stuck' ? 'you' : a.state === 'work' ? 'now' : 'done', line: a.line, shot: a.result, parts: a.parts, open: true })
  for (const n of b.notes || []) out.push({ id: n.id, board: b.id, title: neat(n.text), who: n.by?.name || 'You', note: true, col: ({ queued: 'next', seen: 'now' })[n.status] || 'done', shot: (f => f ? f.shot || f.id : null)((b.frames || []).find(f => f.id === n.frame)) })
  for (const x of turnsOf(b).filter(x => x !== t || (!way && !busy)).filter(x => x.by?.id !== 'easelbot')) out.push({ id: x.id, board: b.id, title: brief(x.text), who: x.by?.name || 'You', col: 'done', shot: (b.frames || []).findLast(f => f.turn === x.id)?.shot || null, at: x.at }); return out
}
/** Every file that was made or changed, with who did it and how often. */
export function filesOf(b, boards) {
  const out = new Map(); for (const m of momentsOf(b, boards)) for (const p of m.kind === 'write' ? m.files : []) { const k = p.replace(/^.*\/copies\/[^/]+\//, '').replace(b.dir + '/', ''), f = out.get(k) || { path: k, name: k.split('/').pop(), folder: k.split('/').slice(0, -1).join('/'), times: 0, who: [], at: 0, steps: [] }; f.times++; f.at = m.at; if (!f.who.includes(m.name)) f.who.push(m.name); f.steps.push(m); out.set(k, f) } return [...out.values()]
}
export const clock = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} sec` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min` }
