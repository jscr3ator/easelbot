// One screen per person. A missing picture still leaves a name and status.
import { agentsOf, doings, sheetOf } from '../now.js'
import { el, icon } from '../kit.js'
import { face } from '../face.js'
import { castOf } from '../views.js'

const rank = { ask: 0, stuck: 1, work: 2, done: 3, rest: 4 }
function screens(x) {
  if (x.b && !x.b.turns?.length && !x.b.team?.length && !x.b.frames?.length && !x.b.asks?.length && x.b.status === 'idle') return []
  return x.list.filter(b => !b.archived).flatMap(b => {
    const team = agentsOf(b, x.boards), cast = castOf(b, x.boards)
    const active = team.filter(a => rank[a.state] <= 2)
    return (x.b ? team : active.length ? active : team.slice(0, 1)).map(a => ({
      ...a, actor: cast(a.id), project: x.b ? '' : b.title, at: b.updated,
      stopped: (a.lead ? b.status : a.helper.state) === 'stopped'
    }))
  }).sort((a,b) => x.b ? 0 : rank[a.state] - rank[b.state] || b.at - a.at)
}

export default { id: 'wall', name: 'Wall', hint: 'Everyone’s screen, side by side', icon: 'desktop', scope: 'both', open(root, x) {
  const grid = el('div', { class: 'wl-g' }), empty = el('p', { class: 'vw-none' }, 'No projects yet')
  const kept = new Map()
  root.append(el('div', { class: 'wl' }, grid, empty))
  function make() {
    const none = el('span', { class: 'wl-n' }, icon('desktop')), sheet = el('pre', { class: 'sheet' })
    const img = el('img', { alt: '', loading: 'lazy', onerror() { img.hidden = true; none.hidden = false } })
    const name = el('b'), line = el('small'), state = el('em'), portrait = el('span', { class: 'portrait' })
    const way = el('div', { class: 'way-b', 'aria-hidden': 'true' })
    const node = el('button', { type: 'button', class: 'wl-t', onclick: () => x.go(k.board, 'canvas') },
      el('span', { class: 'wl-p' }, img, none, sheet), el('span', { class: 'wl-x' },
        portrait, el('span', {}, name, line), state), way)
    const k = { node, img, none, sheet, name, line, state, portrait, way }
    return k
  }
  function fill(k, a) {
    k.board = a.board || a.main
    const paper = a.shot ? '' : sheetOf(x.boards.get(k.board))?.text || ''
    const sig = JSON.stringify([a.actor, a.project, a.line, a.shot, a.state, a.stopped, a.started, a.doing, a.parts, a.ai, paper])
    if (sig === k.sig) return
    k.sig = sig
    k.node.className = 'wl-t is-' + a.state
    const status = a.stopped ? 'Stopped' : a.state === 'rest' && !a.started ? 'Not started' : doings[a.doing] || doings[a.state]
    k.name.textContent = k.name.title = a.project || a.actor.name
    const detail = a.line === doings[a.state] || a.line === status ? '' : a.line
    k.line.textContent = k.line.title = [a.project && a.actor.name, a.ai, detail].filter(Boolean).join(' · ')
    k.state.textContent = status
    const identity = JSON.stringify([a.actor,a.state])
    if (k.identity !== identity) {
      k.identity = identity
      k.portrait.replaceChildren(face(a.actor, 34, a.state === 'work' ? 'busy' : a.state))
    }
    if (a.shot !== k.shot || k.paper !== paper) {
      k.shot = a.shot
      k.paper = paper
      k.img.hidden = !a.shot
      k.none.hidden = !!a.shot || !!paper
      k.sheet.hidden = !paper
      k.sheet.textContent = paper
      if (a.shot) k.img.src = '/shots/' + encodeURIComponent(a.shot) + '.png'
      else k.img.removeAttribute('src')
    }
    const parts = a.parts.map(p => p.state).join()
    if (k.parts !== parts) {
      k.parts = parts
      k.way.replaceChildren(...a.parts.map(p => el('i', { class: p.state === 'done' ? 'done' : p.state === 'now' ? 'now' : '' })))
    }
  }
  function update(y) {
    x = y
    const list = screens(x), ids = new Set(), active = document.activeElement
    empty.hidden = !!list.length
    if (!list.length && x.b) empty.textContent = 'No work yet'
    list.forEach((a,i) => {
      const id = JSON.stringify([a.main,a.id]), k = kept.get(id) || make()
      kept.set(id,k)
      ids.add(id)
      fill(k,a)
      if (grid.children[i] !== k.node) grid.insertBefore(k.node, grid.children[i] || null)
    })
    for (const [id,k] of kept) if (!ids.has(id)) { k.node.remove(); kept.delete(id) }
    if (grid.contains(active) && active !== document.activeElement) active.focus({preventScroll:true})
    grid.dataset.n = Math.min(list.length,5)
  }
  update(x)
  return { update, close() {} }
} }
