import { agentsOf, clock, momentsOf, turnsOf } from '../now.js'
import { el, icon } from '../kit.js'
import { castOf } from '../views.js'
import { face } from '../face.js'

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const states = { work: 'Working', ask: 'Needs you', stuck: 'Needs you', done: 'Finished', rest: 'Paused' }

export default { id: 'list', name: 'List', hint: 'Every step as one line, easy to search', icon: 'rows', scope: 'both', open(root, x) {
  const q = el('input', { type: 'search', placeholder: x.b ? 'Search steps' : 'Search projects', 'aria-label': 'Search', oninput: reset })
  const only = el('button', { type: 'button', class: 'btn slim', 'aria-pressed': 'false', onclick() {
    short = !short
    only.setAttribute('aria-pressed', String(short))
    reset()
  } }, 'Key steps')
  const rows = el('div', { class: 'ls-r' }), empty = el('p', { class: 'vw-none' })
  const more = el('button', { class: 'btn', onclick() {
    const first = most
    most += 300
    update(x)
    const item = rows.children[first]
    if (item) { item.tabIndex = -1; item.focus() }
  } }, 'Show more')
  const head = el('div', { class: 'ls-i head', 'aria-hidden': 'true' }, el('span', { class: 'tx' }, 'Project'),
    el('span', { class: 'ls-s' }, 'Now'), el('span', { class: 'ls-n' }, 'Requests'), el('span', { class: 'ls-n' }, 'Worked'), el('time', {}, 'Last change'))
  const box = el('div', { class: 'ls' }, el('div', { class: 'ls-h' }, q, x.b && only), rows)
  root.append(box)
  const kept = new Map()
  let short = false, most = 200
  function reset() { most = 200; box.scrollTop = 0; update(x) }
  function update(y) {
    x = y
    const w = q.value.trim().toLowerCase(), keep = new Set(), active = document.activeElement
    let i = 0
    function put(node) {
      if (rows.children[i] !== node) rows.insertBefore(node, rows.children[i] || null)
      i++
    }
    function row(key, data, contents) {
      keep.add(key)
      const sig = JSON.stringify(data)
      let item = kept.get(key)
      if (item?.sig !== sig) {
        const node = item?.node || el(data.shot || !x.b ? 'button' : 'div')
        node.className = 'ls-i ' + data.state
        node.replaceChildren(...contents().filter(Boolean))
        if (node.tagName === 'BUTTON') node.onclick = x.b ? () => x.see([{shot:data.shot,name:data.title}],0,data.title) : () => x.go(key)
        item = { node, sig }
        kept.set(key,item)
      }
      put(item.node)
    }
    let hasMore = false
    const quiet = x.b ? !x.b.turns?.length : !x.list.length
    box.firstChild.hidden = quiet && !w
    if (x.b) {
      const cast = castOf(x.b,x.boards)
      let count = 0
      for (const m of momentsOf(x.b,x.boards).reverse()) {
        if (m.kind === 'result' || short && !['ask','say','write'].includes(m.kind)) continue
        const actor = m.by ? null : cast(m.who,m.turn)
        const title = m.by ? m.by + ': ' + m.title : m.title, name = actor?.name || ''
        if (w && !(title + ' ' + name).toLowerCase().includes(w)) continue
        if (++count > most) { hasMore = true; break }
        const state = m.kind + (m.failed ? ' bad' : '')
        row(JSON.stringify([m.who,m.turn,m.id,!!m.shot]), { title, actor, state, shot:m.shot, at:m.at, busy:m.busy }, () => [
          el('time', {title:new Date(m.at).toLocaleString()}, time.format(m.at)),
          actor ? face(actor,26,m.busy ? 'busy' : 'done') : icon('user'),
          el('span', { class:'tx' }, el('b', {title}, title), actor && el('small', {title:name}, name, m.failed ? ' · Failed' : '')),
          m.shot && el('img', {src:'/shots/'+encodeURIComponent(m.shot)+'.png',alt:'',loading:'lazy',onerror:e=>e.target.hidden=true})
        ])
      }
    } else {
      if (!quiet) put(head)
      else head.remove()
      for (const b of x.list.filter(b => !b.archived).sort((a,b) => b.updated-a.updated)) {
        const team = agentsOf(b,x.boards), a = team.find(a => ['ask','stuck'].includes(a.state)) || team.find(a => a.state === 'work') || team[0]
        const turns = turnsOf(b), actor = castOf(b,x.boards)(a.id)
        if (w && ![b.title,actor.name,...turns.map(t => t.text)].join(' ').toLowerCase().includes(w)) continue
        const worked = turns.reduce((n,t) => n+(t.took||0),0)
        const status = a.state === 'rest' ? b.status === 'stopped' ? 'Stopped' : 'Not started' : states[a.state]
        const line = [turns.length && actor.name, turns.length && a.ai, ['work','ask'].includes(a.state) && a.line].filter(Boolean).join(' · ')
        row(b.id,{state:a.state,actor,status,line,title:b.title,at:b.updated,n:turns.length,worked},()=>[
          turns.length ? face(actor,30,a.state==='work'?'busy':a.state) : icon('folder'),
          el('span',{class:'tx'},el('b',{title:b.title},b.title),line && el('small',{title:line},line)),
          el('span',{class:'ls-s'},status), el('span',{class:'ls-n'},String(turns.length)),
          el('span',{class:'ls-n'},worked>=1000 ? clock(worked) : ''),el('time',{},day.format(b.updated))
        ])
      }
    }
    for (const [key,item] of kept) if (!keep.has(key)) { item.node.remove(); kept.delete(key) }
    if (!keep.size) {
      empty.textContent = w ? 'Nothing found' : x.b ? 'No steps yet' : 'No projects yet'
      put(empty)
    } else empty.remove()
    if (hasMore) put(more)
    else more.remove()
    if (rows.contains(active) && document.activeElement !== active) active.focus({preventScroll:true})
  }
  update(x)
  return { update, close() {} }
} }
