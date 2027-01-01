// Switching between views. The canvas and the message box stay where they are; a view takes the place in between.
import { el, icon } from './kit.js'
import { agentsShown, flow } from './motion.js'
import { every, fit } from './views/all.js'
// A helper can have the same turn ids as its parent. Resolve names in the
// originating project and use the recorded face, even after a handoff.
export function castOf(b, boards) {
  const cast = new Map()
  function add(id, board, fallback) {
    const turns = new Map()
    let current = fallback
    for (const t of board?.turns || []) if (!t.gone && !t.undone) {
      current = t.who || fallback
      turns.set(t.id, current)
    }
    cast.set(id, { turns, current })
  }
  add(b.id, b, { id: b.id, name: 'Main agent' })
  for (const h of b.team || []) add(h.id, boards.get(h.board), h.who || { id: h.id, name: h.name || 'Helper' })
  return (id = b.id, turn) => {
    const member = cast.get(id) || cast.get(b.id)
    return member.turns.get(turn) || member.current
  }
}

const system = globalThis.matchMedia?.('(prefers-color-scheme:dark)'), isDark = () => { const own = document.documentElement.style.colorScheme; return own ? own === 'dark' : system.matches }
export function makeViews({ $, api, live = () => null, store, cur, boards, select, see, tell, aim, pop, closePop, draw, toast, ways }) {
  const pane = el('section', { id: 'pane', tabIndex: -1, hidden: true }), buttons = [$('#look-one'), $('#look-all')]; let open = null, wanted = '', timer = 0, turn = 0
  const styles = new Map()
  function style(id) {
    if (!styles.has(id)) styles.set(id, new Promise((resolve, reject) => {
      const link = el('link', { rel: 'stylesheet', href: `/views/${id}.css`, 'data-view': id, onload: resolve,
        onerror(e) { styles.delete(id); link.remove(); reject(e) } })
      document.head.append(link)
    }))
    return styles.get(id)
  }
  const available = v => v.id !== 'studio' || !document.body.matches('.guest,.away')
  const groupsHere = () => fit(!home()).map(g => ({ ...g, list: g.list.filter(available) }))
  const home = () => !cur(), key = () => home() ? 'viewAll' : 'viewOne', first = () => home() ? 'grid' : 'canvas', now = () => { if (document.body.classList.contains('talking')) return first(); if (ways().chatting()) return home() ? 'grid' : 'chat'; const v = every.find(v => v.id === store[key()]); return v && available(v) && (v.scope === 'both' || v.scope === (home() ? 'all' : 'one')) ? v.id : first() }
  const about = () => { const b = cur(); return { b, list: b ? [b] : [...boards.values()].filter(b => !b.helps && !b.mind && !b.archived), boards, go: (id, view) => view === 'canvas' && id === b?.id ? go(view) : select(id), api, live: live(), see, tell, about: aim, dark: isDark() } }
  const shut = () => { clearTimeout(timer); timer = 0; try { open?.it?.close() } catch (e) { console.error(e) } open = null; pane.replaceChildren(); pane.hidden = true }
  /** Puts the view that belongs here on the screen, and gives it the news at most four times a second. */
  async function sync() {
    const id = now(), b = cur(), plain = id === first(), at = id + ':' + (b?.id || ''), v = every.find(v => v.id === id); document.body.classList.toggle('viewing', !plain); document.body.dataset.view = id
    for (const n of buttons) {
      if (n.dataset.currentView === id) continue
      n.dataset.currentView = id
      n.replaceChildren(icon(v.icon), el('span', {}, plain && !b ? 'View' : v.name), icon('chev')); n.setAttribute('aria-label', `View: ${v.name}. Change it`); n.title = 'Another way to look at this' }
    if (plain) { if (wanted) turn++; wanted = ''; if (open || !pane.hidden) shut(); return } if (wanted === at) { if (open?.it && !timer) timer = setTimeout(() => { timer = 0; if (open?.it) try { open.it.update(about()) } catch (e) { console.error(e) } }, 250); return }
    shut(); wanted = at; const mine = ++turn, root = el('div', { class: `vw vw-${id}` }); (b ? $('main') : $('#home')).append(pane); pane.hidden = false; pane.setAttribute('aria-label', v.name); pane.replaceChildren(root)
    try {
      const [{ default: m }] = await Promise.all([import(`./views/${id}.js`), style(id)])
      if (mine !== turn || wanted !== at) return
      open = { it: m.open(root, about()) }
    }
    catch (e) { if (mine !== turn) return; console.error(e); toast(`“${v.name}” could not be opened.`); store[key()] = first(); draw() }
  }
  let ready = null; const run = () => ready = sync()
  const go = id => { if (!available({ id })) return; if (id === 'chat') { closePop(true); return ways().set('chat') } if (ways().chatting()) ways().set('visual'); const pics = [now(), id].every(v => v === 'canvas' || v === 'board'); closePop(true); flow(() => agentsShown(pics), () => { store[key()] = id; draw(); if (id !== first()) pane.focus({ preventScroll: true }); return ready }) }
  pane.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || ['chat','studio'].includes(now())) return
    if (e.target.matches('input[type=search]') && e.target.value) return
    if (['#pop','#look','#sheet','#view'].some(key => $(key)?.hidden === false)) return
    e.preventDefault()
    e.stopPropagation()
    go(first())
    buttons[home() ? 1 : 0].focus({ preventScroll: true })
  })
  /** The few most people need, plus the one that is open. The rest is one click away, and stays open once you asked for it. */
  const top = { one: ['canvas', 'studio', 'result', 'chat'], all: ['grid', 'office', 'board', 'time'] }
  function menu(at, more = false) {
    const id = now(), one = !home(), groups = groupsHere(), all = groups.flatMap(g => g.list), first = top[one ? 'one' : 'all'].map(k => all.find(v => v.id === k)).filter(Boolean); if (!first.some(v => v.id === id)) first.push(all.find(v => v.id === id)); let n = 0
    const row = v => { const k = ++n; return el('button', { type: 'button', class: 'vm-i', role: 'menuitemradio', 'aria-checked': String(v.id === id), 'data-view': v.id, 'data-k': k < 10 ? k : '', onclick: () => go(v.id) }, icon(v.icon), el('span', {}, el('b', {}, v.name), el('small', {}, v.hint)), k < 10 && el('kbd', {}, String(k))) }
    pop(at, more ? [el('div', { class: 'vm' }, groups.map(g => el('div', { class: 'vm-g', role: 'group', 'aria-label': g.name }, el('h3', {}, g.name), g.list.map(row))))] : [el('div', { class: 'vm few' }, first.map(row)), el('hr'), el('button', { type: 'button', class: 'vm-i', role: 'menuitem', onclick: () => menu(at, true) }, icon('grid'), el('span', {}, el('b', {}, 'More ways to look')), icon('chev'))], { label: 'How to look at it', cls: more ? 'views' : 'views views-few' })
  }
  for (const n of buttons) n.onclick = e => menu(e.currentTarget); $('#pop').addEventListener('keydown', e => { if (/^[1-9]$/.test(e.key) && $('#pop').classList.contains('views')) { e.preventDefault(); $('#pop').querySelector(`[data-k="${e.key}"]`)?.click() } })
  system.addEventListener('change', () => sync())
  new ResizeObserver(() => { document.body.style.setProperty('--dock', $('#dock').offsetHeight + 'px') }).observe($('#dock'))
  return { sync: run, go, menu: () => menu(buttons[home() ? 1 : 0]), here: () => groupsHere().flatMap(g => g.list), plain: () => now() === first() }
}
