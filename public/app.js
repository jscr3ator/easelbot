import { makeFolders } from './folders.js'
import { makeCanvas } from './canvas.js'
import { el, findKey, icon, rich } from './kit.js'
import { ideasNode, inside, placeOf, show, draftNode, musing } from './cards.js'
import { lineWith, matchOf } from './find.js'
import { continueRequest, buildRequest, fixRequest, everyday, broke, isSite, levelName, madeFiles, picsOf, reasoning, research, story, tell, fileName, wayOf } from './plain.js'
import { runs, isTest, mainOf } from './layout.js'
import { madePage, momentsOf, needsOf, names, ownPage, stepOf, toolFirst } from './now.js'
import { kinds as panelKinds } from './panels.js'
import { levels, makeSetup } from './setup.js'
import { makeFirst } from './first.js'
import { makePeople, face } from './people.js'
import { aiOf, colorsOf, isBusy, lineOf, team } from './team.js'
import { makeViews } from './views.js'
import { makeIdle } from './idle.js'
import { makeWays } from './ways.js'
import { makeTalk } from './talk.js'
import { makeAddons } from './addons.js'
import { change } from './switch.js'
import { makeChanges, patch as patchNode } from './changes.js'
import { makeTerm } from './term.js'
import { face as agentFace, makeCrew, many } from './crew.js'
import { makePicker } from './pick.js'
import { afterwards, arrive, arrived, flip, flow, ghost, glide, grow as unfold, pulse, rise, roll, soft, travel } from './motion.js'
const $ = s => document.querySelector(s), store = localStorage
for (const s of document.querySelectorAll('[data-i]')) s.replaceWith(icon(s.dataset.i))
for (const [id, i] of Object.entries({ 'side-close': 'x', back: 'back', 'view-x': 'x', more: 'more', 'z-out': 'minus', 'z-in': 'plus', send: 'send', plus: 'plus', attach: 'clip', 'in-folder': 'folder', 't-undo': 'undo', 't-redo': 'redo', 't-more': 'more', 'home-menu': 'menu' })) $('#' + id).append(icon(i))
for (const b of document.querySelectorAll('[data-mode]')) b.append(icon({ hand: 'hand', draw: 'pencil', note: 'note', talk: 'talk' }[b.dataset.mode]))

const code1 = location.hash.match(/^#t=([0-9a-f]{48})(?:\.[\w-]{43})?$/)?.[1], handed = location.hash.match(/^#with=(.{40,400})$/)?.[1]; if (code1) store.print = location.hash.split('.')[1] || ''; if (handed) history.replaceState(null, '', '/')
if (code1) {
  history.replaceState(null, '', '/')
  const r = await fetch('/enter', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticket: code1 }) }).catch(() => null)
  if (r?.ok) store.access = (await r.json()).key
} else if (/^#[0-9a-f]{48}$/.test(location.hash)) { store.access = location.hash.slice(1); history.replaceState(null, '', '/') }
const paint = t => { document.documentElement.style.colorScheme = t || '' }; paint(store.theme)
const boards = new Map(), shut = new Set(JSON.parse(store.shut || '[]')); let folders = [], models = [], active = null, open = false
let model = JSON.parse(store.model || 'null'), think = store.think || 'low', mode = store.mode || 'make', dir = '', sending = false, toastTimer, seenAt = JSON.parse(store.seen || '{}')
const toast = (m, undo) => {
  const t = $('#toast'), hide = () => { t.classList.remove('on'); t.replaceChildren() }
  clearTimeout(toastTimer); t.textContent = m; t.classList.add('on')
  if (undo) t.append(el('button', { type: 'button', onclick: () => { hide(); undo() } }, 'Undo'))
  toastTimer = setTimeout(hide, undo ? 10000 : 5000)
}
async function api(method, path, body) {
  const r = await fetch('/api' + path, { method, keepalive: path === '/crew', headers: { authorization: 'Bearer ' + store.access, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) }).catch(() => { throw new Error('Easelbot is closed. Open it from your app menu.') })
  const j = await r.json(); if (!r.ok) throw new Error(j.error); return j
}
const act = (...a) => api(...a).catch(e => { toast(e.message); throw e }), quiet = p => p.catch(() => {})
const cur = () => boards.get(active), patch = (b, p) => quiet(act('PATCH', `/boards/${b.id}`, p))

const changeProject = (b, field, value, notice) => {
  const previous = b[field] ?? false
  quiet(act('PATCH', '/boards/' + b.id, { [field]: value }).then(() => toast(notice, () => patch(b, { [field]: previous }))))
}

/* ---------- small popovers ---------- */
let popDone, popBack
function closePop(back) { const p = $('#pop'); if (p.hidden) return; ghost(p); p.hidden = true; p.className = ''; p.replaceChildren(); const d = popDone; popDone = null; if (popBack?.isConnected) popBack.focus({ preventScroll: true }); popBack = null; d?.(back) }
function pop(at, kids, { cls = '', done, label = 'Menu' } = {}) {
  closePop(); popBack = at.focus ? at : document.activeElement; const p = $('#pop'), r = at.getBoundingClientRect?.() || at; p.className = cls; p.setAttribute('aria-label', label); p.replaceChildren(...kids.filter(Boolean)); p.hidden = false; popDone = done
  const x = r.left ?? r.x, y = r.bottom ?? r.y, up = r.top ?? y; p.style.left = Math.max(12, Math.min(x, innerWidth - p.offsetWidth - 12)) + 'px'
  p.style.top = (y + 6 + p.offsetHeight > innerHeight - 12 ? Math.max(12, up - p.offsetHeight - 8) : y + 6) + 'px'; p.querySelector('textarea,input,[aria-checked=true],button')?.focus({ preventScroll: true }); if (cls !== 'note') unfold(p, r)
}
const item = (i, text, fn, extra = {}) => el('button', { class: 'mi', onclick: () => { closePop(true); fn() }, ...extra }, i ? icon(i) : '', el('span', {}, text), extra.note ? el('small', {}, extra.note) : '')
function ask(at, title, value, button, fn, hint) {
  const inp = el('input', { type: 'text', value, 'aria-label': title }), go = () => { const v = inp.value; closePop(true); fn(v.trim()) }
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') go() }); pop(at, [el('div', { class: 'body' }, el('b', {}, title), hint && el('p', {}, hint), inp, el('div', { class: 'acts' }, el('button', { class: 'btn main', onclick: go }, button)))], { label: title }); inp.select()
}
addEventListener('pointerdown', e => { const p = $('#pop'); if (p.hidden || p.contains(e.target)) return; if (p.className === 'note' && p.querySelector('textarea')?.value.trim()) { e.preventDefault(); e.stopPropagation(); p.classList.remove('nudge'); void p.offsetWidth; p.classList.add('nudge'); p.querySelector('textarea').focus(); return } closePop() }, true) // a note you already wrote is only thrown away with Escape
const trap = (box, e) => { const f = [...box.querySelectorAll('button,a,input,textarea,select')].filter(x => x.offsetParent && !x.disabled), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0)?.focus() } }
addEventListener('keydown', e => {
  if (!$('#pop').hidden) { if (e.key === 'Escape') { e.preventDefault(); return closePop() } if (e.key === 'Tab') return trap($('#pop'), e) }
  if (!$('#sheet').hidden && $('#pop').hidden) { if (e.key === 'Escape') { e.preventDefault(); contestNow = null; picker.isOpen() ? picker.close() : setup.close() } else if (e.key === 'Tab') trap($('#sheet'), e); return }
  if (!$('#look').hidden && scrollLook(e)) return
  if (!$('#look').hidden) { if (e.key === 'Escape') { e.preventDefault(); shutLook() } else if (e.key === 'ArrowLeft') turnLook(-1); else if (e.key === 'ArrowRight') turnLook(1); else if (e.key === 'Tab') { const f = [...$('#look').querySelectorAll('button,a')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus() } return }
  if (e.key === 'Escape') { closePop(); if (['note', 'talk'].includes(canvas.mode)) tool('draw'); if (document.activeElement === $('#q')) { $('#q').value = ''; home(); $('#q').blur() } else if ($('#pop').hidden) shutView() }
  if (!$('#pop').hidden && /^Arrow(Up|Down)$/.test(e.key)) { const m = [...$('#pop').querySelectorAll('.mi,.vm-i')], i = m.indexOf(document.activeElement); if (m.length) { e.preventDefault(); m[(i + (e.key === 'ArrowDown' ? 1 : -1) + m.length) % m.length].focus() } }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && cur() && looks.plain() && $('#view').hidden) { e.preventDefault(); findOnCanvas() }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette() }
  if (document.activeElement === $('#stage') && !e.ctrlKey && !e.metaKey) { if (e.key === '0') canvas.fit(); if (e.key === '+' || e.key === '=') canvas.zoom(1.25); if (e.key === '-') canvas.zoom(.8); const m = { v: 'hand', c: 'draw', n: 'note', m: 'talk' }[e.key.toLowerCase()]; if (m) tool(m) }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && active && !e.target.matches?.('input,textarea')) { e.preventDefault(); undo(!e.shiftKey) }
})

/* ---------- canvas ---------- */
/** Pages are used from this computer only. The same name as Easelbot's own address keeps what a page remembers in one place. */
const atHome = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !window.sealedPanel, near = u => location.hostname === 'localhost' ? String(u).replace(/^http:\/\/127\.0\.0\.1:/, 'http://localhost:') : u
const canvas = makeCanvas({
  stage: $('#stage'), world: $('#world'), onOpen: s => openStep(s), onZoom: k => $('#z-fit').textContent = Math.round(k * 100) + '%',
  onRun: path => play(path), onMove: f => quiet(act('PATCH', `/boards/${active}/frames/${f.id}`, { x: f.x, y: f.y })),
  onLook: (pics, i, title) => gallery(pics, i, title), onUndo: undo, onFile: path => viewFile(path), load: path => api('GET', `/boards/${active}/file?path=${encodeURIComponent(path)}`),
  /** The helpers on this canvas, each with a colour of its own and its newest picture: the page open in its browser, else what it made, else its steps so far. Who is done stays until the last one is, and after that as long as it made a page of its own, until a later request makes something new, so everything can be seen side by side. */
  helpers(b) {
    if (b.helps) return []; const colors = colorsOf(b)
    const team = b.team || [], since = b.turns.filter(t => !t.undone).findLast(t => t.by?.id !== 'easelbot' && (team.some(h => h.turn === t.id) || b.frames.some(f => f.turn === t.id)))?.id, going = team.some(isBusy)
    return team.filter(h => isBusy(h) || (h.batch && h.turn === since && h.state === 'in' && (going || madePage(boards.get(h.board))))).map(h => {
      const c = boards.get(h.board), web = h.state === 'run' && c?.live?.at === 'browser', f = c && cover(c), own = c && ownPage(c), page = web ? c.turns.at(-1)?.trail?.findLast(x => x.kind === 'page' && x.shot) : own && (own.at > (f?.at || 0) || !f?.files?.length) ? own : null, pic = page && (page === own || page.at > (f?.at || 0)) ? page : f
      const steps = c ? momentsOf(c, boards, { helpers: false }).filter(m => m.card && m.title).slice(-30) : [], last = steps.at(-1), tool = !web && toolFirst(c, last, pic)
      return { id: h.id, name: h.name, who: h.who, board: h.board, color: colors.get(h.id), web, done: !isBusy(h), view: c?.view || f?.view || 'desktop', shot: pic && !tool ? pic.shot || pic.id : null, steps: pic && !tool ? [] : steps.map(stepOf), line: lineOf(h, c), ai: aiOf(h, c), needs: needsOf(h) }
    })
  },
  onPart: (id, node) => goTo(id, node), canPart: p => me.role === 'own' && !!p?.board && boards.has(p.board),
  onItem(iid, p) {
    if (watches() || (me.role === 'comment' && !p?.say && p?.done === undefined)) return; const at = `/boards/${active}/items/${iid}`; if (!p) return quiet(act('DELETE', at)); if (!p.use) return quiet(act('PATCH', at, p))
    if (p.shot) give({ shot: p.shot, name: p.name }); else if (p.text.trim()) { text.value = [text.value.trim(), p.text.trim()].filter(Boolean).join('\n'); wrote() } text.focus()
  },
  onPlace: spot => { tool('draw'); quiet(act('POST', `/boards/${active}/items`, { ...spot, text: '' }).then(it => { fresh = it.id; openNote() })) },
  onHand: m => sendLive({ hand: m }), onPoint: at => { if (company) sendLive({ at }) }, onView: () => { if (company) seen() }, onInk: m => { if (company) sendLive({ ink: m }) }, onFree: () => people?.free(), typing: (id, ver, op) => sendLive({ note: { id, ver, op } }), onTalk: (spot, x, y) => comment(spot, x, y),
  onUse: atHome ? again => act('POST', `/boards/${active}/live`, { again: !!again }).then(x => { if (x.ext) return x; const u = near(x.url); if (x.here) return u; window.open(u, '_blank', 'noopener') }).catch(() => null) : null,
  onFollow: s => around(s), onFix: f => submit(fixRequest(f.errors)),
  /** The free space between the bars, the same on the left and right, so the middle of the canvas is the middle of the message box. */
  clear: () => { const s = $('#stage').getBoundingClientRect(), t = $('#top').getBoundingClientRect(), d = $('#dock').getBoundingClientRect(), phone = innerWidth <= 760; const lv = $('#above'), top = $('#live').hidden && $('#team').hidden ? t.bottom + (phone ? 62 : 26) : lv.getBoundingClientRect().bottom + 20; return { top: top - s.top, bottom: Math.min(s.height * .55, s.bottom - d.top + 18), side: phone ? 14 : 70 } },
  onDev: () => quiet(act('POST', `/boards/${active}/dev`).finally(draw)),
  onNote(mark, at, clear) {
    if (talk?.on()) { clear(); canvas.release(); return talk.drawn(mark) }
    const id = active, t = el('textarea', { class: 'note-in', rows: 1, placeholder: 'What should change here?', 'aria-label': 'What should change here?' }); let sent = false
    const go = async () => { const text = t.value.trim(); if (!text || sent) return; sent = true; try { await act('POST', `/boards/${id}/notes`, { ...mark, text, ...mineNow() }); closePop(true); if (!boards.get(id)?.frames.some(f => f.id === mark.frame)) canvas.follow() } catch { sent = false } }
    t.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go() } }); t.addEventListener('input', () => grow(t))
    pop({ left: at.x, bottom: at.y, top: at.top }, [t, el('button', { 'aria-label': 'Send note', onclick: go }, icon('send'))], { cls: 'note', label: 'Note', done: () => { clear(); canvas.release() } })
  },
})
/** In someone else's canvas: their AI or your own, which works on your computer with your account. */
let whose = (() => { try { return JSON.parse(store.whose || 'null') } catch { return null } })()
const mineList = () => [...(me.mine?.models || [])].sort((a, b) => rank(a) - rank(b)), rank = m => /^claude/.test(m.providerID) ? 0 : /^codex/.test(m.providerID) ? 1 : /-(cli|acp)$/.test(m.providerID) ? 2 : /free/i.test(m.name) ? 4 : 3
const myAI = () => { const l = mineList(), d = me.mine?.defaultModel; return whose?.id === 'theirs' && me.role !== 'bring' ? null : l.find(m => m.id === whose?.id && m.providerID === whose.providerID) || (l[0] && rank(l[0]) < 2 && l[0]) || l.find(m => m.id === d?.id && m.providerID === d.providerID) || l[0] || null }
const mineNow = () => { const m = me.mine && myAI(); return m ? { mine: { id: m.id, providerID: m.providerID }, think: whose?.think || 'low' } : {} }
let fresh = null, people = null, seenT = 0
/** Tells the others where I am looking, a few times a second, and once more when I stop. */
const seen = () => { if (seenT) return; seenT = setTimeout(() => { seenT = 0; if (company && active) sendLive({ view: canvas.view }) }, 90) }
/** A comment for the people here. Typing @ and a name tells that person. */
function comment(spot, x, y) {
  tool('hand'); const id = active, t = el('textarea', { class: 'note-in', rows: 1, placeholder: 'Comment for the others', 'aria-label': 'Comment for the others' }), go = async () => { const v = t.value.trim(); if (!v) return; try { await act('POST', `/boards/${id}/items`, { ...spot, talk: v }); closePop(true) } catch {} }, names = people.names()
  t.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go() } }); t.addEventListener('input', () => grow(t))
  pop({ left: x, bottom: y, top: y }, [t, el('button', { 'aria-label': 'Send comment', onclick: go }, icon('send')), names.length > 0 && el('div', { class: 'ats' }, names.map(n => el('button', { type: 'button', class: 'btn slim', onclick: () => { t.value = (t.value + ' @' + n.replace(/\s+/g, '-') + ' ').trimStart(); t.focus() } }, '@' + n.replace(/\s+/g, '-'))))].filter(Boolean), { cls: 'note talk', label: 'Comment' }); t.focus()
}
/** Someone answered in a thread, or used my name. */
function mentioned(was, b) {
  const old = new Set((was?.items || []).flatMap(i => (i.talk || []).map(m => m.id))), my = '@' + String(me.name || '').replace(/\s+/g, '-').toLowerCase(); if (!was) return
  for (const i of b.items || []) for (const m of i.talk || []) if (!old.has(m.id) && m.by?.id !== me.id && (m.text.toLowerCase().split(/[\s,.!?:;]+/).includes(my) || i.talk.some(x => x.by?.id === me.id))) toast(`${m.by?.name || 'Someone'}: ${m.text.slice(0, 80)}`)
}
/** The way back to the agent, and to what was asked before. */
document.addEventListener('openfile', e => { const b = cur(); if (!b) return; let p = decodeURI(String(e.detail)).replace(/^file:\/\//, '').replace(/[?#].*$/, '').replace(/:\d+$/, ''); if (p.startsWith(b.dir + '/')) p = p.slice(b.dir.length + 1); viewFile(p.replace(/^\.\//, '')) })
function around(s) {
  $('#stage').classList.toggle('with', !!(s.on && s.busy)); setTimeout(answer); const b = cur(), f = $('#follow'), p = $('#past'); f.hidden = !b || s.on || (!s.busy && s.near); if (!f.hidden) f.replaceChildren(icon(s.busy ? 'camera' : 'back'), s.busy ? `Follow ${b.by || 'the agent'}` : 'Back to the newest')
  p.hidden = !b || !s.before; if (!p.hidden) { const n = s.before === 1 ? '1 earlier request' : `${s.before} earlier requests`; p.replaceChildren(icon('clock'), el('span', {}, s.past ? 'Hide earlier' : n)); p.setAttribute('aria-pressed', String(!!s.past)); p.title = s.past ? 'Show only the newest request' : `Show ${n}` }
}
$('#follow').onclick = () => canvas.follow(); $('#past').onclick = () => canvas.past(!canvas.state.past)
new ResizeObserver(() => canvas.aim()).observe($('#dock'))
const openNote = () => { const t = fresh && document.querySelector(`[data-item="${fresh}"] textarea`); if (t) { fresh = null; t.focus({ preventScroll: true }) } }
/* ---------- tools ---------- */
const isGuest = () => document.body.classList.contains('guest'), watches = () => document.body.classList.contains('watching')
function tool(m) {
  if (['note', 'talk'].includes(canvas.mode) && $('#toast').textContent.startsWith('Click ')) $('#toast').classList.remove('on')
  if (watches() || (document.body.classList.contains('commenting') && m !== 'talk')) m = 'hand'; canvas.mode = m; for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === m)) }
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => { tool(b.dataset.mode); if (b.dataset.mode === 'note') toast('Click where the note should go.'); if (b.dataset.mode === 'talk') toast('Click what you want to talk about.') }
tool('draw')
const undoable = b => b.status !== 'working' && b.turns.some(t => !t.undone && t.message), redoable = b => b.status !== 'working' && b.turns.some(t => t.undone && !t.gone)
async function undo(back) { const b = cur(); if (isGuest() || !b || !(back ? undoable(b) : redoable(b))) return; try { await act('POST', `/boards/${b.id}/${back ? 'undo' : 'redo'}`); toast(back ? 'Undone, files included. You can bring it back until you send something new.' : 'Brought back.') } catch {} }
$('#t-undo').onclick = () => undo(true); $('#t-redo').onclick = () => undo(false)
$('#t-more').onclick = e => { const b = cur(), at = e.currentTarget, own = me.role === 'own', f = canvas.folded; if (b) pop(at, [!watches() && item('talk', 'Comment', () => $('[data-mode=talk]').click(), { note: 'M' }), !watches() && me.role !== 'comment' && item('image', 'Put a picture here', () => pickFiles(fs => pinPictures(fs), true)), item('search', 'Search this canvas', findOnCanvas), item('fold', f ? 'Open everything' : 'Fold everything', () => { canvas.foldAll(!canvas.folded); toolbar() }), item('rows', 'What is on this canvas', () => showSide(document.body.classList.contains('noside'), true)), own && item('puzzle', 'Add-ons', () => addons.pick($('#t-more'))), own && el('hr'), own && item('branch', 'What changed', () => changes.show()), own && item('term', 'Open a terminal', () => play(null))], { label: 'More tools' }) }
function toolbar() { const b = cur(); if (!b) return; $('#t-undo').disabled = !undoable(b); $('#t-redo').hidden = !redoable(b) }
/* ---------- pictures and files you add ---------- */
async function upload(f) { const r = await fetch('/api/upload?name=' + encodeURIComponent(f.name || 'Pasted picture.png'), { method: 'POST', headers: { authorization: 'Bearer ' + store.access }, body: f }).catch(() => { throw new Error('Easelbot is closed. Open it from your app menu.') }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j }
function pickFiles(then, only) { const p = $('#picker'); p.accept = only ? 'image/*' : ''; p.value = ''; p.onchange = () => then([...p.files]); p.click() }
async function pinPictures(files, spot) { let n = 0; const here = active; for (const f of files.slice(0, 12)) try { const u = await upload(f); const at = spot ? { ...spot, x: spot.x + n * 344 } : active === here ? canvas.room() : { turn: boards.get(here)?.turns.at(-1)?.id, x: 1200, y: n * 340 }, it = await api('POST', `/boards/${here}/items`, { ...at, upload: u.id }); n++; await new Promise(r => setTimeout(r, 160)); if (!spot && active === here) canvas.focus('item:' + it.id) } catch (e) { toast(e.message) } }
const given = {}, gave = () => given[active || ''] ??= []
function give(x) { const g = gave(); if (g.length >= 10) return toast('Ten things at most per message.'); if (!g.some(y => ['shot', 'path', 'skill', 'agent'].some(k => x[k] && y[k] === x[k]))) g.push(x); chips() }
async function giveFiles(files) { const g = gave(); for (const f of files.slice(0, 10)) { const wait = { name: f.name || 'Pasted picture', wait: true }; if (g.length >= 10) return toast('Ten things at most per message.'); g.push(wait); chips(); try { const u = await upload(f); Object.assign(wait, { upload: u.id, name: u.name, shot: u.shot, wait: false }) } catch (e) { if (g.includes(wait)) g.splice(g.indexOf(wait), 1); toast(e.message) } chips() } }
function chips() {
  const g = gave(), box = $('#gave'); box.hidden = !g.length; box.replaceChildren(...g.map(x => el('span', { class: 'gift' + (x.wait ? ' wait' : '') }, x.shot ? el('img', { src: `/shots/${x.shot}.png`, alt: '' }) : icon(x.skill ? 'book' : x.agent ? 'model' : 'file'), el('span', {}, x.name), el('button', { type: 'button', 'aria-label': `Remove ${x.name}`, onclick: () => { g.splice(g.indexOf(x), 1); chips() } }, icon('x'))))); composer()
}
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files')
addEventListener('dragover', e => { if (!hasFiles(e)) return; e.preventDefault(); if (watches() || me.role === 'comment') return; document.body.dataset.drop = !active || e.target.closest?.('#dock') ? 'message' : 'canvas' }); addEventListener('dragleave', e => { if (!e.relatedTarget) delete document.body.dataset.drop })
/** A folder dropped on the start page is the one to work in. Only the downloaded app knows where it is, a browser never says. */
function droppedFolder(f) {
  if (active || me.role !== 'own' || !me.disk) return toast('A folder can’t go into a message. Drop the files in it instead.')
  const path = me.disk === 'native' && window.easelbotPath?.(f); if (!path) { toast('A browser doesn’t say where that folder is. Pick it here.'); return disk.box($('#in-folder')) }
  quiet(act('POST', '/disk', { at: path }).then(d => { if (!d.ok) return toast('Pick a project folder, not your whole home folder.'); dir = d.path; composer(); text.focus() }))
}
addEventListener('drop', e => {
  if (!hasFiles(e)) return; e.preventDefault(); if (watches() || me.role === 'comment') return; const to = document.body.dataset.drop, its = [...e.dataTransfer.items].filter(i => i.kind === 'file').map(i => [i.getAsFile(), i.webkitGetAsEntry?.()?.isDirectory]), fs = its.length ? its.filter(x => !x[1]).map(x => x[0]).filter(Boolean) : [...e.dataTransfer.files], one = its.find(x => x[1]); delete document.body.dataset.drop; if (one) droppedFolder(one[0]); if (!fs.length) return; if (to === 'message') return void giveFiles(fs)
  const pics = fs.filter(f => f.type.startsWith('image/')), rest = fs.filter(f => !pics.includes(f)); if (pics.length) pinPictures(pics, canvas.spotAt(e.clientX, e.clientY)); if (rest.length) giveFiles(rest)
})
addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])]; if (!fs.length || e.target.matches?.('.sticky textarea,.note-in')) return; e.preventDefault(); if (watches() || me.role === 'comment') return; if (active && document.activeElement === $('#stage')) pinPictures(fs.filter(f => f.type.startsWith('image/'))); else giveFiles(fs) })
/* ---------- big pictures ---------- */
let lookAt = null
function gallery(pics, i = 0, title = '') { if (!lookAt) lookBack = document.activeElement; lookAt = { pics: pics.filter(p => p.shot), i, title }; drawLook(true) }
let lookBack; const shutLook = () => { $('#look').hidden = true; lookAt = null; lookBack?.isConnected && lookBack.focus({ preventScroll: true }) }, turnLook = d => { if (lookAt?.pics.length > 1) { lookAt.i = (lookAt.i + d + lookAt.pics.length) % lookAt.pics.length; lookAt.d = d; drawLook() } }
/** A long picture opens at a size you can read and scrolls; a normal one is shown whole. */
function drawLook(first) {
  const { pics, i, title, d = 1 } = lookAt, p = pics[i], box = $('#look'), many = pics.length > 1, img = el('img', { class: 'big', src: `/shots/${p.shot}.png`, alt: p.note || p.name || 'A picture', draggable: false }), pane = el('div', { class: 'pane', tabindex: -1, onclick: e => { if (e.target === e.currentTarget) shutLook() } }, img), size = el('button', { class: 'btn', hidden: true, onclick: () => { lookAt.whole = !lookAt.whole; fit() } })
  img.style.setProperty('--from', first ? '0px' : d * 36 + 'px'); if (first) img.classList.add('pop')
  const fit = () => { if (!img.naturalWidth || !pane.isConnected) return; const w = img.naturalWidth, h = img.naturalHeight, W = pane.clientWidth, H = pane.clientHeight, phone = w <= 900, read = Math.min(W, phone ? Math.min(460, w) : Math.min(w, 1280)), long = h / w * Math.min(W, w) > H * 1.02 && H / h * w < read * .72; size.hidden = !long; size.textContent = lookAt?.whole ? 'Read it' : 'Show all of it'; const tall = long && !lookAt?.whole; box.classList.toggle('tall', tall); img.style.width = tall ? read + 'px' : '' }
  img.addEventListener('load', fit); lookFit = fit; box.hidden = false; box.classList.remove('tall'); box.replaceChildren(el('header', {}, el('span', { class: 'tx' }, el('b', {}, p.name || title || 'Picture'), el('small', {}, [many && `${i + 1} of ${pics.length}`, p.from && `from your “${p.from}” folder`].filter(Boolean).join(', '))), size, el('button', { class: 'btn main', onclick: () => { give({ shot: p.shot, name: p.name || 'A picture' }); shutLook(); text.focus() } }, 'Use in message'), /^https?:/.test(p.url || '') && el('a', { class: 'btn', href: p.url, target: '_blank', rel: 'noreferrer' }, 'Open the original'), el('button', { class: 'ic', id: 'look-x', 'aria-label': 'Close', title: 'Close', onclick: shutLook }, icon('x'))),
    el('div', { class: 'mid' }, many && el('button', { class: 'ic solo', 'aria-label': 'Previous', onclick: () => turnLook(-1) }, icon('left')), pane, many && el('button', { class: 'ic solo', 'aria-label': 'Next', onclick: () => turnLook(1) }, icon('right'))), ...(p.note ? [el('p', {}, p.note)] : []),
    ...(many ? [el('div', { class: 'reel' }, pics.map((x, j) => el('button', { 'aria-label': x.name || `Picture ${j + 1}`, 'aria-current': String(j === i), onclick: () => { lookAt.d = Math.sign(j - i) || 1; lookAt.i = j; drawLook() } }, el('img', { src: `/shots/${x.shot}.png`, alt: '', loading: 'lazy' }))))] : []))
  if (img.complete) fit(); box.querySelector('.reel [aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); if (first) $('#look-x').focus()
}
let lookFit; addEventListener('resize', () => lookFit?.())
function scrollLook(e) { const p = $('#look .pane'), by = { ArrowDown: 90, ArrowUp: -90, PageDown: p?.clientHeight * .9, PageUp: p?.clientHeight * -.9, ' ': p?.clientHeight * (e.shiftKey ? -.9 : .9), Home: -1e7, End: 1e7 }[e.key]; if (!by || (e.key === ' ' && document.activeElement?.matches('#look button,#look a'))) return false; e.preventDefault(); p.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches || Math.abs(by) > 1e6 ? 'instant' : 'smooth' }); return true }
$('#z-in').onclick = () => canvas.zoom(1.25); $('#z-out').onclick = () => canvas.zoom(.8); $('#z-fit').onclick = () => canvas.fit()

/* ---------- projects page ---------- */
const ago = t => { const s = (Date.now() - t) / 1000; return s < 60 ? 'Just now' : s < 3600 ? `${s / 60 | 0} min ago` : s < 86400 ? `${s / 3600 | 0} h ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) }
const unread = b => b.id !== active && b.status !== 'working' && b.updated > (seenAt[b.id] || 0)
const status = b => b.asks.length ? 'Needs your answer' : b.status === 'working' ? b.live?.line || 'Working' : b.status === 'failed' ? 'Ran into a problem' : unread(b) ? 'Ready to look at' : ago(b.updated)
let tab = store.tab || 'all'
const kept = b => { const gone = new Set(b.turns.filter(t => t.undone).map(t => t.id)); return gone.size ? b.frames.filter(f => !gone.has(f.turn)) : b.frames }, newest = b => b.turns.flatMap(t => t.trail || []).findLast(c => c.kind === 'page'), cover = b => kept(b).at(-1) || newest(b) || (s => s && { shot: s })(b.turns.flatMap(t => research(t.trail)).at(-1)?.pics[0]?.shot)
const hitLabel = { asked: 'You asked', answered: 'It answered', note: 'Your note' }
function tile(b, m) {
  const f = cover(b), ran = f ? [] : b.turns.flatMap(t => t.undone ? [] : t.trail || []).filter(c => c.kind === 'run' && c.out?.trim() && c.state === 'ok' && /\.\w+/.test(c.command)), out = (ran.findLast(c => !broke(c)) || ran.at(-1))?.out.replace(/^…\n[^\n]*\n+/, '').slice(0, 700), hot = b.asks.length || b.status === 'working' || unread(b)
  const e = el('article', { 'data-key': b.id, class: 'tile' + (b.asks.length ? ' ask' : hot ? ' busy' : ''), draggable: true }, el('button', { class: 'cover', onclick: e => goTo(b.id, e.currentTarget), 'aria-label': `Open ${b.title}` }, f ? el('img', { src: `/shots/${f.shot || f.id}.png`, alt: '', draggable: false }) : out ? el('pre', { class: 'code term' }, out) : el('p', {}, b.turns[0]?.text || '')),
    el('div', { class: 'under' }, el('button', { onclick: () => select(b.id), tabIndex: -1 }, el('b', {}, b.title), el('small', {}, status(b) + (b.folder && tab === 'all' ? `, in ${folders.find(f => f.id === b.folder)?.name || ''}` : ''))), b.pinned ? icon('pin') : '', el('button', { class: 'ic', 'aria-label': `Options for ${b.title}`, onclick: ev => menu(ev.currentTarget, b) }, icon('more'))),
    m?.where && el('p', { class: 'hit' }, el('i', {}, hitLabel[m.where]), m.before, el('mark', {}, m.match), m.after))
  e.addEventListener('dragstart', ev => { ev.dataTransfer.setData('text/plain', b.id); ev.dataTransfer.effectAllowed = 'move' }); return e
}
let homeSig = ''
/** Anything can be the first message. These only show how wide that is. */
const starts = [['grid', 'Web app', 'A web app where people can '], ['play', 'Game', 'A small browser game about '], ['search', 'Research', 'Find out '], ['phone', 'Phone app', 'An app that works on phones and can be put on the home screen, for '], ['desktop', 'Desktop app', 'A desktop app for this computer that '], ['bolt', 'Bot or script', 'A script that every day '], ['table', 'Spreadsheet', 'A spreadsheet that keeps track of '], ['plug', 'Browser extension', 'A browser extension that '], ['term', 'Backend or API', 'A small backend with an API that ']]
const begin = words => { text.value = words; wrote(); text.focus(); text.setSelectionRange(1e6, 1e6) }
$('#starts').append(el('button', { type: 'button', class: 'start', 'aria-haspopup': 'dialog', onclick: () => picker.show(look) }, icon('globe'), 'Website'), ...starts.slice(0, 3).map(([i, name, words]) => el('button', { type: 'button', class: 'start', onclick: () => begin(words) }, icon(i), name)), el('button', { type: 'button', class: 'start', 'aria-haspopup': 'menu', onclick: e => pop(e.currentTarget, starts.slice(3).map(([i, name, words]) => item(i, name, () => begin(words))), { label: 'More to make' }) }, icon('more'), 'More'))
const first = makeFirst({ box: $('#first'), call: (n, b) => act('POST', '/setup/' + n, b || {}), pick: m => { model = m; store.model = JSON.stringify(m); composer() }, now: () => cur()?.model || model, more: () => setup.show('accounts'), done: () => text.focus(), name: m => nameOf(m), missing: () => me.missing || [], browser: () => me.app?.browser, retry: () => act('POST', '/app', { do: 'browser' }), changed: () => readModels().catch(() => {}) })
const updateB = $('#fresh'), updateTop = $('#fresh-top'), newer = $('#newer'); let restarting = false
const restart = () => { restarting = true; ownNews(); act('POST', '/app', { do: 'install' }).catch(() => {}).finally(() => setTimeout(() => { restarting = false; ownNews() }, 9000)) }; updateB.onclick = updateTop.onclick = restart
/** A new version that is ready, and the browser on its way. */
function ownNews(app) {
  if (app) me.app = app; if (me.app?.unsaved && !app) news({ type: 'unsaved' }); else if (me.app?.damaged?.length && !ownNews.said) { ownNews.said = true; toast('Some data could not be read. Originals kept in ' + me.app.damaged.join(', ')) }
  const u = me.app?.update, own = me.role === 'own' && !me.away, on = own && ['ready', 'page'].includes(u?.state)
  for (const b of [updateB, updateTop]) { b.hidden = !on; b.disabled = restarting; if (on) { b.textContent = u.state === 'page' ? 'Get the update' : restarting ? 'Restarting…' : 'Update'; b.title = u.state === 'ready' ? `Easelbot ${u.version} is ready. It restarts in a few seconds, and your projects stay.` : `Easelbot ${u.version} is out.` } }
  told(); first.redraw(); if (app) setup.fresh(); bigNews()
}
/** What a large new version brings: once, on the start page, and never over something you are doing. */
let newsTold = false
async function bigNews() {
  if (newsTold || !me.app?.news || !noted() || me.away || active || document.hidden || document.body.classList.contains('asking') || text.value.trim() || document.querySelector('dialog[open],#sheet:not([hidden]),#pop:not([hidden])')) return
  newsTold = true; try { const { tellNews } = await import('./news.js'); if ((await act('POST', '/app', { do: 'met' })).first) tellNews({ version: me.app.version, open: () => toAsk() }) } catch {} // another window was first
}
document.addEventListener('visibilitychange', () => bigNews())
/** Says once after every start that there is a new version. “Later” leaves only the button at the top. It never covers a canvas where an AI works. */
let toldSig = ''
function told() {
  const u = me.app?.update, no = me.role !== 'own' || !!me.away || !['getting', 'ready', 'page'].includes(u?.state) || sessionStorage.later === u.version || cur()?.status === 'working'; newer.hidden = no; if (no) { toldSig = ''; return }
  const busy = u.state === 'ready' && [...boards.values()].some(b => b.status === 'working'), sig = JSON.stringify([u.state, u.version, u.percent, busy, restarting]); if (sig === toldSig) return; toldSig = sig
  const say = u.state === 'getting' ? `Getting it for you, ${u.percent || 0}%` : u.state === 'page' ? 'Download it and install it over this one. Your projects stay.' : busy ? 'An AI is still working, and updating stops it. Or press Later: it updates when you close Easelbot.' : 'It restarts in a few seconds. Your projects stay.'
  newer.replaceChildren(el('b', {}, `Easelbot ${u.version} is ${u.state === 'ready' ? 'ready' : 'out'}`), el('p', {}, me.app.auto === false && busy ? 'An AI is still working, and updating stops it.' : say),
    el('div', { class: 'acts' }, u.state !== 'getting' && el('button', { type: 'button', class: 'btn slim main', disabled: restarting, onclick: restart }, u.state === 'page' ? 'Download' : restarting ? 'Restarting…' : 'Update now'), el('button', { type: 'button', class: 'btn slim', onclick: () => { sessionStorage.later = u.version; told() } }, 'Later'), el('a', { href: `https://easelbot.com/updates#${u.version}`, target: '_blank', rel: 'noopener' }, 'What’s new')))
}
/** Canvases of other people, opened on this computer so your own AI can help there. */
let places = null
async function joinedHere() {
  if (me.role !== 'own' || me.away || !atHome) return; try { places = await api('GET', '/joined') } catch { return } const box = $('#joined'); box.hidden = !places.length
  box.replaceChildren(el('h2', {}, 'Shared with you'), ...places.map(p => el('div', { class: 'jn' }, el('button', { type: 'button', class: 'jn-o', onclick: e => enter({ id: p.id }, e.currentTarget) }, icon('people'), el('span', {}, el('b', {}, `${p.owner}’s canvases`), el('small', {}, { watch: 'You can watch', comment: 'You can comment', bring: 'You can use your own AI', ask: 'You can ask the AI, theirs or your own', own: 'Your other computer' }[p.role] || ''))), el('button', { type: 'button', class: 'ic', title: 'Take off this list', 'aria-label': `Take ${p.owner} off this list`, onclick: () => quiet(act('DELETE', '/joined', { id: p.id }).then(joinedHere)) }, icon('x')))))
}
async function enter(what, b) { b.disabled = true; try { const { url } = await act('POST', '/joined', what); location.href = url } catch { b.disabled = false } }
const handedLink = (() => { try { const l = decodeURIComponent(handed || ''); return /^https?:\/\/[^\s]+$/.test(l) ? l : '' } catch { return '' } })()
/** A shared canvas was opened in a browser, and its “Use my own AI” was pressed. */
const takeOver = link => { if (me.role !== 'own' || me.away) return; if (active) select(null); joinMenu($('#home-menu'), link) }
const joinMenu = (at, ready = '') => { const link = el('input', { type: 'text', value: ready, hidden: !!ready, placeholder: 'Paste the link you were sent', 'aria-label': 'Paste the link you were sent', autocomplete: 'off' }), b = el('button', { class: 'btn main' }, 'Open'); pop(at, [el('form', { class: 'body jn-f', onsubmit: x => { x.preventDefault(); enter({ link: link.value }, b) } }, el('b', {}, ready ? 'Open the shared canvas here?' : 'Open someone’s canvas here'), ready && el('p', {}, `It comes from ${ready.split('/')[2]}. Only go on if you just pressed “Use my own AI” there.`), el('p', {}, 'Then you can use your own AI on it. It works on this computer with your account, and only the changes go to them. Your AI may run their project here, so open links only from people you trust.'), link, b)], { label: 'Open a link', cls: 'join' }); (ready ? b : link).focus() }
/** From a browser to your own Easelbot on this computer: the same canvas, with your own AI. A website can not reach the AI on someone's computer, so Easelbot there takes over. */
const handLink = () => { const room = location.pathname.match(/^\/r\/([0-9a-f]{32})$/)?.[1]; if (!room) return store.print && store.access ? `${location.origin}/#k=${store.access}.${store.print}` : ''; try { const p = JSON.parse(store.places || '[]').find(x => x.room === room); return p?.key ? `${location.origin}/r/${room}#${p.print}.k${p.key}` : '' } catch { return '' } }
const canHand = () => me.role !== 'own' && !me.away && !me.mine && (me.role === 'ask' || me.bring) && !!handLink()
function ownAI(at) {
  const small = /Mobi|Android/i.test(navigator.userAgent); pop(at, [el('div', { class: 'body jn-f' }, el('b', {}, 'Use your own AI here'), el('p', {}, small ? 'This works on a computer that has Easelbot. Open your link there.' : 'Your AI sign-in stays on your computer, so a website can’t use it. Your own Easelbot can: it opens this canvas, your AI does the work there, and only the changes go back.'), !small && el('p', {}, 'Easelbot has to be on this computer, and open.'), !small && el('a', { class: 'btn main', id: 'hand', href: 'http://localhost:4747/#with=' + encodeURIComponent(handLink()), target: '_blank', rel: 'noopener', onclick: () => closePop(true) }, 'Open in my Easelbot'))], { label: 'Use your own AI', cls: 'join' })
}
/** The one menu of the first page. */
function mainMenu(at) {
  const own = me.role === 'own' && !me.away, dark = $('html').style.colorScheme ? $('html').style.colorScheme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches, light = () => { store.theme = dark ? 'light' : 'dark'; paint(store.theme); looks.sync() }
  pop(at, me.role !== 'own' ? [item(dark ? 'sun' : 'moon', dark ? 'Light' : 'Dark', light)] : [item('people', 'Agents', () => setup.show('agents')), item('gear', 'Setup', () => setup.show('apps')), item('search', 'Find anything', () => palette(), { note: findKey }), el('hr'), item('phone', 'Use anywhere', () => people.anywhere()), own && item('talk', 'Share', () => people.open()), own && item('out', 'Open a link', () => joinMenu(at)), el('hr'), item(dark ? 'sun' : 'moon', dark ? 'Light' : 'Dark', light), !updateB.hidden && item('down', me.app.update.state === 'ready' ? 'Restart to update' : 'Get the update', restart, { note: me.app.update.version })], { label: 'Menu' })
}
function home() {
  const q = $('#q').value.trim(), all = [...boards.values()].filter(b => !b.helps && !b.mind && !b.addon).sort((a, b) => b.pinned - a.pinned || b.updated - a.updated); if (tab !== 'all' && tab !== 'old' && !folders.some(f => f.id === tab)) tab = 'all'
  const hits = q ? all.map(b => [b, matchOf(b, q)]).filter(([, m]) => m) : all.filter(b => tab === 'old' ? b.archived : !b.archived && (tab === 'all' || b.folder === tab)).map(b => [b, null]), hit = hits.map(([b]) => b)
  const sig = JSON.stringify([q, tab, folders, hits.map(([b, m]) => [b.id, b.title, b.pinned, b.folder, cover(b)?.shot, status(b), m]), all.some(b => b.archived)]); if (sig === homeSig) return; homeSig = sig
  const chip = (id, name) => { const f = folders.find(x => x.id === id), c = el('button', { class: 'chip', 'aria-pressed': String(tab === id && !q), onclick: () => { tab = store.tab = id; $('#q').value = ''; home() } }, name)
    if (f || id === 'all') { c.addEventListener('dragover', e => { e.preventDefault(); c.classList.add('drop') }); c.addEventListener('dragleave', () => c.classList.remove('drop')); c.addEventListener('drop', e => { e.preventDefault(); c.classList.remove('drop'); const b = boards.get(e.dataTransfer.getData('text/plain')); if (b) patch(b, { folder: f ? id : null, archived: false }) }) }
    return c }
  const now = folders.find(f => f.id === tab)
  $('#find').hidden = all.length < 5 && !q; $('#chips').replaceChildren(chip('all', 'Projects'), ...folders.map(f => chip(f.id, f.name)), ...(all.some(b => b.archived) ? [chip('old', 'Archived')] : []), now && !q ? el('button', { class: 'ic', 'aria-label': `Options for ${now.name}`, title: 'Folder options', onclick: e => folderMenu(e.currentTarget, now) }, icon('more')) : '', el('button', { class: 'ic', 'aria-label': 'New folder', title: 'New folder', onclick: e => newFolder(e.currentTarget) }, icon('plus')))
  first.show(!isGuest() && !all.length); { const box = $('#tiles'), empty = !box.children.length; flip(() => box.children, () => box.replaceChildren(...hits.map(([b, m]) => tile(b, m))), { fresh: !empty }); if (empty) arrive(box.children, { wait: 60 }) } $('#none').textContent = hit.length ? '' : q ? 'Nothing matches that.' : now ? 'Drag a project onto this folder to file it here.' : 'Your projects will show up here.'
}
/** Every request is a save point. Pick one, and the files are again as they were right after it. */
function goBack(b) {
  const on = b.turns.filter(t => !t.undone && !t.gone), wasUndone = b.turns.some(t => t.undone && !t.gone), row = (t, i) => { const f = b.frames.findLast(f => f.turn === t.id), last = i === on.length - 1, s = story(t.trail || [], b.dir)
    return el('li', {}, f ? thumb(f.shot || f.id) : glyph(t.shell ? 'term' : 'edit'), el('span', {}, el('b', {}, t.text.trim().split('\n')[0].slice(0, 90)), el('small', {}, `${ago(t.at)}, ${s.length} ${s.length === 1 ? 'step' : 'steps'}`)), last ? el('em', {}, 'You are here') : el('button', { type: 'button', class: 'btn', onclick: async () => { try { await act('POST', `/boards/${b.id}/undo`, { to: t.id }); shutView(); canvas.follow(); toast('Back to that point, files included. You can bring the rest back until you send something new.') } catch {} } }, 'Go back to here')) }
  view('Go back', 'Easelbot saves your project after every request.', [wasUndone && el('div', { class: 'note-b' }, el('span', {}, 'You went back. What came after is still kept.'), el('button', { type: 'button', class: 'btn main', onclick: () => { shutView(); undo(false) } }, 'Bring it back')), el('ol', { class: 'points' }, on.map(row).reverse())].filter(Boolean))
}
/** Shows exactly what a report holds. Easelbot sends nothing, you decide who gets it. */
async function reportIt() {
  let r; try { r = await act('GET', '/report') } catch { return }
  const said = el('textarea', { rows: 3, placeholder: 'What did you do, and what went wrong?', 'aria-label': 'What went wrong' }), whole = () => (said.value.trim() ? 'What happened\n' + said.value.trim() + '\n\n' : '') + r.text
  view('Report a problem', 'Nothing is sent. Copy it to whoever helps you.', [el('div', { class: 'report' }, said, el('p', {}, 'This goes with it. Your requests, files, pictures, name and keys are left out. Have a look before you send it.'), el('pre', { class: 'code' }, r.text), el('div', {}, el('button', { type: 'button', class: 'btn main', onclick: async () => { try { await navigator.clipboard.writeText(whole()); toast('Copied. Paste it in a message.') } catch { toast('Your browser would not copy it. Save it instead.') } } }, 'Copy'), el('button', { type: 'button', class: 'btn', onclick: () => { const a = el('a', { href: URL.createObjectURL(new Blob([whole()], { type: 'text/plain' })), download: 'easelbot-problem.txt' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) } }, 'Save as a file')))])
}
const saveFolders = f => quiet(act('PUT', '/folders', { folders: f }))
const newFolder = (at, then) => ask(at, 'New folder', '', 'Create', async name => { if (!name) return; const id = Math.random().toString(36).slice(2, 10); await saveFolders([...folders, { id, name }]); then?.(id) })
function folderMenu(at, f) { pop(at, [item('edit', 'Rename', () => ask(at, 'Rename folder', f.name, 'Save', n => n && saveFolders(folders.map(x => x.id === f.id ? { ...x, name: n } : x)))), item('trash', 'Remove folder', () => saveFolders(folders.filter(x => x.id !== f.id)), { note: 'Keeps canvases' })]) }
function menu(at, b) {
  const quietly = (path, then) => quiet(act('POST', `/boards/${b.id}/${path}`).then(then)), idle = b.status !== 'working'
  if (isGuest()) return pop(at, [item('down', 'Save the chat', () => saveChat(b))])
  const web = b.id === active && !b.app && b.frames.length && b.frames.at(-1)?.ext === undefined, live = b.id === active && atHome && (b.previewURL || b.liveURL)
  const save = [b.frames.length > 0 && item('globe', 'Save as one page', () => saveOne(b)), item('box', 'Download as ZIP', () => takeAlong(b)), item('down', 'Save the chat', () => saveChat(b))]
  const rest = [
    web && item(b.view === 'phone' ? 'desktop' : 'phone', b.view === 'phone' ? 'Show it as a computer' : 'Show it as a phone', () => patch(b, { view: b.view === 'phone' ? 'desktop' : 'phone' })), b.frames.some(f => f.x !== undefined) && item('grid', 'Tidy up', () => quietly('tidy', () => { select(b.id); canvas.follow() }), { note: 'Lines up moved screens' }), b.frames.length > 0 && item('camera', 'Take a new picture', () => quietly('capture')), item('link', 'Set preview address', () => ask(at, 'Preview address', b.previewURL || '', 'Save', u => patch(b, { previewURL: u || null }), 'Where the running app lives, such as http://localhost:5173. Leave empty to find it automatically.')), el('hr'),
    item('term', 'Open a terminal', () => { if (active !== b.id) select(b.id); play(null) }), item('bolt', 'My buttons', () => { if (active !== b.id) select(b.id); buttons() }), item('folder', 'Open project folder', () => quietly('folder'), { title: b.dir }), item('shield', 'Ask me before…', () => trustMenu(at, b)), idle && b.full >= 50 && item('fold', 'Make room in its memory', () => quietly('compact', () => toast('Shortening what it remembers…')), { note: b.full + '% full' }), el('hr'),
    item('pin', b.pinned ? 'Unpin' : 'Pin to top', () => patch(b, { pinned: !b.pinned })), item('folder', 'Move to folder', () => moveMenu(at, b)), item('box', b.archived ? 'Bring back' : 'Archive', () => changeProject(b, 'archived', !b.archived, b.archived ? 'Back in Projects.' : 'Archived.')), idle && item('trash', 'Delete canvas', () => pop(at, [el('div', { class: 'body' }, el('b', {}, 'Delete this canvas?'), el('p', {}, b.from ? 'The pictures, the chat and this copy of the project are removed for good. The original project stays.' : 'The pictures and chat are removed for good. Your project files stay in ' + b.dir), el('div', { class: 'acts' }, el('button', { class: 'btn bad', onclick: () => { closePop(); quietly('remove', () => toast('Canvas removed.', () => quietly('restore'))) } }, 'Delete'), el('button', { class: 'btn', onclick: () => closePop() }, 'Keep')))])),
  ]
  pop(at, [
    live && item('out', 'Open the app', () => { const u = b.previewURL || b.liveURL; if (/^https?:/.test(u || '')) window.open(near(u), '_blank', 'noopener') }), item('edit', 'Rename', () => ask(at, 'Rename canvas', b.title, 'Save', t => t && t !== b.title && changeProject(b, 'title', t, 'Renamed.'))), idle && item('copy', 'Try another direction', () => { toast('Copying the project…'); quietly('another', async r => { await openProject(r.id); toast('This is a copy. The original stays as it is.') }) }, { note: 'In a copy' }), idle && b.turns.length > 1 && item('undo', 'Go back to…', () => { if (active !== b.id) select(b.id); goBack(boards.get(b.id)) }, { note: 'Any earlier request' }), el('hr'),
    item('down', 'Save or send', () => pop(at, save, { label: 'Save or send' })), item('more', 'More', () => pop(at, rest, { label: 'More' })),
  ])
}
const trustIcons = { careful: 'shield', normal: 'shield', free: 'bolt' }, trustOf = b => (b ? b.trust : store.trust) || 'normal'
/** How much it may do without asking: for this canvas, or for the next new one. */
const trustMenu = (at, b) => pop(at, [...levels.map(([id, t, sub]) => el('button', { class: 'mi two', role: 'menuitemradio', 'data-trust': id, 'aria-checked': String(trustOf(b) === id), onclick: () => { closePop(true); if (b) patch(b, { trust: id }); else { store.trust = id; composer() } } }, icon(trustIcons[id]), el('span', {}, t, el('small', {}, sub)), trustOf(b) === id ? icon('check') : '')), b && trustOf(b) !== trustOf() && el('hr'), b && trustOf(b) !== trustOf() && item('plus', 'Use this for new canvases too', () => { store.trust = trustOf(b); toast('New canvases start like this too.') })], { label: 'How much it may do' })
$('#trust').onclick = e => trustMenu(e.currentTarget, cur())
/** The whole project in one file. */
async function takeAlong(b) {
  toast('Packing the project…'); try { const r = await fetch(`/api/boards/${b.id}/zip`, { headers: { authorization: 'Bearer ' + store.access } }); if (!r.ok) throw new Error((await r.json()).error); const left = Number(r.headers.get('x-left-out')), a = el('a', { href: URL.createObjectURL(await r.blob()), download: b.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) + '.zip' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); toast(left ? `Saved. ${left} ${left === 1 ? 'file' : 'files'} with keys in ${left === 1 ? 'it' : 'them'} stayed out.` : 'Saved to your downloads.') } catch (e) { toast(e.message) }
}
/** The finished page with everything inside, to send to anyone. */
async function saveOne(b) {
  toast('Putting it into one file…'); try {
    const r = await api('GET', `/boards/${b.id}/single`), a = el('a', { href: URL.createObjectURL(new Blob([r.html], { type: 'text/html' })), download: (b.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'page') + '.html' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    const know = [r.pages.length && `It links to other pages that are not inside: ${r.pages.slice(0, 4).join(', ')}.`, r.asks && 'It loads or sends things while it runs. That part may not work without a server.', r.net.length && `It needs the internet for ${r.net.slice(0, 4).join(', ')}.`, r.missing.length && `These could not be found: ${r.missing.slice(0, 4).join(', ')}.`].filter(Boolean)
    know.length ? view('Saved as one file', 'It is in your downloads. Good to know:', [el('ul', { class: 'points' }, know.map(t => el('li', {}, t)))]) : toast('Saved. Anyone can open it with a double click.')
  } catch (e) { toast(e.message) }
}
/** The whole conversation as a file you can keep or send to someone. */
function saveChat(b) {
  const t = [`# ${b.title}`, ...b.turns.filter(t => !t.gone && !t.undone).flatMap(t => [`## You\n\n${t.shell ? '`' + t.text + '`' : t.text}`, ...(t.added || []).map(a => `*While it worked:* ${a.text}`), t.trail?.length && `**What it did**\n\n${story(t.trail, b.dir).map(s => '- ' + s.say).join('\n')}`, t.reply && `## Agent\n\n${t.reply}`]), b.notes.length && `## Notes\n\n${b.notes.map(n => '- ' + n.text).join('\n')}`].filter(Boolean).join('\n\n'), a = el('a', { href: URL.createObjectURL(new Blob([t], { type: 'text/markdown' })), download: b.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) + '.md' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function moveMenu(at, b) { pop(at, [item(null, 'No folder', () => patch(b, { folder: null }), { role: 'menuitemradio', 'aria-checked': String(!b.folder) }), ...folders.map(f => item('folder', f.name, () => patch(b, { folder: f.id }), { role: 'menuitemradio', 'aria-checked': String(b.folder === f.id) })), el('hr'), item('plus', 'New folder', () => newFolder(at, id => patch(b, { folder: id })))]) }
let findTimer; $('#q').addEventListener('input', () => { clearTimeout(findTimer); findTimer = setTimeout(home, 80) })
/* Keyboard: Down from the search box goes to the results, Enter opens the first one, arrows move between results, Up on the top row returns to the search box. */
const covers = () => [...$('#tiles').querySelectorAll('.cover')]
$('#q').addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'Enter') { clearTimeout(findTimer); home() } if (e.key === 'ArrowDown' && covers().length) { e.preventDefault(); covers()[0].focus() } else if (e.key === 'Enter' && $('#q').value.trim() && covers().length) { e.preventDefault(); covers()[0].click() } })
$('#tiles').addEventListener('keydown', e => {
  const c = covers(), i = c.indexOf(e.target); if (i < 0 || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return
  e.preventDefault(); const cols = c.filter(x => x.parentNode.offsetTop === c[0].parentNode.offsetTop).length, j = i + { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key]
  if (j < 0) $('#q').focus(); else c[j]?.focus()
})

function findOnCanvas() {
  const b = cur(), q = el('input', { type: 'search', placeholder: 'Search this canvas', 'aria-label': 'Search this canvas' }), list = el('div', { class: 'long' })
  const rows = [
    ...b.turns.filter(t => !t.gone && !t.undone).reverse().flatMap(t => [
      ['head:' + t.id, t.text], ['col:' + t.id, t.reply], ...(t.added || []).map(a => ['col:' + t.id, a.text]),
      ...t.files.map(path => ['head:' + t.id, path])
    ]),
    ...(b.items || []).map(i => ['item:' + i.id, i.text || i.name || i.panel?.title || i.talk?.map(m => m.text).join(' ')]),
    ...b.notes.map(n => [n.frame, n.text])
  ].filter(([, text]) => text)
  const fill = () => {
    const word = q.value.trim().toLowerCase(), hits = []
    for (const [key, text] of rows) {
      const line = lineWith(text, word)
      if (line) hits.push(item('search', line.before + line.match + line.after, () => canvas.focus(key)))
      if (hits.length === 60) break
    }
    list.replaceChildren(...hits)
    if (!hits.length) list.append(el('p', { class: 'none' }, 'Nothing matches that.'))
  }
  q.oninput = fill; q.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) list.querySelector('button')?.click() }
  fill(); pop($('#t-more'), [el('div', { class: 'body' }, q), list], { label: 'Search this canvas', cls: 'find' })
}

/* ---------- elements panel ---------- */
/** The list of chats is there from the start, the list of things on a canvas only when you ask for it. */
const sideKey = () => store.way === 'chat' ? 'side' : 'things', showSide = (v, keep) => { document.body.classList.toggle('noside', !v); if (keep && innerWidth > 760) store[sideKey()] = v ? '1' : '0' }, sideAsKept = () => showSide(innerWidth > 760 && (store.way === 'chat' ? store.side !== '0' : store.things === '1'))
$('#side-close').onclick = () => showSide(false, true); sideAsKept(); $('#back').onclick = () => goTo(cur()?.helps || null)
let pane = 'things', sideSig = '', openDirs = new Set(), fileTimer
for (const t of document.querySelectorAll('[data-pane]')) t.onclick = () => { pane = t.dataset.pane; sideSig = ''; side() }
const jump = id => { if (innerWidth <= 760) showSide(false); canvas.focus(id) }
const line = (lead, title, sub, fn, hot) => el('button', { class: 'thing' + (hot ? ' busy' : ''), onclick: fn }, lead, el('span', { class: 'tx' }, el('b', {}, title), sub && el('small', {}, sub)))
const thumb = shot => el('img', { class: 'th', src: `/shots/${shot}.png`, alt: '' }), glyph = i => el('span', { class: 'th' }, icon(i))
function side() {
  const b = cur(); if (!b) return; for (const t of document.querySelectorAll('[data-pane]')) t.setAttribute('aria-selected', String(t.dataset.pane === pane))
  const turns = b.turns.filter(t => !t.gone), trail = turns.flatMap(t => t.trail || []), sig = JSON.stringify([b.id, pane, kept(b).map(f => [f.id, f.shot]), turns.map(t => t.files), b.items, trail.map(c => [c.id, c.state, c.times, c.shot]), b.notes, b.live?.at, [...shut]]); if (sig === sideSig) return; const same = sideSig && JSON.parse(sideSig)[0] === b.id; sideSig = sig
  if (pane === 'files') { clearTimeout(fileTimer); fileTimer = setTimeout(files, same ? 400 : 0); return }
  const sec = (key, name, items) => { if (!items.length) return null; const closed = shut.has(key); return el('section', { class: 'sec' }, el('h2', {}, el('button', { 'aria-expanded': String(!closed), onclick: () => { closed ? shut.delete(key) : shut.add(key); store.shut = JSON.stringify([...shut]); side() } }, name, el('small', {}, String(items.length)))), closed ? [] : items) }
  const list = [b.live?.at === 'browser' && sec('live', 'Live now', [line(glyph('globe'), 'Browser', 'Being used right now', () => canvas.follow(), true)]),
    sec('screens', 'Your screens', kept(b).map((f, i) => line(thumb(f.shot || f.id), f.name || (f.view === 'phone' ? `Screen ${i + 1}, phone` : `Screen ${i + 1}`), f.past?.length ? `Redrawn ${f.past.length} ${f.past.length === 1 ? 'time' : 'times'}` : ago(f.at), () => jump(f.id))).reverse()),
    sec('made', 'Files it made', turns.flatMap(t => madeFiles(t.files, true).map(p => line(glyph(/\.(csv|tsv|xls[xm])$/i.test(p) ? 'table' : 'file'), p.split('/').pop(), (w => w[0].toUpperCase() + w.slice(1))(fileName(p)), () => viewFile(p)))).reverse()),
    sec('study', 'Pictures it studied', turns.flatMap(t => research(t.trail)).map(d => line(thumb(d.pics[0].shot), d.title, d.sub, () => jump('board:' + d.id), d.busy && b.status === 'working')).reverse()),
    sec('panels', 'Panels', (b.items || []).filter(x => x.panel).map(x => line(glyph(panelKinds[x.panel.kind][0]), x.panel.title, panelKinds[x.panel.kind][1], () => jump('item:' + x.id))).reverse()),
    sec('yours', 'Things you added', (b.items || []).filter(x => !x.panel).map(x => line(x.shot ? thumb(x.shot) : glyph(x.talk ? 'talk' : 'note'), x.shot ? x.name : x.talk ? x.talk[0].text : x.text.trim().split('\n')[0] || 'Empty note', x.shot ? 'Picture' : x.talk ? 'Comment' : 'Sticky note', () => jump('item:' + x.id))).reverse()),
    sec('notes', 'What you circled', b.notes.map(n => line(glyph('edit'), n.text, (({ queued: 'Waiting', seen: 'Working on it', done: 'Changed', answered: 'Answered' })[n.status] || 'Not finished') + (n.by ? `, by ${n.by.name}` : ''), () => jump(n.after || n.frame), n.status === 'seen')).reverse()),
    sec('page', 'Websites it looked at', trail.filter(isSite).map(c => line(thumb(c.shot), c.title, c.note || placeOf(c.url), () => jump(c.id))).reverse()),
    sec('did', 'What it did', (canvas.state.past ? turns : turns.filter(t => !t.undone).slice(-1)).flatMap(t => story(t.trail, b.dir)).map(s => line(s.pics[0] ? thumb(s.pics.at(-1).shot) : glyph(s.icon), s.say, s.state === 'busy' ? 'Right now' : s.state === 'failed' ? s.got : '', () => openStep(s), s.state === 'busy')).reverse())].filter(Boolean)
  $('#list').replaceChildren(...(list.length ? list : [el('p', { class: 'none' }, 'Everything it makes and does shows up here as it happens.')]))
}
async function files() {
  const id = active, out = [], walk = async (path, deep) => { for (const f of await api('GET', `/boards/${id}/files?path=${encodeURIComponent(path)}`)) { const open = openDirs.has(f.path); out.push(el('button', { class: 'leaf', style: { paddingLeft: 10 + deep * 16 + 'px' }, 'aria-expanded': f.dir ? String(open) : undefined, onclick: () => { if (!f.dir) return viewFile(f.path); open ? openDirs.delete(f.path) : openDirs.add(f.path); files() } }, icon(f.dir ? 'folder' : 'file'), el('span', {}, f.name))); if (f.dir && open && deep < 12) await walk(f.path, deep + 1) } }
  try { await walk('', 0) } catch (e) { out.splice(0, 1 / 0, el('p', { class: 'none' }, e.message)) }
  if (id === active && pane === 'files') $('#list').replaceChildren(...(out.length ? out : [el('p', { class: 'none' }, 'No files yet.')]))
}

/* ---------- viewer ---------- */
let viewDone; const view = (title, sub, kids, done) => { viewDone?.(); viewDone = done; $('#view').classList.toggle('wide', !!done); $('#view').hidden = false; $('#view-t').replaceChildren(el('b', {}, title), el('small', {}, sub)); $('#view-b').replaceChildren(...kids); $('#view-b').scrollTop = 0 }, shutView = () => { if ($('#view').hidden) return; viewDone?.(); viewDone = null; $('#view').hidden = true; $('#view-b').replaceChildren() }
$('#view-x').onclick = shutView
/** How to get an extension into your own Chrome. Only you can do that, so it is four clear steps. */
function intoChrome(b) {
  const rel = kept(b).findLast(f => f.ext !== undefined)?.ext, dir = !rel || rel === '.' ? b.dir : b.dir + '/' + rel, copy = (t, say) => el('button', { type: 'button', class: 'btn slim', onclick: async e => { const n = e.currentTarget; try { await navigator.clipboard.writeText(t); n.textContent = 'Copied' } catch { n.textContent = 'Could not copy' } setTimeout(() => { n.textContent = say }, 1600) } }, say)
  view('Put it in my Chrome', 'Takes about a minute. Also works in Edge and Brave.', [el('ol', { class: 'howto' },
    el('li', {}, el('b', {}, 'Open the extensions page'), el('p', {}, 'Paste this into Chrome’s address bar and press Enter:'), el('code', {}, 'chrome://extensions'), copy('chrome://extensions', 'Copy')),
    el('li', {}, el('b', {}, 'Turn on Developer mode'), el('p', {}, 'It’s the switch at the top right of that page.')),
    el('li', {}, el('b', {}, 'Press “Load unpacked” and pick this folder'), el('code', {}, dir), copy(dir, 'Copy'), atHome && el('button', { type: 'button', class: 'btn slim', onclick: () => quiet(act('POST', `/boards/${b.id}/folder`)) }, 'Show me the folder')),
    el('li', {}, el('b', {}, 'Pin it'), el('p', {}, 'Click the puzzle piece next to the address bar, then the pin.'))),
    el('p', { class: 'calm-note' }, 'When you change it here later, press the round arrow on its card on the extensions page to get the new version.')])
}
async function viewFile(path) {
  try { const f = await act('GET', `/boards/${active}/file?path=${encodeURIComponent(path)}`); view(path.split('/').pop(), f.path, [f.binary ? el('p', {}, 'This kind of file can’t be shown here. Open the project folder to use it.') : show(f, path), !watches() && me.role !== 'comment' && el('div', { class: 'acts pad' }, el('button', { class: 'btn', onclick: () => { give({ path, name: path.split('/').pop() }); shutView(); text.focus() } }, 'Use in message'), !isGuest() && runs(path) && el('button', { class: 'btn', onclick: () => play(path) }, 'Run it')), f.cut && el('p', {}, 'Only the first part of this large file is shown.')].filter(Boolean)) } catch {}
}
const figure = (p, i, all) => el('figure', {}, el('button', { title: 'See it bigger', onclick: () => gallery(all, i) }, el('img', { src: `/shots/${p.shot}.png`, alt: p.note || p.name || 'A picture it looked at', loading: 'lazy' })), p.name && el('figcaption', {}, el('b', {}, p.name), p.note && el('small', {}, p.note)))
function openStep(s) {
  const made = s.cards.find(c => c.kind === 'file' && !c.path.startsWith('..') && /\.\w+$/.test(c.path)), page = s.cards.find(isSite)
  const n = s.cards.length; view(s.say, s.state === 'busy' ? 'Happening right now' : s.sub && s.sub !== s.why ? s.sub : n > 1 ? `Done in ${n} small steps` : '', [(s.said || s.why) && el('p', { class: 'lead' }, s.said || s.why), s.tale?.length > 1 && el('div', { class: 'tale' }, el('h3', {}, 'Step by step'), el('ol', {}, s.tale.map(x => el('li', {}, x)))), s.got && el('p', { class: 'lead got' + (s.bad ? ' bad' : '') }, s.got), s.links?.length > 0 && el('div', { class: 'found' }, s.links.map(l => el('a', { href: l.url, target: '_blank', rel: 'noreferrer' }, el('b', {}, l.title || placeOf(l.url)), el('small', {}, placeOf(l.url))))), s.list?.length > 0 && el('ul', { class: 'did-list' }, s.list.map(x => el('li', {}, x))), s.words && el('div', { class: 'words' }, s.words.map(w => el('span', {}, w))), s.pics.length > 0 && el('div', { class: 'gal' + (s.pics.length > 1 ? ' two' : '') }, s.pics.map(figure)), ...(page ? [el('button', { class: 'btn', onclick: () => { shutView(); jump(page.id) } }, 'Show it on the canvas')] : []),
    s.cards.some(c => c.kind !== 'page') && el('details', { class: 'tech', open: !s.why && !s.pics.length && !s.words && !s.links?.length && !s.list?.length && !page }, el('summary', {}, 'Technical details'), s.cards.filter(c => c.kind !== 'page').flatMap(c => [el('h4', {}, c.kind === 'file' ? c.path : c.kind === 'run' || c.kind === 'look' ? 'Command' : c.title), c.kind === 'look' && c.command ? inside({ ...c, kind: 'run' }) : inside(c)]), made && el('button', { class: 'btn', onclick: () => viewFile(made.path) }, 'See the whole file'))].filter(Boolean))
}
/* ---------- running things yourself ---------- */
let termNow
/** One program you started, with a screen to type into. Only one runs at a time, so starting another one ends it. `over` hears when it is finished or had to make room. */
function program(b, path, own, over) {
  const t = makeTerm({ shell: !path && !own, send: m => sendLive({ term: m }) }), it = {
    node: t.node, text: n => t.text(n), focus: t.focus,
    start() { if (termNow && termNow !== it) termNow.lost(); termNow = it; it.ended = false; t.reset(); t.fit(); const [cols, rows] = t.size; if (!sendLive({ term: { open: true, board: b.id, path, button: own?.id, cols, rows } })) t.out('Easelbot is not connected right now. Try again in a moment.'); t.focus() },
    hear(e) { if (e.out) t.out(e.out); if ('end' in e || e.fail) { t.out(`\r\n\x1b[0m\x1b[2m${e.fail || (e.end ? `It stopped with a problem (code ${e.end}).` : 'It has finished.')}\x1b[0m`); t.end(); it.ended = !!over; over?.(e) } },
    lost() { over?.({ lost: true }) },
    stop() { t.stop(); if (termNow === it) { termNow = null; sendLive({ term: { close: true } }) } } }
  return it
}
const tellRun = (what, said) => { text.value = `I ran ${what}. This is what it showed:\n\n${said}\n\n`; wrote(); text.focus(); text.setSelectionRange(1e6, 1e6) }
/** Starts a program (or one of your buttons, or a plain terminal) and lets you type into it. */
function play(path, own) {
  const b = cur(); if (isGuest() || !b) return; const what = own?.name || path?.split('/').pop() || 'Terminal', p = program(b, path, own)
  const tell = el('button', { class: 'btn', onclick: () => { const said = p.text(40); shutView(); tellRun(what, said) } }, 'Tell the agent about this')
  view(what, path ? 'Type here and press Enter' : own ? own.command : b.dir, [p.node, el('div', { class: 'acts pad' }, tell, el('button', { class: 'btn', onclick: () => p.start() }, 'Start again'))], () => p.stop()); p.start()
}
/** What a view needs to show the real thing instead of a picture of it. Only on the computer Easelbot runs on. */
const casts = new Set(), liveKit = {
  open: (b, how) => api('POST', `/boards/${b.id}/live`, how).then(x => x.url ? { ...x, url: near(x.url) } : x),
  hands: m => sendLive({ hand: m }), casts: f => { casts.add(f); return () => casts.delete(f) }, program, tell: tellRun
}
async function buttons() {
  let l; try { l = (await act('POST', '/setup/buttons', { board: active })).buttons } catch { return } const name = el('input', { type: 'text', placeholder: 'Check everything', 'aria-label': 'Name' }), command = el('input', { type: 'text', placeholder: 'npm test', 'aria-label': 'Command', spellcheck: false })
  view('My buttons', 'Things you run often in this project', [l.length ? el('div', { class: 'set' }, l.map(x => el('div', { class: 'chg' }, el('span', { class: 'tx' }, el('b', {}, x.name), el('small', {}, x.command)), el('button', { class: 'btn slim', onclick: () => play(null, x) }, 'Run'), el('button', { class: 'ic', 'aria-label': `Delete ${x.name}`, title: 'Delete', onclick: () => quiet(act('POST', '/setup/dropButton', { board: active, id: x.id }).then(buttons)) }, icon('trash'))))) : el('p', {}, 'Save a command here once, and run it with one click from then on.'),
    el('form', { class: 'card-f', onsubmit: e => { e.preventDefault(); quiet(act('POST', '/setup/saveButton', { board: active, name: name.value, command: command.value }).then(buttons)) } }, el('label', { class: 'fld' }, 'Name', name), el('label', { class: 'fld' }, 'Command', command), el('div', { class: 'acts' }, el('button', { class: 'btn main' }, 'Add button')))])
}

/* ---------- miniplayer ---------- */
const clock = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s}s` : `${s / 60 | 0}m ${String(s % 60).padStart(2, '0')}s` }
let playSig = ''
const tail = (l, who = cur()?.turns.at(-1)?.who) => [who?.name, cur()?.turns.at(-1)?.ai].filter(Boolean).map(x => x + ', ').join('') + clock(Date.now() - l.started)
/** What it is doing this second, in the big box and in the little player. */
function saying(b) {
  const l = b.live; if (!l) return; const t = $('#thought'), c = $('#clock'), d = $('#draft'), n = $('#now-say'), think = musing(l), w = $('#live-why'), deep = l.thought && !l.said && l.mull?.now, h = $('#live h2'), i = $('#ideas'), head = !b.turns.at(-1)?.stages?.length && deep; if (h && head && h.textContent !== head) { h.textContent = head; h.classList.remove('in'); h.offsetWidth; h.classList.add('in') }
  if (i) { const s = JSON.stringify([l.mull?.on, l.mull?.topics, l.mull?.parts, l.mull?.colors]); if (s !== i.dataset.s) { i.dataset.s = s; i.replaceChildren(...ideasNode(l.mull, b.turns.at(-1)?.text)) } }
  const why = l.draft ? `Writing ${l.draft.lines} ${l.draft.lines === 1 ? 'line' : 'lines'} of it so far` : l.said || (everyday(think) ? think : head ? 'It thinks it through first. The first version follows right after.' : deep ? deep + '.' : 'Deciding what to do next.'); if (w && w.textContent !== why) w.textContent = why; if (t) t.textContent = think; if (c) c.textContent = tail(l)
  if (n) n.textContent = l.draft ? `Writing ${fileName(l.draft.path)}, ${l.draft.lines} ${l.draft.lines === 1 ? 'line' : 'lines'} so far` : l.said || (everyday(think) && /^(I|I[’']m|I[’']ll|Let|Now|Next|First|We) /.test(think) ? think : deep ? deep + '.' : '')
  const drawn = l.draft ? JSON.stringify(l.draft) : ''; if (d && d.drawn !== drawn) { d.drawn = drawn; const slot = d.closest('.slot'); slot?.classList.toggle('writing', !!l.draft); if (l.draft) { d.replaceChildren(...draftNode(l.draft)); const p = d.querySelector('pre'); if (p) p.scrollTop = 1e6 } else d.replaceChildren() }
}
/** Every action of this run, in order, with exactly what it opened. Waiting and thinking in between is left out. */
function liveSteps(b, l, trail) {
  const done = l.steps.map((x, i) => [x, i]).filter(([x, i]) => x.card || (i === l.steps.length - 1) || !/^(Thinking it through|Reading|Working( on your computer)?|Writing the next (part|change)|Making something|Looking something up|Opening a page)$/.test(x.line) && !(x.line === 'Reading the page' && /^Looking for/.test(l.steps[i + 1]?.line)))
  return done.map(([x, i]) => {
    const c = x.card && trail.find(c => c.id === x.card), time = el('time', {}, clock(x.at - l.started)), last = i === l.steps.length - 1; if (!c) return el('li', { class: last ? 'last' : '' }, el('div', { class: 'one' }, el('span', {}, x.line), time))
    const s = story([c], b.dir)[0], sub = x.did || (c.kind === 'page' ? c.title : s.sub && s.sub !== s.why ? s.sub : ''), pics = c.kind === 'page' && c.shot ? [{ shot: c.shot, name: c.title }] : s.pics
    return el('li', { class: last ? 'last' : '' }, el('button', { class: 'one', title: 'See more', onclick: () => openStep(s) }, el('span', {}, c.kind === 'page' ? x.line : x.did && l.steps.findIndex(y => y.card === x.card) < i ? s.say.replace(/^Made/, 'Improved') : last && c.state === 'busy' ? tell(c, b.dir).doing : s.say, sub && el('small', {}, sub), pics.length > 0 && el('span', { class: 'strip' + (pics.length === 1 ? ' one-pic' : '') }, pics.slice(0, 12).map(p => el('img', { src: `/shots/${p.shot}.png`, alt: p.name || '', title: p.name || '', loading: 'lazy' })))), time))
  })
}
/** The newest pictures it looked at, shown without opening the list. */
function peek(b, l, trail) {
  const c = l.steps.map(x => x.card && trail.find(c => c.id === x.card)).findLast(c => c && (c.kind === 'page' ? c.shot : picsOf(c).length)); if (!c) return null
  const s = story([c], b.dir)[0], pics = c.kind === 'page' ? [{ shot: c.shot, name: c.title }] : s.pics
  return el('button', { class: 'peek', title: 'See what it looked at', onclick: () => openStep(s) }, el('small', {}, c.state === 'busy' ? tell(c, b.dir).doing : s.say), el('span', { class: 'strip' }, pics.slice(0, 5).map(p => el('img', { src: `/shots/${p.shot}.png`, alt: p.name || '', title: p.name || '' })), pics.length > 5 && el('i', {}, `+${pics.length - 5}`)))
}
/** The live card: what is being made right now, in a few big words, with the pictures it is looking at and the way so far. */
let liveSig = '', liveOpen = false
/** Whether the line at the top is there. Views and the chat have no room for it, so there it sits above the message box. */
const topLive = b => !!b?.live && b.status === 'working' && !b.turns.at(-1)?.shell && !!looks?.plain() && !ways?.chatting()
function liveCard() {
  const box = $('#live'), b = cur(), t = b?.turns.at(-1), l = b?.live, on = topLive(b); if (box.hidden === on) { box.hidden = !on; liveSig = ''; requestAnimationFrame(() => canvas.aim()); if (on) unfold(box, { x: innerWidth / 2, y: box.getBoundingClientRect().top }) } if (!on) return
  const all = t.stages || [], now = all.at(-1), trail = t.trail || [], of = x => trail.filter(c => (c.at || 0) >= x).flatMap(c => c.kind === 'page' ? (c.shot ? [{ shot: c.shot, name: c.title }] : []) : picsOf(c)), mine = of(now?.at || 0), made = b.frames.filter(f => f.turn === t.id).at(-1), pics = [...new Map([...(mine.length ? mine : of(0)), ...(made ? [{ shot: made.shot || made.id, name: 'How it looks now' }] : [])].map(p => [p.shot, p])).values()], head = now?.text || l.line, s = JSON.stringify([b.id, head, t.who?.id, pics.map(p => p.shot), liveOpen, b.asks.length, t.todo, t.plan, liveOpen && l.steps.map(x => [x.card, trail.find(c => c.id === x.card)?.state])]); saying(b); if (s === liveSig) return
  const was = box.querySelector('h2')?.textContent; liveSig = s; const way = wayOf(t), at = way ? way.findIndex(x => x.state === 'now') : -1, here = at < 0 && way ? Math.min(way.length - 1, way.filter(x => x.state === 'done').length) : at, tall = box.offsetHeight
  box.classList.toggle('open', liveOpen); box.replaceChildren(...[el('div', { class: 'live-m' }, t.who ? agentFace(t.who, 40, b.asks.length ? 'ask' : 'busy') : el('span', { class: 'live-i' }, icon('model')), el('button', { type: 'button', class: 'live-t', 'aria-expanded': String(liveOpen), title: liveOpen ? 'Show less' : 'Show every step', onclick: () => { liveOpen = !liveOpen; liveCard(); requestAnimationFrame(() => canvas.aim()) } }, el('h2', {}, b.asks.length ? 'Waiting for you' : head), el('p', {}, el('span', { id: 'live-clock' }, tail(l, t.who)), el('span', { id: 'live-why' }))),
    pics.length > 0 && el('div', { class: 'live-p' }, pics.slice(-3).map((p, i, x) => el('button', { type: 'button', class: i === x.length - 1 ? 'on' : '', 'aria-label': p.name || 'See this picture', title: p.name || '', onclick: () => gallery(pics, pics.length - x.length + i, now?.text || 'What it looked at') }, el('img', { src: `/shots/${p.shot}.png`, alt: '' })))),
    el('button', { class: 'ic', type: 'button', 'aria-label': 'Stop', title: 'Stop', onclick: () => quiet(act('POST', `/boards/${b.id}/stop`)) }, icon('stop'))),
    way && el('div', { class: 'way', role: 'progressbar', 'aria-label': 'Progress', 'aria-valuemin': 0, 'aria-valuemax': way.length, 'aria-valuenow': way.filter(x => x.state === 'done').length, 'aria-valuetext': `Part ${here + 1} of ${way.length}: ${way[here].text}` }, el('div', { class: 'way-b' }, way.map((x, i) => el('i', { class: x.state === 'done' ? 'done' : i === here ? 'now' : '', title: x.text }))), el('small', {}, el('b', {}, `Part ${here + 1} of ${way.length}`), ` ${way[here].text}`, way[here + 1] && el('span', {}, `Next: ${way[here + 1].text}`))),
    liveOpen && (l.steps.length ? el('ol', { class: 'live-s' }, liveSteps(b, l, b.turns.flatMap(t => t.trail || []))) : el('p', { class: 'live-n' }, 'Every step shows up here.'))].filter(Boolean)); saying(b); { const o = box.querySelector('.live-s'); if (o) o.scrollTop = 1e6 } if (was && was !== box.querySelector('h2').textContent) roll(box.querySelector('h2')); glide(box, tall)
}
/** What you said while it works, whether it was read, and what it answered. */
const quiet2 = new Set(); let heardSig = ''
function said() {
  const box = $('#heard'), b = cur(), a = b?.status === 'working' && b.turns.at(-1)?.added?.at(-1), on = a && !quiet2.has(a.id) && (a.message || a.quick); box.hidden = !on; if (!on) { heardSig = ''; return } const sig = JSON.stringify(a); if (sig === heardSig) return; heardSig = sig
  const state = a.answer === '' ? 'It has read this and carries on.' : 'answer' in a ? '' : a.seen ? 'It has read this. Its answer comes with the next step.' : 'It reads this as soon as the step it is on is finished.'
  box.replaceChildren(el('div', { class: 'tx' }, el('small', {}, `${a.by && a.by.id !== me.id ? a.by.name : 'You'}: ${a.text}`), a.answer ? el('p', {}, a.answer) : a.quick && el('p', {}, a.quick), state && el('small', { class: 'wait' + (a.seen ? ' seen' : '') }, el('i'), state)), el('button', { type: 'button', class: 'ic', title: 'Close', 'aria-label': 'Close', onclick: () => { quiet2.add(a.id); said() } }, icon('x')))
}
/** The website's page also opens computers with an older Easelbot. Before 0.2.5 a message could not wait there: it would be read at once. */
const canQueue = () => { const [a, b, c] = (me.app?.version || '').split('.').map(Number); return me.queue || a > 0 || b > 2 || (b === 2 && c >= 5) }
/** How long it will think about a waiting message: the levels its AI has, and the one it gets. */
function levelFor(b, n) {
  const w = n.more?.who, a = w && w !== 'auto' ? agents.get(w) : agents.guess(n.text, lastWho(b))?.agent, own = levelsOf(a?.model || b.main || b.model)
  return { own, now: reasoning(own, n.think || (a?.model && a.think) || b.think) }
}
function levelMenu(at, b, n) {
  const { own, now } = levelFor(b, n)
  pop(at, [el('p', { class: 'lab' }, 'Thinking, for this message only'), ...own.map(l => el('button', { type: 'button', class: 'mi lvl', role: 'menuitemradio', 'aria-checked': String(l === now), onclick: () => { closePop(true); quiet(act('PATCH', `/boards/${b.id}/queue/${n.id}`, { think: l })) } }, el('span', {}, levelName(l)), icon('check')))], { label: 'Thinking' })
}
/** Messages that wait until it is done. */
let queueSig = ''
function waiting() {
  const box = $('#queue'), b = cur(), l = b?.queue || [], own = me.role === 'own' && !me.mine, sig = JSON.stringify([b?.id, l.map(n => [n.id, me.queue === 'levels' && levelFor(b, n)]), b?.held, b?.status === 'working', own]); box.hidden = !l.length; if (sig === queueSig) return; queueSig = sig
  const go = (m, n, sub = '') => quiet(act(m, `/boards/${b.id}/queue/${n.id}${sub}`)), busy = b?.status === 'working'
  box.replaceChildren(el('small', {}, busy ? 'Up next, when it is done' : b?.held || 'Up next'), ...l.map(n => el('div', { class: 'q-m' }, el('span', { title: n.text }, `${n.by && n.by.id !== me.id ? n.by.name + ': ' : ''}${n.text}`), own && me.queue === 'levels' && (({ own, now }) => own.length > 1 && el('button', { type: 'button', class: 'pick q-l', 'aria-haspopup': 'menu', title: 'How long it thinks about this one', 'aria-label': `Thinking: ${levelName(now)}`, onclick: e => levelMenu(e.currentTarget, b, n) }, levelName(now), icon('chev')))(levelFor(b, n)), own && el('button', { type: 'button', class: 'btn slim', title: busy ? 'It reads this while it works' : 'Start with this one', onclick: () => go('POST', n) }, 'Send now'), own && !n.attached && el('button', { type: 'button', class: 'ic', title: 'Change it', 'aria-label': 'Change it', onclick: async () => { await go('DELETE', n); text.value = [n.text, text.value].filter(Boolean).join('\n'); wrote(); text.focus() } }, icon('edit')), own && el('button', { type: 'button', class: 'ic', title: 'Remove it', 'aria-label': 'Remove it', onclick: () => go('DELETE', n) }, icon('x')))))
}
/** How much of this conversation the AI can still keep in mind. */
const short = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' million' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(n)
function room() {
  const p = $('#room'), b = cur(), on = b && b.full !== undefined && b.full !== null && me.role === 'own' && !me.mine; p.hidden = !on; if (!on) return; const sig = b.full + '|' + b.room?.used; if (p.dataset.sig === sig) return; p.dataset.sig = sig
  p.classList.toggle('high', b.full >= 80); p.style.setProperty('--full', b.full); p.title = `Context used: ${b.full}%${b.room ? `, ${short(b.room.used)} of ${short(b.room.limit)} tokens` : ''}`; p.setAttribute('aria-label', p.title); p.replaceChildren(el('i', { 'aria-hidden': 'true' }), el('b', {}, b.full + '%'))
}
$('#room').onclick = e => {
  const b = cur(); pop(e.currentTarget, [el('div', { class: 'body' }, el('b', {}, `Context used: ${b.full}%`), b.room && el('p', {}, `${short(b.room.used)} of ${short(b.room.limit)} tokens.`), el('p', {}, 'This is how much of your conversation the AI can keep in mind at once. When it gets full, older parts are shortened by themselves. Your files are not touched.'), el('div', { class: 'acts' }, el('button', { type: 'button', class: 'btn', disabled: b.full < 10, onclick: () => { closePop(true); quiet(act('POST', `/boards/${b.id}/compact`).then(() => toast('Shortening what it remembers…'))) } }, 'Shorten it now')))], { label: 'Context used' })
}
function player() {
  liveCard(); said(); waiting()
  const p = $('#player'), b = cur(), top = topLive(b); if (!b || (b.status !== 'working' && !b.asks.length) || (top && !b.asks.length)) { p.hidden = true; playSig = ''; open = false; return }
  const trail = b.turns.flatMap(t => t.trail || []), now = b.live?.line !== 'Thinking it through' && b.live?.steps.at(-1)?.card, card = now && trail.find(c => c.id === now), pic = card && (card.kind === 'page' ? card.shot : picsOf(card).at(-1)?.shot)
  const s = JSON.stringify([b.id, top, b.live && [b.live.line, b.live.steps.length, b.live.started], b.asks, cover(b)?.shot, open, pic, canvas.following, b.turns.at(-1)?.todo, b.live?.steps.filter(x => x.card).map(x => trail.find(c => c.id === x.card)?.state)]); if (s === playSig) return; const a = b.asks[0], existing = playSig && a && JSON.parse(playSig)[3][0]?.id === a.id && p.querySelector(':scope > .ask')
  if (existing && existing.contains(document.activeElement)) return; playSig = s
  const doer = b.turns.at(-1)?.who, wasLine = p.querySelector('.what b')?.textContent, f = cover(b), l = !top && b.live, todo = b.turns.at(-1)?.todo, plan = todo?.length > 1 && todo; if (l && $('#doing')) $('#doing').textContent = l.line
  p.hidden = false; p.replaceChildren(...[existing || a && askBox(b, a), l && el('div', { class: 'run' }), l && el('div', { class: 'bar' }, pic || f ? el('img', { class: 'thumb', src: `/shots/${pic || f.shot || f.id}.png`, alt: '' }) : doer ? '' : el('span', { class: 'thumb' }, icon('model')), doer && agentFace(doer, 34, a ? 'ask' : 'busy'),
    el('button', { class: 'what', 'aria-expanded': String(open), title: 'Show every step', onclick: () => { open = !open; player() } }, el('b', {}, a ? 'Waiting for you' : l.line), el('small', { id: 'now-say' }), plan && el('small', { class: 'plan-s' }, `Step ${Math.min(plan.length, plan.filter(x => x.state === 'done').length + 1)} of ${plan.length}: ${(plan.find(x => x.state === 'now') || plan.find(x => x.state === 'next') || plan.at(-1)).text}`), el('small', { id: 'clock' }, tail(l, doer))),
    el('button', { class: 'ic', 'aria-label': 'Stop', title: 'Stop', onclick: () => quiet(act('POST', `/boards/${b.id}/stop`)) }, icon('stop'))),
    !open && l && !canvas.following && peek(b, l, trail), open && l && el('ol', {}, liveSteps(b, l, trail))].filter(Boolean)); const o = p.querySelector('ol'); if (o) o.scrollTop = 1e6; if (l) saying(b); { const n = p.querySelector('.what b'); if (n && wasLine && n.textContent !== wasLine) roll(n) }
}
setInterval(() => { const l = cur()?.live; if (l) for (const n of [$('#clock'), $('#live-clock')]) if (n) n.textContent = tail(l) }, 1000)
function askBox(b, a) {
  const reply = body => quiet(act('POST', `/boards/${b.id}/asks/${a.id}`, body))
  if (me.role !== 'own') return el('div', { class: 'ask' }, el('b', {}, `Waiting for ${me.owner || 'the owner'}`), el('p', {}, 'The AI asked something that only they can answer.'))
  if (a.kind === 'permission') return el('div', { class: 'ask' }, el('b', {}, ({ bash: 'Can it run this on your computer?', shell: 'Can it run this on your computer?', edit: 'Can it change this?', write: 'Can it make this?', read: 'Can it read this?', external_directory: 'Can it open something outside this project?', webfetch: 'Can it visit this website?', websearch: 'Can it search the web?', program: 'Can it start this program?' })[a.action] || `Can it use “${a.action}”?`), a.message || '', el('code', {}, a.resources.join('\n')), el('div', { class: 'acts' }, el('button', { class: 'btn main', onclick: () => reply({ decision: 'once' }) }, 'Allow once'), el('button', { class: 'btn', onclick: () => reply({ decision: 'always' }) }, 'Always allow'), el('button', { class: 'btn bad', onclick: () => reply({ decision: 'reject' }) }, 'Don’t allow')), el('button', { class: 'full', onclick: () => { const m = boards.get(b.helps) || b; quiet(act('PATCH', `/boards/${m.id}`, { trust: 'free' }).then(() => { toast('Full access is on. Change it next to the message box.'); setTimeout(() => boards.get(b.id)?.asks.some(x => x.id === a.id) && quiet(api('POST', `/boards/${b.id}/asks/${a.id}`, { decision: 'once' })), 1200) }) /* an older Easelbot on the computer leaves the open question */) } }, icon('bolt'), el('span', {}, 'Give full access', el('small', {}, 'It stops asking on this canvas'))))
  const form = el('form', { class: 'ask', onsubmit: e => { e.preventDefault(); const out = {}; for (const f of a.fields) { const v = read[f.key]?.(); if (v !== undefined && v !== '') out[f.key] = v } reply({ answer: out }) } }, el('b', {}, a.title)), read = {}
  for (const f of a.fields.filter(f => !f.hidden)) {
    const name = f.description || f.title || f.key, box = el('div', { class: 'fld' }), many = f.type === 'multiselect'
    if (f.type === 'external') { const safe = /^https?:/.test(f.url); box.append(safe ? el('a', { href: f.url, target: '_blank', rel: 'noreferrer' }, name) : name) }
    else if (f.type === 'boolean') { const c = el('input', { type: 'checkbox', checked: !!f.default }); box.append(el('label', { class: 'opt' }, c, name)); read[f.key] = () => c.checked }
    else if (f.options) {
      box.append(el('span', {}, name), ...f.options.map(o => el('label', { class: 'opt' }, el('input', { type: many ? 'checkbox' : 'radio', name: 'f-' + f.key, value: o.value ?? o.label, checked: many ? (f.default || []).includes(o.value) : f.default === o.value }), el('span', {}, o.label ?? o.value, o.description && el('small', {}, o.description))))); const other = f.custom !== false && el('input', { placeholder: f.options.length ? 'Something else' : 'Your answer', 'aria-label': `${name}, your own answer` }); if (other) box.append(other)
      read[f.key] = () => { const v = [...box.querySelectorAll('input:checked')].map(i => i.value), o = other && other.value.trim(); return many ? [...v, ...(o ? [o] : [])] : o || v[0] }
    } else { const n = /number|integer/.test(f.type), i = el('input', { type: n ? 'number' : 'text', value: f.default ?? '', placeholder: f.placeholder || '', required: !!f.required, 'aria-label': name }); box.append(name, i); read[f.key] = () => n ? i.value === '' ? undefined : Number(i.value) : i.value }
    form.append(box)
  }
  form.append(el('div', { class: 'acts' }, el('button', { class: 'btn main' }, 'Send answer'), el('button', { type: 'button', class: 'btn', onclick: () => reply({ cancel: true }) }, 'Skip'))); return form
}

/* ---------- composer ---------- */
const text = $('#text'), grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px' }, drafts = (() => { try { return JSON.parse(sessionStorage.drafts || '{}') } catch { return {} } })()
let versus = [], goalOn = false, past = -1
const makers = { opencode: 'OpenCode', openai: 'OpenAI', anthropic: 'Anthropic', google: 'Google', 'github-copilot': 'GitHub Copilot', ollama: 'On this computer' }, from = m => m.from || makers[m.providerID] || m.providerID.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase())
const nameOf = m => models.find(x => x.id === m?.id && x.providerID === m?.providerID)?.name || m?.id || 'Choose a model'
names.of = m => m?.id && models.length ? nameOf(m) : ''
const levelsOf = m => models.find(x => x.id === m?.id && x.providerID === m?.providerID)?.levels || []
$('#whose').onclick = e => {
  if (!me.mine) return pop(e.currentTarget, [item('people', `${me.owner || 'Their'}’s AI`, () => {}, { note: 'Used now' }), item('model', 'Use my own AI', () => ownAI($('#whose')))], { label: 'Whose AI' })
  const at = e.currentTarget, set = w => { whose = { ...w, think: whose?.think || 'low' }; store.whose = JSON.stringify(whose); closePop(true); composer(); text.focus() }, now = myAI(), list = el('div', { class: 'long' }), q = el('input', { type: 'text', placeholder: 'Search your models', 'aria-label': 'Search your models' })
  const one = (m, a, sub, on) => el('button', { class: 'mi' + (sub ? ' two' : ''), role: 'menuitemradio', 'aria-checked': String(on), onclick: () => set(m) }, icon(m.id === 'theirs' ? 'people' : 'model'), el('span', {}, a, sub && el('small', {}, sub)))
  const fill = () => { const w = q.value.trim().toLowerCase(), hit = mineList().filter(m => `${m.name} ${from(m)} ${m.id}`.toLowerCase().includes(w)); list.replaceChildren(...(w ? [] : [me.role !== 'bring' && one({ id: 'theirs' }, `${me.owner || 'Their'}’s AI`, 'Works on their computer, with their account', !now), el('div', { class: 'mi-h' }, 'Your own AI, on this computer')].filter(Boolean)), ...hit.slice(0, w ? 60 : 12).map(m => one({ id: m.id, providerID: m.providerID }, m.name, '', now?.id === m.id && now.providerID === m.providerID)), ...(!hit.length ? [el('p', { class: 'none' }, w ? 'Nothing matches that.' : 'No AI is set up on this computer yet.')] : [])) }
  q.oninput = fill; fill(); pop(at, [el('div', { class: 'body' }, q), list], { label: 'Whose AI', cls: 'models' }); q.focus()
}
const agents = makeCrew({ store, act, toast, nameOf: m => nameOf(m), levelsOf: m => levelsOf(m), levelName, chooseModel: (at, o) => modelMenu(at, o) })
const lastWho = b => b?.turns.findLast(t => t.who)?.who.id
/** Small tags for everything that is not the normal way, each with an x. Nothing here means: nothing special. */
function options() {
  const b = cur(), box = $('#opts'), planning = (b ? b.mode : mode) === 'plan', tags = [aimed && ['pencil', aimed.label, 'Your message is about this. Click the x to talk about the whole page', () => { aimed = null; composer() }], look && ['image', picker.get(look)?.name || 'A look', 'The look you picked. Click the x to leave it to the designer', () => { look = null; composer() }], planning && ['eye', 'Plan first', 'Looks around and suggests, changes nothing', () => setMode('make')], goalOn && ['flag', 'Until it’s done', 'Keeps checking its own work until it is done', () => { goalOn = false; composer() }], !b && dir && ['folder', dir.split(/[\\/]/).filter(Boolean).pop(), dir, () => { dir = ''; composer() }], !b && versus.length > 1 && ['grid', `${versus.length} compared`, 'The same request to several AIs', () => { versus = []; composer() }]].filter(Boolean)
  const sig = JSON.stringify(tags.map(t => t[1])); if (box.dataset.sig === sig) return; box.dataset.sig = sig; flip(() => box.children, () => box.replaceChildren(...tags.map(([i, name, hint, off]) => el('span', { class: 'tag-o', 'data-key': i, title: hint }, icon(i), el('span', {}, name), el('button', { type: 'button', 'aria-label': `Turn off ${name}`, onclick: () => { off(); text.focus() } }, icon('x'))))), { time: 260 })
}
let whoSig = '', look = null, aimed = null // what is picked in the design studio: your message is about that
/** The look for the next website. It goes with one message and is then done. */
const picker = makePicker({ act, toast, onPick: l => { look = l?.id || null; if (l && agents.who() !== 'auto' && agents.who() !== 'designer') agents.set('auto'); if (!text.value.trim() && !cur()) begin('A website for '); else if (!text.value.trim() && l) begin(`Redesign this with the look “${l.name}”. Keep the words and what works.`); composer(); text.focus() } })
function composer() {
  told()
  { const w = $('#whose'), m = myAI(); w.hidden = !(me.mine || canHand()) || !cur(); if (!w.hidden) w.replaceChildren(icon(m ? 'model' : 'people'), el('span', {}, m ? `Your ${m.name}` : `${me.owner || 'Their'}’s AI`)) }
  { const t = $('#trust'), now = trustOf(cur()), [, name, sub] = levels.find(l => l[0] === now); t.hidden = me.role !== 'own' || !!me.mine; if (t.dataset.now !== now) { t.dataset.now = now; t.title = sub; t.setAttribute('aria-label', `How much it may do: ${name}`); t.replaceChildren(icon(trustIcons[now]), el('span', {}, name), icon('chev')) } }
  const b = cur(); options(); room(); $('#in-folder').hidden = !!b || me.role !== 'own' || !!me.mine || !me.disk; $('#attach').hidden = me.role !== 'own' || !!me.mine; { const l = $('#later'); l.hidden = !(canQueue() && b?.status === 'working' && !apart && !myAI() && (text.value.trim() || gave().length)); l.disabled = sending || gave().some(x => x.wait) }
  if (!beside()) { apart = false; apartModel = null }
  { const p = $('#who'), going = b?.status === 'working' && !apart; p.hidden = me.role !== 'own' || !!me.mine; const w = agents.who(), team = w === 'team' && canTeam(), g = going ? null : team ? null : w === 'auto' || w === 'team' ? agents.guess(text.value, lastWho(b)) : null, a = going ? b.turns.at(-1)?.who : team ? null : w === 'auto' || w === 'team' ? (text.value.trim() && g?.agent) || null : agents.get(w), m = (apart && apartModel) || a?.model || (!going && b?.main) || (b ? b.model || model : model), own = levelsOf(m), level = reasoning(own, going ? b.turns.at(-1)?.think || b.think : a?.model && a.think || (b ? b.think : think)), many1 = !b && versus.length > 1
    const name = (apart ? 'New: ' : '') + (many1 ? 'Several AIs' : team ? 'Team' : a ? a.name : going ? 'Working' : 'Auto'), sig = JSON.stringify([name, a?.look, a?.id, nameOf(m), level, going, g?.why, agents.on().slice(0, 3).map(x => [x.id, x.look])]); if (sig !== whoSig) { const was = whoSig && JSON.parse(whoSig)[0]; whoSig = sig; const lead = many1 ? icon('grid') : team ? icon('people') : a ? agentFace(a, 22, going ? 'busy' : '') : going ? icon('model') : many(agents.on(), 24), tx = el('b', {}, name); p.replaceChildren(lead, tx, !many1 && el('span', {}, nameOf(m)) || '', !many1 && level && own.length > 1 ? el('small', { class: 'lvl-n' }, levelName(level)) : '', icon('chev')); p.disabled = going && !beside(); p.title = going ? `Reads what you add while it works. ${nameOf(m)}${level ? `, thinking: ${levelName(level)}` : ''}` : many1 ? 'Compare several AIs' : `${team ? 'Several agents at the same time' : a ? a.name + (g?.why ? `, because of ${g.why === 'your question' ? g.why : `“${g.why}”`}` : '') : 'Whoever fits your words'}. ${nameOf(m)}${level ? `, thinking: ${levelName(level)}` : ''}`; if (was && was !== name) { pulse(lead); roll(tx) } } }
  text.placeholder = !b ? addons?.on() ? 'A page for my UI catalogue' : 'A recipe app with a warm, bookish feel' : b.status === 'working' ? apart ? 'What should the new agent make?' : innerWidth < 600 ? 'Add something' : canQueue() ? 'Add something now, or queue it for after' : 'Add something now' : store.viewOne === 'studio' && !ways?.chatting() ? aimed ? 'What should change about this?' : innerWidth < 600 ? 'What should change?' : 'Pick something, or say what should change' : ways?.chatting() || innerWidth < 600 ? 'Ask for the next thing' : 'Ask for the next thing, or circle a spot above'; $('#send').disabled = sending || gave().some(x => x.wait) || (!text.value.trim() && !gave().length)
}
const wrote = () => { grow(text); drafts[active || ''] = text.value; try { sessionStorage.drafts = JSON.stringify(drafts) } catch {} composer() }
/** Several agents: a team for one big request, or one more next to the one that works. */
let apart = false, apartModel = null
const canTeam = () => { const b = cur(); return me.role === 'own' && !me.mine && !goalOn && !(b ? b.status === 'working' || b.helps || b.mode === 'plan' : versus.length || mode === 'plan') }, teamOn = () => agents.who() === 'team' && canTeam()
const crew = team({ boards, cur: () => cur(), me: () => me, act, select: id => select(id), cover: b => cover(b), wayOf, moved: () => canvas.aim(), toast, onCanvas: () => innerWidth > 760 && (!looks || looks.plain()) && canvas.crew })
const beside = () => { const b = cur(); return !!b && b.status === 'working' && !b.helps && me.role === 'own' && !me.mine }
/** Who does it, with which AI, and how long it may think: one small menu. */
function whoMenu(at = $('#who')) {
  const b = cur(), w = agents.who(), a = agents.get(w), m = (apart && apartModel) || (b?.main && !a?.model ? b.main : b ? b.model || model : model), own = levelsOf(m), now = reasoning(own, b ? b.think : think), set = id => { agents.set(id); closePop(true); composer(); text.focus() }
  const level = l => { think = store.think = l; if (b) { b.think = l; patch(b, { think: l }) } composer(); for (const n of seg.children) n.setAttribute('aria-pressed', String(n.dataset.l === l)) }, seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'How long it thinks' }, own.map(l => el('button', { type: 'button', 'data-l': l, 'aria-pressed': String(l === now), onclick: () => level(l) }, levelName(l))))
  const side = beside() && [el('div', { class: 'seg who-n', role: 'group', 'aria-label': 'Who gets this' }, [[false, 'This agent'], [true, 'Another agent']].map(([v, n]) => el('button', { type: 'button', 'aria-pressed': String(apart === v), onclick: () => { apart = v; composer(); whoMenu(at) } }, n))), el('p', { class: 'who-h' }, apart ? 'Starts at once, and works at the same time.' : 'It reads what you add while it works.')]
  if (side && !apart) return pop(at, side, { label: 'Who gets this', cls: 'whom' })
  pop(at, [...(side || []), ...agents.rows({ text: text.value, last: lastWho(b), team: canTeam() && !apart, set }), el('hr'), el('button', { type: 'button', class: 'mi', 'aria-haspopup': 'dialog', onclick: () => modelMenu(at) }, icon('model'), el('span', {}, 'AI'), el('small', {}, nameOf(m)), icon('right')), own.length > 1 && el('div', { class: 'who-t' + (own.length > 3 ? ' many' : '') }, el('span', {}, 'Thinks'), seg), el('hr'), item('edit', 'Change the agents', () => setup.show('agents'))], { label: 'Who does it', cls: 'whom' })
}
$('#who').onclick = () => !cur() && versus.length > 1 ? modelMenu($('#who')) : whoMenu()
const setMode = m => { const b = cur(); mode = store.mode = m; if (b) { b.mode = m; patch(b, { mode: m }) } composer() }
/** The folder to work in. An older Easelbot on the other computer can't show its folders, there only the path can be typed. */
const disk = makeFolders({ call: b => api('POST', '/disk', b), pop, closePop, toast, how: () => me.disk, now: () => dir, set: v => { dir = v; composer(); text.focus() } })
$('#in-folder').onclick = e => disk.pick(e.currentTarget); $('#attach').onclick = () => pickFiles(giveFiles)
/** Everything you may want to add to a message, out of the way until you want it. */
$('#plus').onclick = e => {
  const at = e.currentTarget, b = cur(), planning = (b ? b.mode : mode) === 'plan'; if (me.role !== 'own') return pickFiles(giveFiles); const flag = (i, name, sub, on, fn) => el('button', { type: 'button', class: 'mi two', role: 'menuitemcheckbox', 'aria-checked': String(on), onclick: () => { closePop(true); fn(); if ($('#pop').hidden) text.focus() } }, icon(i), el('span', {}, name, el('small', {}, sub)), on ? icon('check') : '')
  pop(at, [item('clip', 'Pictures or files', () => pickFiles(giveFiles)), item('image', b ? 'Try another look' : 'Pick a look', () => picker.show(look), { note: 'Websites' }), el('hr'), flag('eye', 'Plan first', 'Suggests, changes nothing yet', planning, () => setMode(planning ? 'make' : 'plan')), flag('flag', 'Keep going until it’s done', 'Checks its own work and carries on', goalOn, () => { goalOn = !goalOn; composer() }), !b && flag('folder', 'Use an existing folder', dir || 'Otherwise it starts a new one', !!dir, () => me.disk ? disk.box($('#plus')) : ask($('#plus'), 'Project folder', dir, 'Use folder', v => { dir = v; composer() }, 'Paste the path of an existing project, or leave it empty to start a new one.')), !b && flag('grid', 'Compare several AIs', 'The same request, side by side', versus.length > 1, () => { versus = versus.length > 1 ? [] : model ? [{ id: model.id, providerID: model.providerID }] : []; composer(); if (versus.length) modelMenu($('#who')) })], { label: 'Add to this message', cls: 'plus' })
}
/** What I am typing shows up for the others while I type it. */
let draftT = 0; const drafted = () => { if (draftT) return; draftT = setTimeout(() => { draftT = 0; if (company) sendLive({ draft: text.value }) }, 160) }
text.addEventListener('input', () => { past = -1; wrote(); mention(); drafted() }); text.addEventListener('blur', () => setTimeout(() => { $('#hint').hidden = true }, 150))
/** Typing @ offers files, screens and helpers, / commands, $ skills and # your snippets. */
let hintRun = 0, known = {}
const knowhow = async () => { const k = active || ''; if (known.k !== k || Date.now() - known.at > 15000) { known = { k, at: Date.now(), v: api('POST', '/setup/knowhow', { board: active }) }; known.v.catch(() => { known = {} }) } return known.v }
async function mention() {
  const box = $('#hint'), upTo = text.value.slice(0, text.selectionStart), b = cur(), run = ++hintRun, m = upTo.match(/^(\/)([\w:.-]{0,60})$/) || upTo.match(/(?:^|\s)([@$#])([^\s@$#]{0,60})$/); if (!m || isGuest()) { box.hidden = true; return }
  const [, sign, typed] = m, q = typed.toLowerCase(), hit = l => l.filter(x => (x.name + ' ' + (x.about || '')).toLowerCase().includes(q)).sort((a, c) => c.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)).slice(0, 8); let rows = []
  await new Promise(r => setTimeout(r, 100)); if (run !== hintRun) return; const k = await knowhow().catch(() => null), files = sign === '@' && b ? await api('GET', `/boards/${b.id}/find?q=${encodeURIComponent(q)}`).catch(() => []) : []; if (run !== hintRun || (b?.id || null) !== active) return
  if (sign === '/') rows = hit(k?.commands || []).map(x => ['/' + x.name + ' ', glyph('bolt'), x.name, x.about]); else if (sign === '$') rows = hit(k?.skills || []).map(x => [{ skill: x.id, name: x.name }, glyph('book'), x.name, x.about]); else if (sign === '#') rows = hit((k?.snippets || []).map(x => ({ ...x, about: x.text }))).map(x => [x.text, glyph('note'), x.name, x.text])
  else { const pics = b ? [...kept(b).map((f, i) => ({ shot: f.shot || f.id, name: `Screen ${i + 1}` })).reverse(), ...b.turns.flatMap(t => research(t.trail).flatMap(d => d.pics)).filter(p => p.name).reverse()].filter((p, i, all) => p.name.toLowerCase().includes(q) && all.findIndex(x => x.name === p.name) === i).slice(0, q ? 4 : 3) : []; rows = [...pics.map(p => [p, thumb(p.shot), p.name, 'Picture']), ...files.slice(0, 6).map(p => [{ path: p, name: p.split('/').pop() }, glyph('file'), p.split('/').pop(), p]), ...hit(k?.helpers || []).slice(0, 4).map(x => [{ agent: x.id, name: x.name }, glyph('model'), x.name, x.about || 'Helper'])] }
  const use = x => { const at = text.selectionStart, cut = text.value.slice(0, at - typed.length - 1), put = typeof x === 'string' ? x : ''; text.value = cut + put + text.value.slice(at); box.hidden = true; if (!put) give(x); wrote(); text.focus(); text.setSelectionRange(cut.length + put.length, cut.length + put.length) }
  box.hidden = !rows.length; box.replaceChildren(...rows.map(([x, lead, name, sub], i) => el('button', { type: 'button', class: 'thing', role: 'option', tabIndex: -1, 'aria-selected': String(!i), onpointerdown: e => { e.preventDefault(); use(x) }, onclick: () => use(x) }, lead, el('span', { class: 'tx' }, el('b', {}, name), el('small', {}, sub)))))
}
/** Arrow up in an empty box brings back what you said before. */
text.addEventListener('keydown', e => { if (!$('#hint').hidden || !/^Arrow(Up|Down)$/.test(e.key) || (text.value && past < 0) || e.shiftKey) return; const b = cur(), said = [...new Set(b ? b.turns.flatMap(t => [t.shell ? '!' + t.text : t.text, ...(t.added || []).map(a => a.text)]).reverse() : [...boards.values()].sort((a, c) => c.created - a.created).map(x => x.turns[0]?.text).filter(Boolean))], n = past + (e.key === 'ArrowUp' ? 1 : -1); if (n >= said.length || n < -1) return; e.preventDefault(); text.value = said[n] || ''; wrote(); past = n; text.setSelectionRange(1e6, 1e6) })
text.addEventListener('keydown', e => {
  const box = $('#hint'); if (box.hidden) return; const m = [...box.children], i = m.findIndex(x => x.getAttribute('aria-selected') === 'true')
  if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); m[i].setAttribute('aria-selected', 'false'); const n = m[(i + (e.key === 'ArrowDown' ? 1 : -1) + m.length) % m.length]; n.setAttribute('aria-selected', 'true'); n.scrollIntoView({ block: 'nearest' }) }
  else if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); m[i].click() } else if (e.key === 'Escape') { e.stopPropagation(); box.hidden = true }
})
/** Its last answer, right above where you type, with a few things to say next. */
const heard = new Set(JSON.parse(store.heard || '[]')); let answerSig = '', full = false
/** Whether the whole answer is already on screen, so it isn't said twice. */
const reads = () => innerWidth > 760 && cur()?.status === 'idle' && !!canvas.state.reads
/** The part worth reading first: no headings, tables or code. */
const brief = t => { const l = t.replace(/```[\s\S]*?(```|$)/g, '').split(/\n\s*\n/).map(x => x.split('\n').filter(l => !/^\s*(\||#)/.test(l) && !/^\s*\*\*[^*]+:?\*\*:?\s*$/.test(l)).join('\n').trim()).filter(x => x && !/^\*\*[^*]+\*\*:?$/.test(x)); return l.length ? (l[0].length < 60 && l.length > 1 ? l[0] + ' ' + l.at(-1) : l[0]).slice(0, 400) : t }
function answer() {
  const b = cur(), box = $('#answer'), t = b?.turns.findLast(t => !t.undone), show = b && t && b.status !== 'working' && !(b.team || []).some(h => ['start', 'run', 'join', 'mix'].includes(h.state)) && !b.asks.length && !heard.has(t.id) && t.own?.state !== 'wait' && (t.reply || b.status === 'stopped' || b.status === 'failed'); box.hidden = !show; if (!show) { answerSig = ''; full = false; return }
  const sig = JSON.stringify([b.id, t.id, t.reply, b.status, b.error, b.mode, full, kept(b).length, b.offers, reads()]); if (sig === answerSig) return; answerSig = sig
  const send = (label, words, before) => el('button', { type: 'button', class: 'idea go', onclick: async () => { await before?.(); submit(words) } }, label), put = (label, words = label) => el('button', { type: 'button', class: 'idea', onclick: () => { text.value = words; wrote(); text.focus() } }, label)
  const page = b.frames.some(f => f.turn === t.id) && !b.app, can = !isGuest() && !page && mainOf(b.turns.filter(t => !t.undone).flatMap(t => madeFiles(t.files, true))), first = can ? [el('button', { type: 'button', class: 'idea go', onclick: () => play(can) }, /\b(game|play|adventure|quiz|puzzle)\b/i.test(b.title + ' ' + b.turns[0].text) ? 'Play it' : 'Run it')] : [], ideas = b.status === 'stopped' || b.status === 'failed' ? [send('Carry on', continueRequest), ...(b.status === 'failed' && !t.shell ? [send('Try again', t.text)] : [])] : !isGuest() && b.mode === 'plan' ? [send('Build this', buildRequest, () => { mode = store.mode = 'make'; b.mode = 'make'; return act('PATCH', `/boards/${b.id}`, { mode: 'make' }) }), put('Change the plan', 'Change the plan: ')]
    : !page && !madeFiles(t.files || [], true).length && (t.trail || []).some(c => /(easelbot|loupe) /.test(c.title || '')) ? (b.offers || []).some(o => o.state === 'open') ? [] : [...(b.items || []).filter(x => x.panel?.kind === 'tool').slice(-1).map(x => el('button', { type: 'button', class: 'idea go', onclick: () => canvas.useTool(x.id) }, 'Use it')), put('Add another panel', 'Add a panel '), put('What else can you do?', 'What else can you do in Easelbot?')]
    : !(t.files || []).length && t.who?.id === 'checker' ? [send('Fix what it found', 'Fix everything you just found, then try it again.'), atHome && (page || kept(b).length) ? el('button', { type: 'button', class: 'idea', onclick: () => canvas.use() }, 'Use it') : null, put('Tell me more', 'Tell me more about ')]
    : !(t.files || []).length && (t.trail || []).some(c => c.app || c.kind === 'web' || isSite(c)) ? [put('Look deeper', 'Look deeper into '), put('Make a page from this', 'Make a clear, good looking page that shows this. '), put('Put it in a spreadsheet', 'Put this in a spreadsheet I can keep. ')]
    : !page && !(t.files || []).length && !kept(b).length ? [put('Tell me more', 'Tell me more about '), put('Make it simpler', 'Explain that in a simpler way.'), put('Turn it into a document', 'Put this in a good looking document I can keep.')]
    : b.app ? [...first, put('Add something new', 'Add '), put('Change how it looks', 'Change the look: '), put('Check it for mistakes')]
    : page || kept(b).length ? [atHome && el('button', { type: 'button', class: 'idea go', onclick: () => canvas.use() }, 'Use it'), atHome && el('button', { type: 'button', class: 'idea', onclick: () => looks.go('studio') }, 'Change it by hand'), t.who?.id === 'builder' ? put('Add something to it', 'Add ') : atHome && !isGuest() ? el('button', { type: 'button', class: 'idea', onclick: () => picker.show(look) }, 'Try another look') : put('Try a bolder version'), b.view === 'phone' ? put('Add something to it', 'Add ') : put('Make it work well on phones'), put('Check it for mistakes')]
    : (l => l.some(f => /\.(xls[xm]|csv|tsv)$/i.test(f)) ? [put('Add a chart', 'Add a chart that shows '), put('Add something to it', 'Add to the spreadsheet: '), put('Check the numbers', 'Check that every number and total is right.')] : l.length && l.every(f => /\.(svg|png|jpe?g|webp|gif)$/i.test(f)) ? [put('Try another style', 'Try another style: '), put('Make it simpler', 'Make it simpler and cleaner.'), put('Show me 3 versions', 'Show me three clearly different versions.')] : l.length && l.every(f => /\.(md|markdown|txt|docx?|pdf|rtf|odt)$/i.test(f)) ? [put('Make it shorter', 'Make it shorter and easier to read.'), put('Change the tone', 'Change the tone: '), put('Make it ready to print', 'Make a good looking version I can print.')] : null)(madeFiles(t.files || [], true)) || [...first, put('Show me how to use it'), put('Explain what changed', 'Explain what you changed in simple words.'), put('Check it for mistakes')]
  if (page && kept(b).at(-1)?.ext !== undefined && !ideas.some(i => /Carry on|Build this/.test(i.textContent))) ideas.splice(1, 9, ...(me.role === 'own' ? [el('button', { type: 'button', class: 'idea go', onclick: () => intoChrome(b) }, 'Put it in my Chrome')] : []), put('Change how it looks', 'Change the look: '), put('Check it for mistakes'))
  if (!isGuest() && b.status === 'failed' && /limit|quota|credit|signed? ?in|subscribe|provider|payment/i.test(b.error || '')) ideas.unshift(el('button', { type: 'button', class: 'idea go', onclick: () => modelMenu($('#who')) }, 'Use another AI'))
  const says = b.status === 'failed' && b.error ? b.error : t.reply || 'It stopped before it finished.'
  const hide = el('button', { type: 'button', class: 'ic', 'aria-label': 'Hide', title: 'Hide', onclick: () => { heard.add(t.id); store.heard = JSON.stringify([...heard].slice(-200)); answer() } }, icon('x'))
  box.classList.toggle('only', reads() && !full); if (reads() && !full) return box.replaceChildren(el('div', { class: 'ideas' }, ideas.filter(Boolean).slice(0, 3)), hide) // the answer itself is right there on the canvas
  box.classList.toggle('full', full); box.replaceChildren(el('div', { class: 'says' }, el('div', { class: 'words-in' }, rich(full ? says : brief(says))), el('button', { type: 'button', class: 'ic', 'aria-label': full ? 'Show less' : 'Read all', title: full ? 'Show less' : 'Read all', 'aria-expanded': String(full), onclick: () => { full = !full; answer() } }, icon('chev')), hide), el('div', { class: 'ideas' }, ideas.filter(Boolean).slice(0, 3)))
}
/** Things the agent suggests setting up. Nothing happens until you press the button. */
let offerSig = ''
function offers() {
  const b = cur(), box = $('#offers'), l = (b?.offers || []).filter(o => o.state === 'open' || o.state === 'busy' || (o.state === 'done' && o.board && boards.has(o.board))).slice(-2), wait = (b?.turns || []).filter(t => t.own?.state === 'wait' && !t.gone).slice(-2); box.hidden = !l.length && !wait.length; const sig = JSON.stringify([b?.id, l, wait.map(t => t.id), b?.status === 'working']); if (sig === offerSig) return; offerSig = sig
  const say = (o, yes) => act('POST', `/boards/${b.id}/offers/${o.id}`, { yes }), places = { apps: 'apps', accounts: 'accounts', 'know-how': 'know', schedule: 'times', safety: 'safety', usage: 'usage', preferences: 'prefs' }
  const go = async (o, e) => {
    if (o.board) { quiet(say(o, false)); return goTo(o.board, e.currentTarget.closest('.offer')) } if (o.what === 'open') { if (!o.app) quiet(say(o, false)); return o.form ? setup.fill(o.form) : o.app ? setup.app(o.app) : o.place === 'changes' ? changes.show() : o.place === 'terminal' ? play(null) : o.place.startsWith('view ') ? looks.go(o.place.slice(5)) : setup.show(places[o.place]) }
    e.currentTarget.disabled = true; try { await say(o, true) } catch { offerSig = ''; return offers() } if (o.what === 'app') return setup.app(o.title.replace(/^(Connect|Add) /, '')); toast({ know: 'Saved. It is under Setup, Know-how.', schedule: 'Scheduled. It is under Setup, Schedule.', button: 'Added. It is in the menu, under My buttons.', canvas: 'Started.' }[o.what])
  }
  const settle = async (t, yes, e) => { e.currentTarget.disabled = true; try { await act('POST', `/boards/${b.id}/mate/${t.id}`, { yes }); toast(yes ? 'It is in your project now.' : 'Left out. Nothing was changed.') } catch { offerSig = ''; offers() } }, count = t => `${t.files.length} ${t.files.length === 1 ? 'file' : 'files'}`
  const mates = wait.map(t => me.role !== 'own' ? el('div', { class: 'offer' }, el('div', { class: 'tx' }, el('b', {}, `Waiting for ${me.owner || 'the owner'}`), el('small', {}, `They decide if ${t.by.id === me.id ? 'your' : t.by.name + '’s'} changes go into the project.`))) : el('div', { class: 'offer' }, face(t.by), el('div', { class: 'tx' }, el('b', {}, `Put ${t.by.name}’s changes in your project?`), el('small', {}, `Made with their own AI (${t.own.ai}): ${t.files.slice(0, 3).map(f => f.split('/').pop()).join(', ')}${t.files.length > 3 ? ` and ${t.files.length - 3} more` : ''}`)), el('button', { type: 'button', class: 'btn', onclick: async () => { try { const { diff } = await act('GET', `/boards/${b.id}/mate/${t.id}`); view(`${t.by.name}’s changes`, `${count(t)}, not in your project yet`, [patchNode(diff)]) } catch {} } }, 'Look'), el('button', { type: 'button', class: 'btn main', disabled: b.status === 'working', onclick: e => settle(t, true, e) }, 'Put it in'), el('button', { type: 'button', class: 'ic', 'aria-label': 'Leave it out', title: 'Leave it out', onclick: e => settle(t, false, e) }, icon('x'))))
  box.replaceChildren(...mates, ...l.map(o => el('div', { class: 'offer' }, el('div', { class: 'tx' }, el('b', {}, o.board ? `New canvas: ${o.title}` : o.title), o.detail && el('small', {}, o.detail), o.code && el('details', {}, el('summary', {}, o.what === 'app' ? 'What it adds' : 'Read it first'), el('pre', { class: 'code' }, o.code))), el('button', { type: 'button', class: 'btn main', disabled: o.state === 'busy', onclick: e => go(o, e) }, /^Connect /.test(o.title) && o.what === 'open' ? 'Connect' : o.board || o.what === 'open' ? 'Open' : { app: 'Add', know: 'Save', schedule: 'Schedule it', button: 'Add', canvas: 'Start it' }[o.what]), el('button', { type: 'button', class: 'ic', 'aria-label': 'Not now', title: 'Not now', onclick: () => quiet(say(o, false)) }, icon('x')))))
}
text.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.altKey && !$('#later').hidden ? $('#later').click() : $('#composer').requestSubmit() } })
$('#composer').onsubmit = e => { e.preventDefault(); submit() }; $('#later').onclick = () => { submit(undefined, true); text.focus({ preventScroll: true }) }
async function submit(words, later) {
  if (!navigator.onLine) return toast('Offline. Send your message when you are back online.')
  const t = words ?? text.value.trim(), from = active, g = words ? [] : gave(); if (watches() || me.role === 'comment' || (!t && !g.length) || sending || g.some(x => x.wait)) return; if (!from && !models.length && modelsRead && me.role === 'own' && !me.away) return setup.show('accounts'); sending = true; past = -1; const attached = g.filter(x => !x.skill && !x.agent).map(x => x.upload ? { upload: x.upload } : x.path ? { path: x.path } : { shot: x.shot, name: x.name }), more = { attached, skills: g.filter(x => x.skill).map(x => x.skill), agent: g.findLast(x => x.agent)?.agent, goal: goalOn || undefined, look: (!words && look) || undefined, about: (!words && aimed?.words) || undefined, later: later || undefined }
  if (!words) { given[from || ''] = []; text.value = ''; look = null; wrote(); drafted(); chips() } composer() // the box is free at once, so whatever you type next is yours
  try {
    if (from && apart && beside() && !words) { await act('POST', `/boards/${from}/team`, { text: t || 'Have a look at this.', attached, model: apartModel || undefined, who: agents.who() === 'team' ? 'auto' : agents.who() }); apart = false; apartModel = null; toast('A new agent is on it, at the same time.') } else if (from) { await act('POST', `/boards/${from}/prompt`, { text: t, ...more, ...mineNow(), ...(teamOn() && !words ? { team: true } : { who: agents.who() === 'team' ? 'auto' : agents.who() }) }); goalOn = false; if (active === from) canvas.follow() }
    else {
      const all = { text: t || 'Have a look at this.', think, mode, dir: dir || undefined, trust: store.trust, ...more, ...(teamOn() ? { team: true } : { who: agents.who() === 'team' ? 'auto' : agents.who() }) }
      if (addons?.on()) { const { board } = await addons.make({ text: t, think, trust: store.trust, attached, model }); if (!active) await openProject(board) }
      else if (versus.length > 1) { toast(dir ? 'Making a separate copy of the project for each model…' : 'Starting them all…'); const r = await act('POST', '/compare', { ...all, models: versus }); versus = []; dir = ''; goalOn = false; $('#toast').classList.remove('on'); await load(); draw(); if (r.failed) toast(`${r.failed} of them did not start.`); contest(r.group) }
      else { const { id } = await act('POST', '/boards', { ...all, model }); if (idea && !words && t.includes(idea.t)) api('POST', '/notes/set', { id: idea.id, made: id }).catch(() => {}); idea = null; dir = ''; goalOn = false; if (!active) await openProject(id) }
    }
  } catch { // it did not go out: put it back, in front of anything typed since
    if (!words) { const k = from || ''; given[k] = [...g, ...(given[k] || [])]; look ??= more.look || null; drafts[k] = [t, drafts[k]].filter(Boolean).join('\n'); if ((active || '') === k) { text.value = drafts[k]; wrote(); chips() } }
  } finally { sending = false; composer() }
}
/** Picks an AI. With `only`, for one agent instead of this message. */
function modelMenu(at, only) {
  const b = cur(), same = (a, c) => a?.id === c?.id && a?.providerID === c?.providerID, now = only ? only.now : b ? (apart && apartModel) || b.main || b.model || model : model, list = el('div', { class: 'long' }), q = el('input', { type: 'text', placeholder: 'Search models', 'aria-label': 'Search models' }), wide = new Set(); let many = !only && versus.length > 0
  const foot = el('div', { class: 'foot' }), fill = () => {
    const hits = models.filter(m => (m.name + ' ' + from(m) + ' ' + m.providerID + ' ' + m.id).toLowerCase().includes(q.value.toLowerCase())), groups = Map.groupBy(hits, from), short = !q.value && groups.size > 1
    list.replaceChildren(...[...groups].flatMap(([g, l]) => { const cut = short && l.length > 7 && !wide.has(g) ? 5 : 80, shown = l.filter((m, i) => i < cut || same(m, now)); return [el('div', { class: 'mi-h' }, g), ...shown.map(m => { const slim = { id: m.id, providerID: m.providerID }; return many ? el('button', { class: 'mi', role: 'menuitemcheckbox', 'aria-checked': String(versus.some(v => same(v, m))), onclick: () => { versus = versus.some(v => same(v, m)) ? versus.filter(v => !same(v, m)) : [...versus, slim].slice(-4); fill(); composer() } }, el('span', {}, m.name)) : item(null, m.name, () => { if (only) return only.set(slim); if (b && apart && beside()) { apartModel = slim; return composer() } model = slim; store.model = JSON.stringify(model); if (b) patch(b, { model }); composer() }, { role: 'menuitemradio', 'aria-checked': String(same(m, now)) }) }), l.length > shown.length && el('button', { class: 'mi all', onclick: () => { wide.add(g); fill() } }, el('span', {}, `Show all ${l.length}`))].filter(Boolean) }))
    if (!models.length) list.replaceChildren(el('p', { class: 'none' }, 'Getting the list…'))
    foot.replaceChildren(...[only?.now && item('undo', only.none, () => only.set(null)), many && el('div', { class: 'body' }, el('p', {}, versus.length < 2 ? 'Pick two to four. Each works in its own copy.' : `${versus.length} picked. Each works in its own copy.`), el('div', { class: 'acts' }, el('button', { class: 'btn main', disabled: versus.length < 2, onclick: () => { closePop(true); text.focus() } }, 'Use these'), el('button', { class: 'btn', onclick: () => { versus = []; closePop(true); composer() } }, 'Just one'))), !many && item('user', 'Add an account', () => setup.show('accounts'))].filter(Boolean))
  }
  q.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); list.querySelector('.mi')?.click() } }
  q.oninput = refill = fill; fill(); pop(at, [el('div', { class: 'body' }, q), list, foot], { label: 'Model', cls: 'models', done: () => { if (refill === fill) refill = null; if (!only && versus.length < 2) { versus = []; composer() } } }); q.focus()
}
/** The same request, answered by several models, next to each other. */
let contestNow = null
function contest(group) {
  const all = [...boards.values()].filter(b => b.group === group).sort((a, b) => a.created - b.created); if (!all.length) return; contestNow = group; const s = $('#sheet'), fresh = s.hidden; s.hidden = false; s.className = 'versus'; s.setAttribute('aria-label', 'Compare'); const shut = () => { contestNow = null; setup.close() }
  s.replaceChildren(el('header', {}, el('span', { class: 'tx' }, el('b', {}, neat1(all[0].turns[0]?.text)), el('small', {}, all.some(b => b.status === 'working') ? 'They are still working. You can close this and come back.' : 'Everyone is done. Keep the one you like, the others are archived.')), el('button', { class: 'ic', 'aria-label': 'Close', title: 'Close', onclick: shut }, icon('x'))),
    el('div', { class: 'duel' }, all.map(b => { const f = cover(b), t = b.turns.at(-1), done = b.status !== 'working', off = b.asks.length ? 'Needs your answer' : !done ? b.live?.line || 'Working' : b.status === 'failed' ? 'Ran into a problem' : [t?.took && clock(t.took), b.cost > 0 ? `$${b.cost.toFixed(2)}` : 'free'].filter(Boolean).join(', '); return el('article', {}, el('button', { class: 'cover', 'aria-label': `Open what ${nameOf(b.model)} made`, onclick: () => { shut(); select(b.id) } }, f ? el('img', { src: `/shots/${f.shot || f.id}.png`, alt: '' }) : el('p', {}, t?.reply || off)), el('b', {}, nameOf(b.model)), el('small', {}, off), t?.reply && f && el('div', { class: 'said words-in' }, rich(t.reply)), el('div', { class: 'acts' }, done && el('button', { class: 'btn main', onclick: () => quiet(act('POST', `/boards/${b.id}/keep`).then(() => { shut(); select(b.id); toast(b.from?.base ? 'Its changes are in your project now. Nothing is saved as a checkpoint yet.' : 'Kept. The others are in Archived.') })) }, 'Keep this one'), el('button', { class: 'btn', onclick: () => { shut(); select(b.id) } }, 'Open'))) })))
  if (fresh) s.querySelector('.ic').focus()
}
const neat1 = t => String(t || '').split('\n')[0]

/* ---------- everything together ---------- */
async function openProject(id) { if (!boards.has(id)) await load(); select(id) }
/** Opens a canvas out of the thing that was pressed, and closes it back into its place: one movement, never a cut. */
function goTo(id, from) {
  const was = active, place = id => id ? from?.isConnected && active === was ? from : null : null, tile = id => [...document.querySelectorAll('#tiles [data-key]')].find(n => n.dataset.key === id)?.querySelector('.cover')
  const inside = () => [['open', $('#stage')], ['top', $('#top')], ['above', $('#above')], ['tools', $('#tools')], ['zoom', $('#zoom')]], back = !id
  return flow(() => [...(active !== was ? active ? inside() : [['open', tile(was)]] : back ? inside() : [['open', place(id)], ...(was ? inside().slice(1) : [])]), ['composer', $('#composer')]], () => select(id, from))
}
function select(id, from) {
  if (afterwards(draw)) arrived()
  const box = $('#composer').getBoundingClientRect(), was = active, r = from?.getBoundingClientRect(); if (r) ghost(from, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .45 }, { transform: `translate(${innerWidth / 2 - r.left - r.width / 2}px,${innerHeight * .42 - r.top - r.height / 2}px) scale(${Math.min(2.4, innerWidth * .6 / r.width)})`, opacity: 0 }], { time: { duration: 480, easing: soft } })
  if (cur()) seenAt[active] = Date.now(); drafts[active || ''] = text.value; if (was !== id) { look = null; goalOn = false; aimed = null; apart = false; apartModel = null; liveOpen = false } active = id && boards.has(id) ? id : null; store.active = active || ''; if (active) seenAt[active] = Date.now(); store.seen = JSON.stringify(seenAt)
  sessionStorage.at = active || ''; past = -1; text.value = drafts[active || ''] || ''; if (innerWidth <= 760) showSide(false); closePop(); shutView(); $(active ? '#dock' : '#slot').append($('#composer')); sideSig = homeSig = ''; company = false; people.moved(); watch(active); tool('draw'); full = false; draw(); chips(); grow(text); if (!active) text.focus(); if (was !== active && (!was || !active)) { travel($('#composer'), box); if (active) rise($('#world').parentNode, 0, 360) } if (!active && was) arrive($('#tiles').children)
}
/** The bar with ideas can appear after the canvas was lined up. Then it lines up once more, so nothing is hidden under it. */
let dockH = 0, looks = null, ways = null, talk = null, addons = null
function draw() {
  if (afterwards(draw)) return
  const b = cur(); document.body.classList.toggle('empty', !b); if (!b) bigNews(); canvas.render(b)
  if (isGuest()) {
    const readOnly = me.role !== 'ask'
    for (const n of document.querySelectorAll('.sticky textarea')) n.readOnly = readOnly
    for (const n of document.querySelectorAll('#world input[type=checkbox]')) n.disabled = readOnly
  }
  player(); crew.draw(); offers(); answer(); composer(); { const h = $('#dock').offsetHeight; if (b && h !== dockH && canvas.following && b.status !== 'working') { dockH = h; canvas.aim() } dockH = h } toolbar(); openNote(); ways?.sync(); talk?.sync(); addons?.sync(); b ? side() : home(); looks?.sync()
  if (b) { $('#title').textContent = b.title; const g = $('#goal-now'), k = $('#keep'); g.hidden = !b.goal; if (b.goal) { g.replaceChildren(icon('flag'), ({ active: 'Until it’s done', done: 'Goal reached', stuck: 'Got stuck', paused: 'Goal paused' })[b.goal.state] || 'Goal'); g.title = b.goal.text } k.hidden = !(b.group && [...boards.values()].filter(x => x.group === b.group).length > 1) && !(b.from?.base && !b.from.kept && !b.group); k.textContent = b.group ? 'Compare' : 'Bring back to the original'; document.title = `${b.title} · Easelbot`;  } else document.title = 'Easelbot'
}
$('#title').onclick = e => { const b = cur(); if (b) ask(e.currentTarget, 'Rename canvas', b.title, 'Save', t => t && t !== b.title && changeProject(b, 'title', t, 'Renamed.')) }
$('#keep').onclick = () => { const b = cur(); if (b.group) contest(b.group); else quiet(act('POST', `/boards/${b.id}/keep`).then(() => toast('Its changes are in the original project now.'))) }
$('#goal-now').onclick = e => { const b = cur(); pop(e.currentTarget, [el('div', { class: 'body' }, el('b', {}, 'Goal'), el('p', {}, b.goal.text), el('div', { class: 'acts' }, el('button', { class: 'btn', onclick: () => { closePop(true); quiet(act('DELETE', `/boards/${b.id}/goal`)) } }, b.goal.state === 'done' ? 'Clear' : 'End the goal')))], { label: 'Goal' }) }
$('#more').onclick = e => cur() && menu(e.currentTarget, cur());
/** Easelbot was updated while this tab was open: refresh, keeping what you typed and where you were. Waits while a note is being written. */
let version, refresh, company = false, me = { role: 'own' }
people = makePeople({ go: id => select(id), api, act, toast, view, board: () => cur(), canvas, here$: document.querySelectorAll('.who') }); $('#share').onclick = () => people.open(); $('#home-menu').onclick = e => mainMenu(e.currentTarget); if (location.pathname.startsWith('/r/')) { $('#mine').hidden = false; $('#mine').onclick = () => location.assign('/open?all') }
/* the line at the top opened, grew or closed: the work moves out from under it */ { let tall = 0; new ResizeObserver(() => { const h = $('#above').offsetHeight; if (Math.abs(h - tall) > 6) { tall = h; canvas.aim() } }).observe($('#above')) }
looks = makeViews({ $, api, live: () => atHome && !isGuest() ? liveKit : null, store, cur: () => cur(), boards, select: id => select(id), see: (l, i, t) => gallery(l, i, t), tell: t => { text.value = t; wrote(); text.focus() }, aim: (label, words) => { if (aimed?.words === (words || undefined)) return; aimed = label ? { label, words } : null; composer() }, pop, closePop, draw: () => draw(), toast, ways: () => ways })
ways = makeWays({ $, store, cur: () => cur(), boards, select: id => select(id), menu: (at, b) => menu(at, b), find: () => palette(), setup: () => setup.show(), sides: () => sideAsKept(), anywhere: () => people.anywhere(), notes: () => toNotes(), draw: () => draw(), showSide })
const talks = () => [...boards.values()].filter(b => !b.helps && !b.mind && !b.addon && !b.archived && !b.hidden).sort((x, y) => (y.updated || 0) - (x.updated || 0)).slice(0, 30)
talk = makeTalk({ allowed: () => me.role === 'own' && !me.joined, $, api, store, cur: () => cur(), list: talks, canvas, cover, status, draw: () => draw(), home: () => goTo(null), choice: () => ({ ...(model && { model: { id: model.id, providerID: model.providerID } }), think, trust: store.trust }),
  open: async (id, from) => { if (!boards.has(id)) await load(); return from?.isConnected ? goTo(id, from) : select(id) },
  hear: async pcm => { const r = await fetch('/api/talk/hear', { method: 'POST', headers: { authorization: 'Bearer ' + store.access }, body: pcm }).catch(() => { throw new Error('Easelbot is closed. Open it from your app menu.') }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j.text } })
addons = makeAddons({ $, api, act, toast, store, boards, cur: () => cur(), select: id => select(id), goTo: async id => { if (!boards.has(id)) await load(); select(id) }, pop, item, closePop, canvas, change, begin, mine: () => me.role === 'own' && !me.joined })
$('#to-talk').onclick = e => talk.on() || change('talk', e.currentTarget, () => talk.set(true)); $('#to-ease').addEventListener('click', e => talk.on() && change('ease', e.currentTarget, () => talk.set(false)))
function renew() {
  if (refresh) return; refresh = setInterval(() => {
    const e = document.activeElement; if (e !== text && e?.matches('input,textarea,select')) return
    if (termNow && !termNow.ended || !$('#sheet').hidden) return; wrote(); location.reload()
  }, 400)
}
/** `stamp` is how far the first look reached: when nothing has happened by the time the live connection is there, it is not asked for again. */
let stamp; async function load() { const s = await api('GET', '/state'); stamp = s.at; if (version && s.version && s.version !== version) renew(); version ??= s.version; boards.clear(); for (const b of s.boards) boards.set(b.id, b); folders = s.folders; me = s.me || me; $('#home .bots').hidden = !noted(); ownNews(); if (me.joined) idle ??= makeIdle({ stop: () => sock?.close(), told: () => store.alerts === '1' }); const bring = me.role === 'bring' && !me.mine?.models?.length; if (bring) me = { ...me, role: 'comment', bring }; { const h = $('#bring'); h.hidden = !bring; if (bring) h.replaceChildren(el('span', {}, me.mine ? 'Set up an AI in your own Easelbot first. Then you can ask for changes here.' : 'You can ask for changes with your own AI.'), !me.mine && el('button', { type: 'button', class: 'btn main', onclick: e => ownAI(e.currentTarget) }, 'Use my own AI')) } if (s.crew) agents.hear(s.crew); if (s.looks) picker.hear(s.looks); const guest = me.role !== 'own'; document.body.classList.toggle('guest', guest); document.body.classList.toggle('away', !!me.away); document.body.classList.toggle('watching', me.role === 'watch'); document.body.classList.toggle('commenting', me.role === 'comment'); $('#title').disabled = guest; if (guest) tool(canvas.mode); if (guest) { $('#home h1').textContent = `Shared by ${me.owner || 'a friend'}`; $('#home .hero p').textContent = me.role === 'watch' ? 'Open a canvas and watch it happen, live.' : me.role === 'comment' ? 'Open a canvas to watch and comment.' : 'Open a canvas to watch it, ask for changes, or circle what you don’t like.' } if (active && !boards.has(active)) select(null) }

const meter = $('#speed'), speeds = [], speedOn = () => store.speed !== 'off'
let fadeSpeed
function speed(m) {
  clearTimeout(fadeSpeed)
  // Between two answers the last number stays, paler, for as long as the AI works.
  const rest = m && !m.rate && !meter.hidden && speedOn() && cur()?.status === 'working'
  meter.classList.toggle('rest', !!rest); if (rest) { meter.setAttribute('aria-label', meter.getAttribute('aria-label').replace(/^(Last )?/, 'Last ')); fadeSpeed = setTimeout(() => speed({}), 700); return }
  if (!m?.rate || !speedOn()) { meter.hidden = true; speeds.length = 0; meter.title = meter.lastElementChild.textContent = ''; meter.setAttribute('aria-label', 'AI writing speed'); meter.querySelector('polyline').removeAttribute('points'); return }
  const value = x => (x.estimated ? '~' : '') + (x.rate < .5 ? '<1' : Math.round(x.rate)) + ' tok/s'
  const label = `${m.estimated ? 'Estimated AI' : 'AI'} writing speed, ${m.rate < .5 ? 'under 1' : Math.round(m.rate)} output tokens per second`
  let helper = 0
  const parts = (m.parts || []).map(x => {
    const b = boards.get(x.id), name = !x.main ? 'Helper ' + ++helper : b?.helps ? b.title : b?.turns.at(-1)?.who?.name
    return [name, x.main && (b?.model ? nameOf(b.model) : b?.by)].filter(Boolean).join(' · ') + '  ' + value(x)
  })
  meter.title = [label, ...parts, m.estimated && '~ means estimated from the length of the text.'].filter(Boolean).join('\n')
  meter.setAttribute('aria-label', label); meter.lastElementChild.textContent = value(m); meter.hidden = false
  speeds.push(m.rate); if (speeds.length > 9) speeds.shift()
  const low = Math.min(...speeds), high = Math.max(...speeds), mid = (high + low) / 2, scale = 10 / Math.max(5, mid, high - low)
  meter.querySelector('polyline').setAttribute('points', speeds.map((n, i) => `${27 - (speeds.length - 1 - i) * 3.25},${7 - Math.round((n - mid) * scale)}`).join(' '))
  fadeSpeed = setTimeout(() => speed({}), 1600)
}
let sock; const sendLive = m => { if (sock?.readyState !== 1) return false; sock.send(JSON.stringify(m)); return true }, watch = id => { speed(); sendLive({ watch: id, speed: speedOn() }) }
/** One live connection per tab. Everything that happens arrives here. */
function news(m) {
  if (m.type === 'unsaved') return toast('Could not save your canvases. Check disk space and permissions. Keep Easelbot open while it tries again.')
  if (m.type === 'saved') return toast('Your canvases are saved again.')
  if (m.type === 'many') return m.list.forEach(news); if (m.type === 'app') return ownNews(m.app); if (m.type === 'hand') return takeOver(m.link)
  if (m.type === 'here' || m.type === 'mate') { if (m.type === 'here') { const was = company; company = m.here.some(p => p.board && p.board === active); if (company) seen(); if (company !== was) drafted() } return people.on(m) } if (m.type === 'note') return canvas.noteNode(m.id)?.hear?.(m); if (m.type === 'web') { if (m.id === active) { if (m.e.type === 'peer') canvas.peer(m.e); else canvas.web.on(m.e); const c = m.e.type === 'cast' ? m.e.data : m.e.type === 'now' && m.e.cast; if (c) for (const f of casts) f(c) } return } if (m.type === 'term') return termNow?.hear(m.e); if (m.type === 'hi') return
  if (m.type === 'notes') return notebot?.hear(m); if (m.type === 'site') return talk?.hear(m.id, m.e); if (m.type === 'addons') return addons?.hear(m); if (m.type === 'ask') return askbot?.hear(m)
  if (m.type === 'speed') { if (m.id === active) speed(m); return }
  if (m.type === 'live') { const b = boards.get(m.id), was = b?.live; if (b) { b.live = m.live; if (m.id === active) { m.live.g = was?.g; player(); saying(b) } else if (b.helps && b.helps === active) { canvas.lines(); crew.draw() } else if (b.mind) notebot?.runs() } return }
  if (m.type === 'models') return void readModels().catch(() => {})
  if (m.type === 'board') { alertFor(boards.get(m.board.id), m.board); mentioned(boards.get(m.board.id), m.board); boards.set(m.board.id, m.board); if (m.board.id === active) seenAt[active] = Date.now(); if (contestNow && m.board.group === contestNow) contest(contestNow) } else if (m.type === 'folders') folders = m.folders; else if (m.type === 'looks') { picker.hear(m.looks); if (!picker.get(look)) look = null; return composer() } else if (m.type === 'crew') { agents.hear(m.agents); return composer() } else if (m.type === 'gone') { boards.delete(m.id); delete store['fold:' + m.id]; if (active === m.id) { select(null); return } }
  draw(); notebot?.runs()
}
/** Tells you when something needs you, if you asked for that and are looking elsewhere. */
function alertFor(was, b) {
  if (store.alerts !== '1' || !was || globalThis.Notification?.permission !== 'granted' || (b.id === active && document.hasFocus())) return; const asks = b.asks.length > was.asks.length, over = !b.helps && was.status === 'working' && b.status !== 'working' && b.status !== 'stopped'; if (!asks && !over) return
  const n = new Notification(b.title, { body: asks ? 'It has a question for you.' : b.status === 'failed' ? 'It ran into a problem.' : 'It’s ready to look at.', icon: '/icon.svg', tag: b.id }); n.onclick = () => { focus(); select(b.id); n.close() }
}
/** What someone sees when their link was taken back. Nothing of the project stays on their screen. */
function closed() { boards.clear(); active = null; document.title = 'Easelbot'
  for (const n of document.body.children) { n.inert = true; n.hidden = true }
  document.body.append(el('div', { class: 'closed', role: 'alert' }, el('b', {}, me.role === 'own' ? 'This page was signed out' : 'You no longer have access'), el('p', {}, me.role === 'own' ? 'Open Easelbot again from your app menu.' : `Ask ${me.owner || 'the person who shared it'} for a new link if you still need it.`))) }
addEventListener('offline', () => { sock?.close(); toast('Offline. Your draft stays here.') })
/** Someone else’s canvas in your own Easelbot: it comes over the internet, so it freezes too when nobody is there. */
let idle
async function listen() {
  let told = false, late = 0; const lost = () => { if (told || idle?.asleep || !navigator.onLine) return; toast('Lost the connection. Trying again…'); told = true }
  for (;;) {
    if (idle?.asleep) await idle.asleep
    if (!navigator.onLine) await new Promise(done => addEventListener('online', done, { once: true }))
    const ok = await new Promise(done => {
      let ready = false, last = Date.now(); const w = sock = new WebSocket(`ws://${location.host}/live`), beat = setInterval(() => { if (Date.now() - last > 50000) w.close() }, 10000)
      w.onopen = () => w.send(JSON.stringify({ key: store.access || '' })); w.onmessage = async e => { last = Date.now(); const m = JSON.parse(e.data); if (m.type !== 'hi') idle?.heard(); if (m.type === 'revoked') return done('revoked'); if (m.type !== 'ready') return news(m); ready = true; clearTimeout(late); late = 0; told = false; watch(active); const same = stamp && m.at === stamp; if (!same) { await load().then(draw, () => {}); notebot?.again(); notebot?.runs() } stamp = null }; w.onclose = () => { speed(); clearInterval(beat); done(ready) }
    }); termNow?.hear({ fail: 'The connection was lost, so this stopped.' })
    if (ok === 'revoked') return closed()
    late ||= setTimeout(lost, 3000) // a moment without it is nothing to worry anyone about
    if (ok) { await new Promise(r => setTimeout(r, 800)); continue } if (await api('GET', '/state').then(() => false, e => /signed in/.test(e.message))) { closed(); return } lost(); await new Promise(r => setTimeout(r, 1200))
  }
}
/* ---------- Notebot, the other side ---------- */
let idea = null, notebot, noteModel = JSON.parse(store.noteModel || 'null'); const noted = () => me.role === 'own' && !me.joined && +(me.app?.version || '0').split('.')[0] > 0 /* a phone can be connected to an Easelbot from before Askbot */
const noteAI = () => { const m = models.find(x => x.id === noteModel?.id && x.providerID === noteModel?.providerID) || models.find(x => x.id === model?.id && x.providerID === model?.providerID); return { ready: !!m, label: m ? m.name : 'Pick an AI', model: m && { id: m.id, providerID: m.providerID }, think, trust: store.trust } }
const toNotes = async then => { if (!noted()) return; try { notebot ??= (await import('./notebot.js')).makeNotebot({ api, toast, pop, closePop, item, store, boards, local: atHome && !me.away, sideButtons: [$('#to-note')], ai: noteAI, openBoard: id => quiet(openProject(id)), leave: () => { homeSig = ''; draw(); $('#to-ease').focus({ preventScroll: true }) },
  aiMenu: at => models.length || !modelsRead ? modelMenu(at, { now: noteModel, none: 'Same as in Easelbot', set: m => { noteModel = m; store.noteModel = JSON.stringify(m); notebot.ai() } }) : notebot.go('ease', () => setup.show('accounts')),
  fetchFile: async u => { const r = await fetch(u, { headers: { authorization: 'Bearer ' + store.access } }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'That did not load'); return r.blob() },
  sendFile: async (u, f) => { const r = await fetch(u, { method: 'POST', headers: { authorization: 'Bearer ' + store.access }, body: f }).catch(() => { throw new Error('Easelbot is closed. Open it from your app menu.') }), j = await r.json(); if (!r.ok) throw new Error(j.error); return j },
  build: (words, n, files = [], page) => { if (active) select(null); idea = page; if (files.length) giveFiles(files); text.value = words; wrote(); text.focus(); text.scrollTop = 0; toast(n ? `Your idea and ${n} linked ${n === 1 ? 'page' : 'pages'}. Send it when you’re ready.` : 'Your idea. Send it when you’re ready.') } }) } catch (e) { return toast(e.message) } await notebot.go('note', then) }
$('#to-note').onclick = () => toNotes()
let askbot, askModel = JSON.parse(store.askModel || 'null'); const find1 = w => models.find(x => x.id === w?.id && x.providerID === w?.providerID)
const toAsk = async () => { if (!noted()) return; try { askbot ??= (await import('./askbot.js')).makeAskbot({ api, toast, pop, closePop, item, store, upload, change, leave: () => $('#to-ease').focus({ preventScroll: true }), ai: () => { const m = find1(askModel) || find1(model); return { known: modelsRead, label: m ? m.name : modelsRead ? 'Pick an AI' : '', model: m && { id: m.id, providerID: m.providerID } } },
  aiMenu: at => models.length || !modelsRead ? modelMenu(at, { now: askModel, none: 'Same as in Easelbot', set: m => { askModel = m; store.askModel = JSON.stringify(m); askbot.ai() } }) : askbot.shut(() => setup.show('accounts')) }) } catch (e) { return toast(e.message) } await askbot.show($('#to-ask')) }
$('#to-ask').onclick = () => toAsk()
/* ---------- setup, changes and quick search ---------- */
let modelsRead = false; const readModels = async () => { const m = await api('GET', '/models'); models = m.models; modelsRead = true; if (!models.some(x => x.id === model?.id && x.providerID === model?.providerID)) model = m.defaultModel; composer(); first.redraw(); refill?.(); notebot?.ai(); askbot?.ai() }
let refill
const setup = makeSetup({ pick: m => { model = m; store.model = JSON.stringify(m); const b = cur(); if (b && b.status !== 'working') patch(b, { model: m }); composer() },
  toast, canvas: cur, go: id => quiet(openProject(id)), modelsChanged: () => readModels().catch(() => {}), call: (what, b = {}) => { if (/Know|fromGitHub/.test(what)) known = {}; return act('POST', '/setup/' + what, { board: active, ...b }) },
  use(t, gift) { if (t) text.value = /^\//.test(t) ? t : [text.value, t].filter(Boolean).join('\n'); if (gift) give(gift); wrote(); text.focus() },
  agents: show => agents.page(show),
  prefs: { get app() { return me.away || me.role !== 'own' ? null : me.app }, restart, program: b => act('POST', '/app', b), report: () => reportIt(), get theme() { return store.theme }, setTheme(t) { store.theme = t; paint(t); looks.sync() }, get speed() { return speedOn() }, setSpeed(on) { store.speed = on ? 'on' : 'off'; watch(active) }, get alerts() { return store.alerts === '1' }, async setAlerts(on) { if (on && (!globalThis.Notification || await Notification.requestPermission() !== 'granted')) return false; store.alerts = on ? '1' : ''; return true }, get trust() { return store.trust || 'normal' }, setTrust: id => { const b = cur(); if (!b) { store.trust = id; return composer() } b.trust = id; return act('PATCH', `/boards/${b.id}`, { trust: id }) }, model: () => cur()?.model || model, nameOf },
})
const changes = makeChanges({ toast, ago, view, git: (what, b) => act('POST', `/boards/${active}/git/${what}`, b || {}), history: () => act('POST', `/boards/${active}/history`, {}), say: t => { shutView(); submit(t) } })
/** Ctrl K: any canvas and anything you can do, by typing a few letters. */
function palette() {
  const b = cur(), q = el('input', { type: 'text', placeholder: 'Find a canvas or something to do', 'aria-label': 'Find a canvas or something to do' }), list = el('div', { class: 'long' })
  const seen = looks.here().map(v => [v.icon, `View: ${v.name}`, () => looks.go(v.id)]), way = [ways.chatting() ? 'grid' : 'talk', ways.chatting() ? 'Switch to Visual' : 'Switch to Chat', () => ways.set(ways.chatting() ? 'visual' : 'chat')], todo = isGuest() ? [b && ['down', 'Save the chat', () => saveChat(b)], way, ...seen].filter(Boolean) : [way, ...seen, ['plus', 'New canvas', () => select(null)], noted() && ['book', 'Notebot', () => toNotes()], b && ['branch', 'What changed', () => changes.show()], b && ['term', 'Open a terminal', () => play(null)], b && ['bolt', 'My buttons', () => buttons()], b && undoable(b) && ['undo', 'Undo the last request', () => undo(true)], b && ['down', 'Save the chat', () => saveChat(b)], ['bolt', 'Full access, or when it asks', () => $('#trust').click()], ['people', 'Agents', () => setup.show('agents')], ['plug', 'Apps', () => setup.show('apps')], ['user', 'AI accounts', () => setup.show('accounts')], ['book', 'Skills, commands and helpers', () => setup.show('know')], ['clock', 'Schedule', () => setup.show('times')], ['shield', 'Safety', () => setup.show('safety')], ['chart', 'Usage', () => setup.show('usage')], ['gear', 'Preferences', () => setup.show('prefs')], b && b.status !== 'working' && b.turns.length > 1 && ['undo', 'Go back to an earlier request', () => goBack(b)], ['alert', 'Report a problem', () => reportIt()]].filter(Boolean)
  const fill = () => { const w = q.value.toLowerCase().trim(), hit = [...boards.values()].filter(x => x.id !== active && !x.helps && !x.mind && (w ? (x.title + ' ' + x.turns.map(t => t.text).join(' ')).toLowerCase().includes(w) : !x.archived)).sort((x, y) => y.updated - x.updated).slice(0, w ? 8 : 5), acts = todo.filter(x => x[1].toLowerCase().includes(w)); list.replaceChildren(...hit.map(x => item('image', x.title, () => select(x.id), { note: status(x) })), ...(hit.length && acts.length ? [el('hr')] : []), ...acts.map(([i, t, fn]) => item(i, t, fn)), ...(!hit.length && !acts.length ? [el('p', { class: 'none' }, 'Nothing matches that.')] : [])) }
  q.oninput = fill; q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('.mi')?.click() } }); fill(); const w = Math.min(560, innerWidth - 24); pop({ left: (innerWidth - w) / 2, bottom: Math.min(110, innerHeight * .12), top: 0 }, [el('div', { class: 'body' }, q), list], { label: 'Find', cls: 'find' }); q.focus()
}
try {
  $('#slot').append($('#composer')); await load(); draw(); addons.read(); joinedHere(); if (handedLink && atHome && me.role === 'own' && !me.away) takeOver(handedLink); { const at = sessionStorage.at; if (at && boards.has(at)) select(at); else if (drafts['']) { text.value = drafts['']; wrote() } } listen(); if (store.bot === 'note') store.bot = ''; await readModels()
} catch (e) { document.body.classList.add('empty'); const there = handedLink && atHome && /signed in/.test(e.message) && await fetch('/hand', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ link: handedLink }) }).then(r => r.json()).then(r => r.ok, () => false)
  $('#home h1').textContent = there ? 'It’s waiting in your Easelbot' : atHome ? 'Open Easelbot from your app menu' : 'This link has been used or stopped working'; $('#home p').textContent = there ? 'Look at the Easelbot window. You can close this page.' : /signed in/.test(e.message) && !atHome ? 'Each link works once, in one browser. Ask the person who shared it for a new one.' : /signed in/.test(e.message) ? 'It opens here already signed in. This page alone can’t, because Easelbot can change files on your computer.' : e.message; $('#composer').hidden = $('#below').hidden = $('#home-menu').hidden = $('#starts').hidden = true }
