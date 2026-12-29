import { face } from '../face.js'
import { castOf } from '../views.js'
import { tasksOf } from '../now.js'
import { el, icon } from '../kit.js'

const lanes = {
  next: ['Next', 'Upcoming work goes here', 'clock'],
  now: ['Being made', 'Work in progress goes here', 'pencil'],
  you: ['Needs you', 'Questions will appear here', 'bell'],
  done: ['Done', 'Finished work goes here', 'check']
}

export function columns(x) {
  const out = { next: [], now: [], you: [], done: [] }
  for (const b of x.list) {
    // Only completed turns carry dates on the task itself.
    const dates = new Map([...(b.team || []), ...(b.notes || [])].map(a => [a.id, a.when || a.at]))
    const turn = b.turns?.findLast(t => !t.gone && !t.undone)
    const cast = castOf(b, x.boards), helpers = new Map((b.team || []).map(h => [h.id,h]))
    const requests = new Map((b.turns || []).map(t => [t.id,t]))
    const interrupted = ['failed','stopped'].includes(b.status)
    // An unfinished plan is not a list of completed tasks.
    const tasks = tasksOf(interrupted && turn ? { ...b, turns: b.turns.map(t => t === turn ? { ...t, plan: [], todo: [] } : t) } : b, x.boards)
    for (const t of tasks) {
      const helper = helpers.get(t.id), request = requests.get(t.id)
      const actor = t.note ? null : cast(helper?.id, request?.id)
      const issue = interrupted && request === turn && request ? b.status : helper?.state
      if (issue === 'stopped' || issue === 'failed') {
        t.col = 'you'
        t.line = issue === 'stopped' ? 'Stopped' : 'Could not finish'
      }
      if (request?.text) t.title = request.text
      const parts = t.parts || []
      out[t.col].push({ ...t, actor, who: actor?.name || t.who, key: JSON.stringify([b.id, t.id]), board: t.board || b.id,
        project: x.b ? '' : b.title, at: t.at || dates.get(t.id) || turn?.at || b.updated || 0,
        line: t.col === 'now' ? t.line ?? b.live?.line : t.col === 'you' ? t.line : '',
        progress: t.col !== 'done' && parts.length ? parts.filter(p => p.state === 'done').length / parts.length : null })
    }
  }
  out.done.sort((a, b) => b.at - a.at)
  return out
}

function card(go) {
  const project = el('span'), title = el('strong'), who = el('span', { class: 'who' }), line = el('span', { class: 'activity' })
  const picture = el('img', { alt: '', loading: 'lazy', onerror: () => picture.hidden = true })
  const bar = el('progress', { max: 1, 'aria-label': 'Progress' })
  const node = el('button', { class: 'task', onclick: () => go(last.board) }, project, picture, title, who, line, bar)
  let last = {}
  return { node, patch(t) {
    for (const [key, field] of Object.entries({ project, title, line })) {
      if (last[key] !== t[key] || !last.key) {
        field.hidden = !t[key]
        field.textContent = field.title = t[key] || ''
      }
    }
    const identity = JSON.stringify([t.actor, t.who, t.col])
    if (identity !== last.identity) {
      who.title = t.who
      const state = { now: 'busy', you: 'ask', done: 'done' }[t.col]
      who.replaceChildren(t.actor ? face(t.actor, 24, state) : icon('user'), el('small', {}, t.who))
    }
    t.identity = identity
    if (last.shot !== t.shot || !last.key) {
      picture.hidden = !t.shot
      if (t.shot) picture.src = '/shots/' + encodeURIComponent(t.shot) + '.png'
      else picture.removeAttribute('src')
    }
    if (last.progress !== t.progress) {
      bar.hidden = t.progress == null
      bar.value = t.progress ?? 0
    }
    node.dataset.flow = t.id; picture.dataset.flowPic = ''; last = t
  } }
}

function open(root, x) {
  const cards = new Map(), tabs = el('nav', { 'aria-label': 'Work by status' }), grid = el('div', { class: 'lanes' })
  const input = el('input', { placeholder: 'Add something to do', 'aria-label': 'Add something to do' })
  const form = el('form', { onsubmit(e) {
    e.preventDefault()
    if (x.b && input.value.trim()) { x.tell(input.value.trim()); input.value = '' }
  } }, input, el('button', { 'aria-label': 'Add something to do' }, icon('plus')))
  let all = false, selected
  const more = el('button', { class: 'more', onclick() { all = true; update(x); lists.done.body.children[12]?.focus() } }, 'Show all')
  const lists = {}
  function select(id) {
    selected = id
    for (const [key, l] of Object.entries(lists)) {
      l.tab.setAttribute('aria-pressed', String(key === id))
      l.section.classList.toggle('chosen', key === id)
    }
    grid.scrollTop = 0
  }
  for (const [id, [name, hint, symbol]] of Object.entries(lanes)) {
    const count = el('span'), badge = el('span'), body = el('div'), empty = el('p', {}, hint)
    const tab = el('button', { class: id, onclick: () => select(id) }, name, badge)
    const section = el('section', { class: id }, el('h2', {}, icon(symbol), name, count),
      id === 'next' && form, body, empty, id === 'done' && more)
    lists[id] = { count, badge, body, empty, tab, section }
    tabs.append(tab)
    grid.append(section)
  }
  root.append(tabs, grid)
  function update(next) {
    if (x.b?.id !== next.b?.id) { selected = null; all = false; input.value = '' }
    x = next
    if (form.hidden !== !x.b) form.hidden = !x.b
    const data = columns(x), keep = new Set(), moving = new Map()
    if (!selected) select(['you', 'now', 'next', 'done'].find(k => data[k].length) || 'next')
    const active = document.activeElement
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const [id, tasks] of Object.entries(data)) for (const t of tasks) {
        const node = cards.get(t.key)?.node
        if (node && node.parentNode !== lists[id].body) moving.set(node, node.getBoundingClientRect())
      }
    }
    const hideMore = all || data.done.length <= 12
    if (more.hidden !== hideMore) more.hidden = hideMore
    for (const [id, tasks] of Object.entries(data)) {
      const l = lists[id]
      if (l.count.textContent !== String(tasks.length)) {
        l.count.textContent = l.badge.textContent = String(tasks.length)
        l.empty.hidden = !!tasks.length || id === 'next' && !!x.b
        l.section.classList.toggle('filled', !!tasks.length)
        l.tab.classList.toggle('filled', !!tasks.length)
      }
      const shown = id === 'done' && !all ? tasks.slice(0, 12) : tasks
      shown.forEach((t, i) => {
        keep.add(t.key)
        if (!cards.has(t.key)) cards.set(t.key, card(id => x.go(id, 'canvas')))
        const item = cards.get(t.key)
        item.patch(t)
        if (l.body.children[i] !== item.node) l.body.insertBefore(item.node, l.body.children[i] || null)
      })
    }
    for (const [key, item] of cards) if (!keep.has(key)) { item.node.remove(); cards.delete(key) }
    if (grid.contains(active) && !active.getClientRects().length) lists[selected].tab.focus()
    else if (grid.contains(active) && active !== document.activeElement) active.focus({ preventScroll: true })
    for (const [node, before] of moving) {
      const after = node.getBoundingClientRect()
      if (before.width && after.width) node.animate([
        { transform: `translate(${before.left - after.left}px,${before.top - after.top}px)`, zIndex: 2 },
        { transform: 'none', zIndex: 2 }
      ], { duration: 340, easing: 'cubic-bezier(.2,.7,.2,1)' })
    }
  }
  update(x)
  return { update, close() { grid.getAnimations({ subtree: true }).forEach(a => a.cancel()) } }
}

export default { id: 'board', name: 'Board', scope: 'both', hint: 'To do, doing, needs you, done', icon: 'board', open }
