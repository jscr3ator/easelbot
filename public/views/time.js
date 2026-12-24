import { castOf } from '../views.js'
import { face } from '../face.js'
import { agentsOf, momentsOf, clock } from '../now.js'
import { tell, neat } from '../plain.js'
import { el, icon } from '../kit.js'

const kinds = {
  research: ['search', 'Research'], read: ['book', 'Reading'], write: ['pencil', 'Making'],
  run: ['play', 'Trying it out'], check: ['eye', 'Checking'], tool: ['plug', 'Using an app'],
  say: ['talk', 'Answer'], result: ['image', 'Picture'], think: ['deep', 'Thinking'],
  need: ['hand', 'Needs you'], ask: ['user', 'You asked']
}
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const px = n => n + 'px'
const picture = shot => el('img', { src: '/shots/' + encodeURIComponent(shot) + '.png', alt: '',
  loading: 'lazy', draggable: false, onerror: e => e.target.hidden = true })
const control = (title, glyph, onclick) => el('button', { title, 'aria-label': title, onclick }, icon(glyph))

export function groupSteps(steps) {
  const groups = []
  for (const m of steps) {
    const last = groups.at(-1)
    if (m.kind !== 'ask' && last?.kind === m.kind && last.steps[0].actor?.id === m.actor?.id && m.at - last.end < 45000) {
      last.steps.push(m)
      last.end = m.at
    } else groups.push({ kind: m.kind, at: m.at, end: m.at, steps: [m] })
  }
  return groups
}

export function lanesOf({ b, list, boards }) {
  const lanes = []
  for (const project of list) {
    const agents = agentsOf(project, boards), cast = castOf(project, boards)
    const make = (id, name, actor) => {
      const lane = { id, name, actor, steps: [], live: false, needs: [] }
      lanes.push(lane)
      return lane
    }
    const main = make(project.id, b ? cast().name : project.title, cast())
    main.project = !b
    const byId = new Map([[project.id, main]])
    const byActor = new Map([[main.actor.id, main]])
    for (const a of agents) {
      const actor = cast(a.id)
      const lane = b ? byActor.get(actor.id) || make(a.id,actor.name,actor) : main
      byActor.set(actor.id,lane)
      byId.set(a.id, lane)
      if (a.state === 'work') lane.live = true
      if (a.state === 'rest' && project.status === 'stopped') lane.stopped = true
      if (a.state === 'ask' || a.state === 'stuck') lane.needs.push(a.line)
    }
    for (const m of momentsOf(project, boards)) {
      const actor = cast(m.who, m.turn)
      const key = cast(m.who).id === actor.id ? m.who : JSON.stringify([m.who,actor.id])
      if (!byId.has(key)) {
        const lane = b ? byActor.get(actor.id) || make(key, actor.name, actor) : main
        byId.set(key,lane)
        byActor.set(actor.id,lane)
      }
      const lane = byId.get(key)
      const words = m.card && tell(m.card, project.dir)
      const title = words ? neat(m.busy ? words.doing : words.say) : m.title
      const pics = m.pics?.length ? m.pics : m.shot ? [{ shot: m.shot }] : []
      lane.steps.push({ id: JSON.stringify([m.who,m.turn,m.id]), at: m.at, actor: m.by ? null : actor, name: actor.name, by: m.by, kind: m.kind, title,
        pics: pics.filter(p => p.shot).map(p => ({ shot: p.shot, name: p.name || title })) })
    }
  }
  if (!b) lanes.sort((a, b) => (b.steps.at(-1)?.at || 0) - (a.steps.at(-1)?.at || 0))
  return lanes
}

export function recentLanes(lanes, now = Date.now()) {
  const cutoff = now - 7 * 86400000
  return lanes.filter(l => l.live || l.needs?.length || l.steps.at(-1)?.at >= cutoff)
}

// Items within a row never overlap. Jump straight to the first visible one.
export function visible(items, left, right) {
  let low = 0, high = items.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (items[mid].left + items[mid].width <= left) low = mid + 1
    else high = mid
  }
  const start = low
  while (low < items.length && items[low].left < right) low++
  return items.slice(start, low)
}

const rowHeight = 122, rulerHeight = 78
export function rowRange(top, height, count) {
  return [Math.floor(top / rowHeight), Math.min(count, Math.ceil((top + height - rulerHeight) / rowHeight))]
}

// Share a time scale across lanes. Reserve enough room for short steps to remain clickable.
export function layout(lanes, zoom) {
  const events = [], blocks = [], pauses = [], ticks = []
  const byRow = lanes.map(() => []), requests = []
  lanes.forEach((lane, row) => {
    for (const group of groupSteps(lane.steps)) {
      const block = { ...group, row, key: lane.id + '/' + group.steps[0].id, pictures: [] }
      blocks.push(block)
      byRow[row].push(block)
      group.steps.forEach((step, i) => events.push({ step, block, first: !i }))
    }
  })
  events.sort((a, b) => a.step.at - b.step.at)
  let left = 12, previous, edge = 0, tickEnd = 0, askEnd = 0
  const ends = new Map()
  for (const { step, block, first } of events) {
    const gap = step.at - (previous ?? step.at), row = block.row
    if (gap >= 120000) {
      const start = Math.max(edge, tickEnd, askEnd) + 8
      pauses.push({ left: start, width: 128, text: clock(gap).replace(' h 0 min', ' h') + ' pause' })
      left = start + 132
    } else left += gap * zoom / 500
    if (first) {
      left = Math.max(left, ends.get(row) || 0, step.kind === 'ask' ? askEnd : 0)
      block.left = left
      const long = step.kind === 'tool' || step.kind === 'run'
      block.width = zoom === .5 ? (long ? 116 : 96) : Math.round((long ? 144 : 120) * (.8 + .2 * zoom))
      if (step.actor && lanes[row].project) block.width = Math.max(120,block.width)
      if (step.kind === 'ask') {
        requests.push({ left, width: 210, title: step.title })
        askEnd = left + 220
      }
    }
    if (step.pics.length) {
      left = Math.max(left, block.nextPicture || 0)
      block.pictures.push({ left, width: 64, offset: left - block.left, shot: step.pics.at(-1).shot })
      block.nextPicture = left + 68
    }
    block.width = Math.max(block.width, left - block.left + (step.pics.length ? 66 : 32))
    ends.set(row, block.left + block.width + 6)
    edge = Math.max(edge, ends.get(row))
    if (left >= tickEnd) {
      tickEnd = left + (date.format(step.at) === date.format(events[0].step.at) ? 112 : 184)
      ticks.push({ left, at: step.at, width: tickEnd - left })
    }
    previous = step.at
  }
  return { blocks, byRow, requests, pauses, ticks, edge: Math.max(edge, askEnd, tickEnd), last: previous }
}

const shortTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })

export function feedOf(lanes) {
  const items = lanes.flatMap(lane => lane.steps.map(step => ({
    key: JSON.stringify([lane.id, step.id]), lane, step
  })))
  items.reverse().sort((a, b) => b.step.at - a.step.at)
  let day
  for (const item of items) {
    const stamp = new Date(item.step.at).toDateString()
    item.day = stamp !== day
    day = stamp
  }
  return items
}

// Heights start as estimates. Keep the first visible step still when earlier rows
// wrap differently, or when new work arrives above the reader.
export function feedRange(items, top, bottom) {
  let start = 0, end = items.length
  while (start < end) {
    const mid = (start + end) >>> 1
    if (items[mid].top + items[mid].height <= top) start = mid + 1
    else end = mid
  }
  while (end < items.length && items[end].top < bottom) end++
  return [start, end]
}

function uprightFeed(host, context) {
  const mounted = new Map()
  let items = []
  function position(anchor, offset) {
    let total = 0
    for (const item of items) {
      item.top = total
      total += item.height
    }
    host.style.height = px(total)
    if (anchor) host.parentNode.scrollTop = anchor.top + offset
  }
  function first(top) {
    return top > 0 && items[feedRange(items, top, top)[0]]
  }
  const sizes = new ResizeObserver(entries => {
    const top = host.parentNode.scrollTop, anchor = first(top)
    let changed = false
    for (const { target, contentRect } of entries) {
      const item = target.item
      if (contentRect.height && item.height !== contentRect.height) {
        item.height = contentRect.height
        changed = true
      }
    }
    if (changed) {
      position(anchor, top - (anchor?.top || 0))
      render()
    }
  })
  function make({ lane, step, day }) {
    const { at, pics, title, by, name } = step
    const portrait = step.actor && face(step.actor, 24, 'done')
    const actor = by || name
    const who = context().b || !actor || actor === lane.name ? actor || lane.name : lane.name + ' · ' + actor
    const gallery = el('div', { class: 'pictures' }, pics.map((p, i) =>
      el('button', { 'aria-label': 'Enlarge ' + p.name, onclick: () => context().see(pics, i, p.name) }, picture(p.shot))))
    return el('article', {}, day && el('h2', {}, date.format(at)),
      el('div', { class: 'event' }, el('time', { title: new Date(at).toLocaleString() }, shortTime.format(at)),
        el('div', {}, el('strong', { title: who }, portrait, el('span', {}, who)), el('div', { class: 'said', title }, title), gallery)))
  }
  function render() {
    const { scrollTop, clientHeight } = host.parentNode
    const [start, end] = feedRange(items, scrollTop - 240, scrollTop + clientHeight + 240)
    const shown = items.slice(start, end), keep = new Set(shown.map(item => item.key))
    for (const [key, node] of mounted) if (!keep.has(key)) {
      sizes.unobserve(node)
      node.remove()
      mounted.delete(key)
    }
    shown.forEach((item, i) => {
      let node = mounted.get(item.key)
      const data = item.data ??= JSON.stringify([item.lane.name, item.step, item.day])
      if (node?.data !== data) {
        const focused = node?.contains(document.activeElement) ? [...node.querySelectorAll('button')].indexOf(document.activeElement) : -1
        if (node) { sizes.unobserve(node); node.remove() }
        node = make(item)
        node.data = data
        mounted.set(item.key, node)
        sizes.observe(node)
        if (focused >= 0) {
          host.insertBefore(node,host.children[i] || null)
          node.querySelectorAll('button')[focused]?.focus({preventScroll:true})
        }
      }
      node.item = item
      node.style.top = px(item.top)
      if (host.children[i] !== node) host.insertBefore(node, host.children[i] || null)
    })
  }
  function update(lanes) {
    const top = host.parentNode.scrollTop, anchor = first(top)
    const previous = new Map(items.map(item => [item.key, item]))
    items = feedOf(lanes)
    for (const item of items) {
      const old = previous.get(item.key)
      // A new first step takes over the date heading from the old one.
      item.height = old ? old.height + 40 * (Number(item.day) - Number(old.day))
        : 80 + (item.day ? 40 : 0) + (item.step.pics.length ? 76 : 0)
    }
    position(anchor && items.find(item => item.key === anchor.key), top - (anchor?.top || 0))
    render()
  }
  return { update, render, close: () => sizes.disconnect() }
}

export default {
  id: 'time', name: 'Timeline', scope: 'both', hint: 'Who did what, and when', icon: 'clock',
  open(root, x) {
    let liveStart, zoom = 1, lanes, signature, plan, selected, active, drag, suppress
    let expanded = false, labelKey, frame, follow = true
    const older = el('button', { class: 'older', onclick: () => {
      expanded = !expanded
      update(x)
    } })
    const nodes = new Map(), rows = new Map()
    const scale = el('span'), minus = control('Zoom out', 'minus', () => resize(-1))
    const plus = control('Zoom in', 'plus', () => resize(1))
    const summary = el('strong')
    const corner = el('div', { class: 'name' })
    const ruler = el('div', { class: 'ruler' }, corner), marks = el('div', { class: 'marks' })
    const now = el('div', { class: 'now' }, el('span', {}, 'Now'))
    const tracks = el('div', { class: 'tracks' })
    const canvas = el('div', { class: 'canvas' }, ruler, tracks, marks, now)
    const empty = el('div', { class: 'empty' }, 'No steps yet')
    const scroller = el('div', { class: 'scroll', tabIndex: 0, 'aria-label': 'Timeline' }, canvas, empty)
    const heading = el('strong'), list = el('div')
    function dismiss() {
      const target = nodes.get(selected)?.button || scroller
      choose(null)
      target.focus({ preventScroll: true })
    }
    const close = control('Close steps', 'x', dismiss)
    const panel = el('section', { hidden: true }, el('header', {}, heading, close), list)
    root.onkeydown = e => {
      if (e.key === 'Escape' && selected) { e.stopPropagation(); dismiss() }
    }
    const header = el('header', {}, summary, older, minus, scale, plus)
    const stream = el('div', { class: 'stream', hidden: true })
    scroller.prepend(stream)
    const feed = uprightFeed(stream, () => x)
    let narrow, closed = false
    root.append(header, scroller, panel)

    function choose(key) {
      const same = selected === key
      if (!same) nodes.get(selected)?.button.setAttribute('aria-pressed', 'false')
      selected = key
      const entry = nodes.get(key)
      const block = key && plan.blocks.find(b => b.key === key)
      panel.hidden = !block
      if (!block) { selected = null; list.replaceChildren(); return }
      entry?.button.setAttribute('aria-pressed', 'true')
      const { steps, kind, row: rowIndex } = block
      heading.textContent = lanes[rowIndex].name + ' · ' + kinds[kind][1]
      heading.title = heading.textContent
      const pictures = steps.flatMap(s => s.pics)
      if (!same) {
        list.replaceChildren()
        panel.scrollTop = 0
      }
      let index = 0
      steps.forEach((s, i) => {
        let row = list.children[i]
        if (!row) {
          row = el('div', { class: 'step' }, el('time'), el('span'), el('div', { class: 'pictures' }))
          list.append(row)
        }
        const [stamp, description, gallery] = row.children
        stamp.title = new Date(s.at).toLocaleString()
        stamp.textContent = time.format(s.at)
        const text = (s.by ? s.by + ' · ' : !x.b ? s.name + ' · ' : '') + s.title
        if (row.text !== text || row.actor !== s.actor?.look) {
          row.text = text
          row.actor = s.actor?.look
          description.replaceChildren(...(s.actor ? [face(s.actor,24,'done')] : []), text)
        }
        s.pics.forEach((p, j) => {
          let item = gallery.children[j]
          if (!item) {
            item = el('button', { onclick: () => item.openPicture() })
            gallery.append(item)
          }
          const number = index++
          item.openPicture = () => x.see(pictures, number, p.name)
          item.setAttribute('aria-label', 'Enlarge ' + p.name)
          if (item.shot !== p.shot) {
            item.shot = p.shot
            item.replaceChildren(picture(p.shot))
          }
        })
        while (gallery.children.length > s.pics.length) gallery.lastChild.remove()
      })
      while (list.children.length > steps.length) list.lastChild.remove()
    }
    function moveNow() {
      if (narrow || document.hidden || !plan) return
      const seconds = Math.max(0, (Date.now() - Math.max(plan.last || 0, liveStart || 0)) / 1000)
      const at = plan.edge + 14 + (active ? zoom * Math.min(seconds, 120) * 2 : 0)
      now.style.transform = 'translateX(' + px(at) + ')'
      canvas.style.width = px(corner.offsetWidth + at + (now.hidden ? 8 : 60))
      if (follow && !tracks.contains(document.activeElement) && !selected) scroller.scrollLeft = scroller.scrollWidth
      render()
    }
    function paint(initial = false) {
      plan = layout(lanes, zoom)
      if (initial && x.b && plan.edge + (active ? 74 : 22) > scroller.clientWidth - corner.offsetWidth) {
        zoom = .5
        plan = layout(lanes, zoom)
      }
      canvas.classList.toggle('compact', zoom === .5)
      scale.textContent = Math.round(zoom * 100) + '%'
      minus.disabled = zoom <= .5
      plus.disabled = zoom >= 4
      tracks.style.height = px(lanes.length * rowHeight)
      labelKey = null
      moveNow()
      if (selected) choose(selected)
    }
    function render() {
      if (narrow) return feed.render()
      if (!plan) return
      const left = scroller.scrollLeft, right = left + scroller.clientWidth - corner.offsetWidth
      const [start, end] = rowRange(scroller.scrollTop, scroller.clientHeight, lanes.length)
      const ticks = visible(plan.ticks, left, right)
      const pauses = visible(plan.pauses, left, right)
      const requests = visible(plan.requests, left, right)
      const key = [ticks[0]?.left,ticks.length,pauses[0]?.left,pauses.length,requests[0]?.left,requests.length].join()
      if (labelKey !== key) {
        labelKey = key
        const labels = [], lines = []
        summary.textContent = ticks.length ? date.format(ticks[0].at) : plan.last ? date.format(plan.last) : 'Timeline'
        summary.title = summary.textContent
        for (const tick of ticks) {
          const day = date.format(tick.at)
          labels.push(el('time', { style: { left: px(tick.left) }, title: new Date(tick.at).toLocaleString() },
            (day === summary.textContent ? '' : day + ' · ') + time.format(tick.at)))
        }
        for (const p of pauses) {
          labels.push(el('span', { class: 'gap', style: { left: px(p.left) } }, icon('fold'), p.text))
          lines.push(el('i', { class: 'break', style: { left: px(p.left + 60) } }))
        }
        for (const {left, title} of requests) {
          labels.push(el('span', { class: 'request', title, style: { left: px(left) } }, '“' + title + '”'))
          lines.push(el('i', { style: { left: px(left) } }))
        }
        ruler.replaceChildren(corner, el('div', { class: 'labels' }, labels))
        marks.replaceChildren(...lines)
      }
      const seen = new Set(), keep = new Set()
      for (let i = start; i < end; i++) {
        const lane = lanes[i]
        keep.add(lane.id)
        let row = rows.get(lane.id)
        if (!row) {
          const name = el('div', { class: 'name' })
          row = { name, node: el('div', { class: 'lane' }, name) }
          rows.set(lane.id, row)
        }
        if (!row.node.parentNode) tracks.append(row.node)
        row.node.style.top = px(i * rowHeight)
        const state = JSON.stringify([lane.name, lane.actor, lane.live, lane.needs, lane.stopped])
        if (state !== row.state) {
          row.state = state
          row.name.title = [lane.name, ...lane.needs].join(' · ')
          const actor = lane.actor
          row.name.replaceChildren(el('b', { title: lane.name }, lane.name))
          if (actor && (lane.steps.length || lane.live || lane.needs.length)) row.name.prepend(face(actor,28,lane.live ? 'busy' : 'done'))
          if (lane.stopped) row.name.append(el('span', {}, 'Stopped'))
          if (lane.needs.length) row.name.append(el('span', { class: 'attention', title: lane.needs.join(' · ') }, icon('hand'), 'Needs you'))
          else if (lane.live) row.name.append(el('span', {}, 'Working'))
        }
      }
      for (const [key, row] of rows) if (!keep.has(key)) { row.node.remove(); rows.delete(key) }
      for (let i = start; i < end; i++) for (const block of visible(plan.byRow[i], left, right)) {
        const { key, kind, width, steps, pictures } = block
        seen.add(key)
        const lane = rows.get(lanes[block.row].id).node
        let entry = nodes.get(key)
        if (!entry) {
          const button = el('button', { class: 'block', 'aria-pressed': String(selected === key), onclick: () => { choose(key); close.focus({preventScroll:true}) } })
          lane.append(button)
          entry = { button }
          nodes.set(key, entry)
        }
        const { button } = entry
        const previews = visible(pictures, left, right)
        if (entry.block === block && entry.first === previews[0] && entry.count === previews.length) continue
        entry.block = block
        entry.first = previews[0]
        entry.count = previews.length
        const data = JSON.stringify([kind, steps, previews])
        if (entry.data !== data) {
          entry.data = data
          const [glyph, word] = kinds[kind]
          button.dataset.kind = kind
          button.title = steps.map(s => (s.by || s.name) + ' · ' + s.title).join('\n')
          button.setAttribute('aria-label', button.title)
          button.replaceChildren(el('span', {}, !x.b && steps[0].actor ? face(steps[0].actor,20,'done') : icon(glyph), word),
            ...previews.map(p => {
              const img = picture(p.shot)
              img.style.left = px(p.offset)
              return img
            }))
        }
        button.style.left = px(block.left)
        button.style.width = px(width)
      }
      for (const [key, entry] of nodes) if (!seen.has(key)) { entry.button.remove(); nodes.delete(key) }
    }
    scroller.addEventListener('scroll', () => {
      if (closed) return
      if (!narrow) follow = scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 1
      if (!frame) frame = requestAnimationFrame(() => { frame = null; render() })
    })
    function update(value) {
      x = value
      const all = lanesOf(x), recent = x.b ? all : recentLanes(all)
      older.hidden = recent.length === all.length
      const next = expanded ? all : recent
      const key = JSON.stringify([!!x.b, expanded, older.hidden, next])
      if (key === signature) return
      const initial = !signature
      signature = key
      lanes = next
      older.textContent = expanded ? 'Hide older projects' : 'Show older projects'
      corner.textContent = x.b ? 'Agent' : 'Project'
      active = lanes.some(l => l.live)
      liveStart = active ? liveStart || Date.now() : null
      empty.hidden = active || lanes.some(l => l.steps.length || l.needs.length)
      empty.textContent = !expanded && !older.hidden ? 'No work in the last 7 days' : 'No steps yet'
      now.hidden = !active
      if (narrow) {
        header.hidden = older.hidden
        empty.hidden = lanes.some(l => l.steps.length)
        if (!empty.hidden && active) empty.textContent = 'Working'
        feed.update(lanes)
      } else { canvas.hidden = false; paint(initial) }
      if (!narrow) {
        header.hidden = !empty.hidden && older.hidden
        canvas.hidden = !empty.hidden
      }
    }
    function resume() { if (!document.hidden) moveNow() }
    function resize(direction, anchor = scroller.clientWidth / 2) {
      const next = Math.min(4, Math.max(.5, zoom * 2 ** direction))
      if (zoom === next) return
      const offset = Math.max(0, anchor - corner.offsetWidth)
      const fraction = (scroller.scrollLeft + offset) / (plan.edge || 1)
      follow = false
      zoom = next
      paint()
      scroller.scrollLeft = fraction * plan.edge - offset
      render()
    }
    // Buttons outside the visible window do not exist yet. Pan to them before moving focus.
    scroller.onkeydown = e => {
      if (narrow || !e.target.matches('.block')) return
      const current = [...nodes.values()].find(n => n.button === e.target)?.block
      const dir = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity }[e.key]
      if (!current || !dir) return
      e.preventDefault()
      const row = plan.byRow[current.row]
      const target = row[Math.max(0,Math.min(row.length-1,row.indexOf(current)+dir))]
      follow = false
      scroller.scrollLeft = target.left - 8
      render()
      nodes.get(target.key)?.button.focus({preventScroll:true})
    }
    scroller.addEventListener('wheel', e => {
      if (narrow) return
      if (e.ctrlKey) {
        e.preventDefault()
        resize(Math.sign(-e.deltaY), e.clientX - scroller.getBoundingClientRect().left)
      } else if (!e.deltaX && scroller.scrollWidth > scroller.clientWidth && (e.shiftKey || scroller.scrollHeight <= scroller.clientHeight)) {
        e.preventDefault()
        scroller.scrollLeft += e.deltaY
      }
    }, { passive: false })
    scroller.addEventListener('pointerdown', e => {
      suppress = false
      if (!narrow && e.pointerType === 'mouse' && !e.button) drag = { x: e.clientX, left: scroller.scrollLeft }
    })
    scroller.addEventListener('pointermove', e => {
      if (!drag || !(e.buttons & 1) || Math.abs(e.clientX - drag.x) < 5 && !suppress) return
      suppress = true
      scroller.setPointerCapture(e.pointerId)
      scroller.scrollLeft = drag.left + drag.x - e.clientX
    })
    scroller.addEventListener('click', e => { if (suppress && e.detail) e.stopPropagation() }, true)
    scroller.addEventListener('pointerup', () => drag = null)
    function arrange() {
      const upright = root.getBoundingClientRect().width < 620
      if (upright === narrow) return narrow ? feed.render() : moveNow()
      narrow = upright
      signature = drag = suppress = null
      follow = true
      choose(null)
      scroller.classList.toggle('upright', narrow)
      canvas.hidden = summary.hidden = minus.hidden = plus.hidden = scale.hidden = narrow
      stream.hidden = !narrow
      header.hidden = false
      scroller.scrollTop = scroller.scrollLeft = 0
      if (narrow) {
        tracks.replaceChildren()
        rows.clear()
        nodes.clear()
        list.replaceChildren()
      } else feed.update([])
      update(x)
    }
    const observer = new ResizeObserver(arrange)
    observer.observe(root)
    observer.observe(scroller)
    document.addEventListener('visibilitychange', resume)
    arrange()
    return { update, close() {
      closed = true
      root.onkeydown = null
      cancelAnimationFrame(frame)
      observer.disconnect()
      feed.close()
      document.removeEventListener('visibilitychange', resume)
    } }
  }
}
