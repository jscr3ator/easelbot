import { castOf } from '../views.js'
import { face } from '../face.js'
import { filesOf } from '../now.js'
import { changed } from '../plain.js'
import { el, icon } from '../kit.js'

export function part(path) {
  if (/(^|[./_-])(__tests__|tests?|spec)([./_-]|$)/i.test(path)) return 'Tests'
  if (/(^|[./_-])(config|settings|package|tsconfig|env|gitignore|vite)([./_-]|$)|\.(toml|ini|ya?ml)$/i.test(path)) return 'Settings'
  if (/\.(html?|vue|svelte|astro|php)$/i.test(path)) return 'Pages'
  if (/\.(s?css|sass|less|woff2?|ttf)$/i.test(path)) return 'Looks'
  if (/\.(png|svg|gif|jpe?g|webp|ico|avif|bmp)$/i.test(path)) return 'Pictures'
  if (/\.(jsonl?|csv|tsv|sql|sqlite|db|xml)$/i.test(path)) return 'Data'
  if (/\.(mdx?|txt|pdf|docx?|rst)$/i.test(path) || /^(readme|license)$/i.test(path)) return 'Texts'
  return 'Behaviour'
}

export function label(path) {
  const base = path.split('/').pop().replace(/\.[^.]+$/, '').replace(/[-_.]+/g, ' ').trim()
  const name = base.charAt(0).toUpperCase() + base.slice(1)
  if (part(path) === 'Pages') return /^index$/i.test(base) ? 'Home page' : name + ' page'
  if (/\.(s?css|sass|less)$/i.test(path)) return 'Look and colours'
  return name || path
}

export function connections(files) {
  const paths = new Set(files.map(f => f.path)), names = new Map(), edges = []
  for (const f of files) names.set(f.name, names.has(f.name) ? null : f.path)
  for (const f of files) {
    if (part(f.path) !== 'Pages') continue
    const seen = new Set()
    for (const s of f.steps) {
      if (s.failed || s.card.op === 'read') continue
      // Match whole local references. Never guess between duplicate basenames.
      for (const token of (s.card.text || '').split(/[\s"'<>=(`),;]+/)) {
        const ref = token.split(/[?#]/)[0]
        if (!ref.includes('.') || ref.includes(':') || ref.startsWith('//')) continue
        const bits = ref.startsWith('/') ? [] : f.path.split('/').slice(0, -1)
        for (const bit of ref.split('/')) {
          if (bit === '..') bits.pop()
          else if (bit && bit !== '.') bits.push(bit)
        }
        const path = bits.join('/')
        const target = paths.has(path) ? path : !ref.includes('/') && names.get(ref)
        if (target && target !== f.path) seen.add(target)
      }
    }
    for (const target of seen) edges.push([f.path, target])
  }
  return edges
}

export function groupsOf(files) {
  const groups = new Map()
  for (const { path } of files) {
    const key = part(path)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(path)
  }
  return groups
}

// Two wings share a fixed grid. Reserve existing places before filling free slots.
export function layout(files, previous = new Map()) {
  const nodes = new Map([['', { x: 0, y: 0, kind: 'project' }]])
  const groups = groupsOf(files), used = new Set(), sides = [[], []], heights = [0, 0]
  function put(key, n) {
    nodes.set(key, n)
    used.add(n.x + ',' + n.y)
  }
  for (const [key, paths] of groups) {
    const old = previous.get(key)
    const side = old ? Number(old.x > 0) : Number(heights[0] > heights[1])
    const rows = Math.min(12, paths.length)
    sides[side].push({ key, rows })
    heights[side] += rows + 1
    if (old) put(key, old)
    for (const path of paths) if (previous.has('/' + path)) put('/' + path, previous.get('/' + path))
  }
  sides.forEach((side, index) => {
    const sign = index ? 1 : -1
    let start = -Math.floor((heights[index] - 1) / 2)
    for (const { key, rows } of side) {
      let y = (start + Math.floor(rows / 2)) * 84
      start += rows + 1
      if (!nodes.has(key)) {
        while (used.has(sign * 186 + ',' + y)) y += 84
        put(key, { x: sign * 186, y, kind: 'part' })
      }
      const slots = []
      for (let col = 0; col <= Math.ceil(files.length / 10); col++) {
        for (let row = -6; row < 6; row++) {
          slots.push({ x: sign * (390 + col * 254), y: nodes.get(key).y + row * 84,
            cost: col * 7 + Math.abs(row + .1) })
        }
      }
      slots.sort((a, b) => b.cost - a.cost)
      for (const path of groups.get(key)) {
        if (nodes.has('/' + path)) continue
        let slot
        do { slot = slots.pop() } while (used.has(slot.x + ',' + slot.y))
        put('/' + path, { ...slot, path, kind: 'file' })
      }
    }
  })
  return nodes
}

export function visibleConnections(edges, hovered, focused, selected) {
  const active = hovered ?? focused ?? selected
  return active ? edges.filter(([a,b]) => a === active || b === active) : []
}

// Border-box dimensions match the three node styles.
const halfWidth = { project:94, part:58, file:111 }
const halfHeight = { project:30, part:20, file:33 }
export function fitMap(positions, width, height) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  for (const {x,y,kind} of positions.values()) {
    left = Math.min(left, x - halfWidth[kind])
    right = Math.max(right, x + halfWidth[kind])
    top = Math.min(top, y - halfHeight[kind])
    bottom = Math.max(bottom, y + halfHeight[kind])
  }
  const zoom = Math.min(1.15, Math.max(1,width-48)/(right-left), Math.max(1,height-48)/(bottom-top))
  return { zoom, dx:(width-(left+right)*zoom)/2, dy:(height-(top+bottom)*zoom)/2 }
}

// Turn in the gap between columns. Later columns also need a horizontal
// run in the 18px aisle between file rows.
export function branch(a, b) {
  const sign = Math.sign(b.x)
  const start = a.x + sign * halfWidth[a.kind], end = b.x - sign * halfWidth[b.kind]
  const mid = (start + end) / 2
  if (Math.abs(b.x) <= 390)
    return `M${start} ${a.y} C${mid} ${a.y} ${mid} ${b.y} ${end} ${b.y}`
  const aisle = b.y + (a.y > b.y ? 42 : -42)
  return `M${start} ${a.y} H${sign*261} V${aisle} H${end-sign*16} V${b.y} H${end}`
}

const button = (name, onclick, symbol) => el('button', { title: name, 'aria-label': name, onclick }, symbol ? icon(symbol) : name)
const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag)
const setText = (e, value) => { if (e.textContent !== value) e.textContent = value }

function open(root, x) {
  let files = [], positions = new Map(), selected, zoom = 1, dx = 0, dy = 0, fitted = true, drag
  const elements = new Map(), history = new Map(), links = svg('svg')
  links.setAttribute('aria-hidden', 'true')
  const world = el('div', { class: 'world' }, links)
  const stage = el('div', { class: 'surface', tabIndex: 0, 'aria-label': 'Project map. Arrow keys move, plus and minus zoom, zero fits.' }, world)
  const heading = el('strong'), pathText = el('div'), steps = el('ol')
  const closeButton = button('Close details', () => {
    const node = elements.get('/' + selected)
    select(null)
    node?.focus({ preventScroll: true })
  }, 'x')
  const panel = el('aside', { hidden: true }, el('header', {}, heading, closeButton), pathText,
    button('Change something here', () => x.tell('In ' + selected + ': ')), steps)
  root.onkeydown = e => {
    if (e.key === 'Escape' && selected) { e.stopPropagation(); closeButton.click() }
  }
  const level = el('span')
  const controls = el('div', { class: 'controls' }, button('Zoom out', () => scale(.8), 'minus'), level,
    button('Zoom in', () => scale(1.25), 'plus'), button('Fit', fit))
  const empty = el('p', {class:'vw-none'}, 'No files yet')
  root.append(el('div', { class: 'panes' }, el('div', { class: 'workspace' }, controls, stage, empty), panel))

  const instructions = stage.getAttribute('aria-label')
  let narrow
  function arrange() {
    const upright = root.getBoundingClientRect().width < 620
    if (upright !== narrow) {
      narrow = upright
      drag = hovered = focused = null
      controls.hidden = narrow
      stage.classList.toggle('upright', narrow)
      stage.setAttribute('aria-label', narrow ? 'Project map' : instructions)
      stage.scrollTop = 0
      wiring = null
      update(x)
      if (narrow && selected) reveal(selected)
    }
    if (fitted) fit()
    else if (selected && !narrow) reveal(selected)
  }
  function paint() {
    world.style.transform = `translate(${dx}px,${dy}px) scale(${zoom})`
    setText(level, Math.round(100 * zoom) + '%')
  }
  function fit() {
    if (narrow || !stage.clientWidth || !stage.clientHeight) return
    const view = fitMap(positions, stage.clientWidth, stage.clientHeight)
    zoom = view.zoom
    dx = view.dx
    dy = view.dy
    fitted = true
    paint()
  }
  function scale(factor, px = stage.clientWidth / 2, py = stage.clientHeight / 2) {
    const next = Math.min(3, Math.max(.025, zoom * factor))
    dx = px + (dx - px) * next / zoom
    dy = py + (dy - py) * next / zoom
    zoom = next
    fitted = false
    paint()
  }
  function reveal(path) {
    if (narrow) {
      elements.get('/' + path)?.scrollIntoView({ block: 'nearest' })
      return
    }
    const n = positions.get('/' + path)
    if (!n) return
    const w = stage.clientWidth, h = stage.clientHeight
    if (zoom >= .9 && Math.abs(dx + zoom * n.x - w / 2) + 120 * zoom < w / 2 &&
        Math.abs(dy + zoom * n.y - h / 2) + 40 * zoom < h / 2) return
    fitted = false
    zoom = Math.max(1, zoom)
    dx = w / 2 - n.x * zoom
    dy = h / 2 - n.y * zoom
    paint()
  }
  stage.onwheel = e => {
    if (narrow) return
    e.preventDefault()
    const r = stage.getBoundingClientRect()
    scale(Math.exp(-Math.sign(e.deltaY) * .15), e.clientX - r.left, e.clientY - r.top)
  }
  stage.onpointerdown = e => {
    if (narrow) return
    if (e.button || !e.isPrimary) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx, dy }
  }
  stage.onpointermove = e => {
    if (drag?.id !== e.pointerId || !e.buttons) return
    const a = e.clientX - drag.x, b = e.clientY - drag.y
    if (Math.hypot(a, b) < 5 && !drag.moved) return
    drag.moved = true
    stage.setPointerCapture(e.pointerId)
    fitted = false
    dx = drag.dx + a
    dy = drag.dy + b
    paint()
  }
  stage.onpointerup = stage.onpointercancel = () => { drag = null }
  stage.onkeydown = e => {
    if (narrow) return
    const move = { ArrowLeft: [70, 0], ArrowRight: [-70, 0], ArrowUp: [0, 70], ArrowDown: [0, -70] }[e.key]
    if (move) { fitted = false; dx += move[0]; dy += move[1]; paint() }
    else if (e.key === '+' || e.key === '=') scale(1.25)
    else if (e.key === '-') scale(.8)
    else if (e.key === '0') fit()
    else return
    e.preventDefault()
  }
  const observer = new ResizeObserver(arrange)
  observer.observe(root)
  observer.observe(stage)

  function details() {
    const file = files.find(f => f.path === selected)
    panel.hidden = !file
    if (!file) return
    setText(heading, label(selected))
    setText(pathText, selected)
    const keep = new Set()
    file.steps.forEach((s, i) => {
      const key = JSON.stringify([s.who, s.id])
      keep.add(key)
      const pics = [...(s.pics || [])]
      // A canvas picture belongs after the final change in that turn.
      if (file.steps[i + 1]?.turn !== s.turn || file.steps[i + 1]?.who !== s.who) {
        const board = s.who === x.b.id ? x.b : x.boards.get(x.b.team?.find(h => h.id === s.who)?.board)
        for (const f of board?.frames || []) {
          const shot = f.shot || f.id
          if (shot && f.turn === s.turn && (!f.at || f.at >= s.at) && !pics.some(p => p.shot === shot))
            pics.push({ shot, name: 'Project after this work' })
        }
      }
      const stamp = [s.title, s.name, s.actor.look, s.failed, s.busy, s.card.old, s.card.text, JSON.stringify(pics)]
      let row = history.get(key)
      if (!row || stamp.some((v, j) => v !== row.stamp[j])) {
        const detail = !s.busy && !s.failed && s.card.op !== 'read' && changed(s.card.old, s.card.text, selected)
        const node = el('li', {}, el('span', {title:s.name}, face(s.actor,24,'done'),s.name), el('div', {}, s.failed ? 'Could not finish this change' : s.title),
          detail && el('div', {}, detail), pics.map((p, j) => {
            const pic = el('button', { 'aria-label': p.name || 'Open picture', onclick: () => x.see(pics, j, file.path) },
              el('img', { src: '/shots/' + encodeURIComponent(p.shot) + '.png', alt: p.name || '', loading: 'lazy', onerror: () => pic.hidden = true }))
            return pic
          }))
        row?.node.remove()
        row = { stamp, node }
        history.set(key, row)
      }
      if (steps.children[i] !== row.node) steps.insertBefore(row.node, steps.children[i] || null)
    })
    for (const [key, row] of history) if (!keep.has(key)) { row.node.remove(); history.delete(key) }
  }
  function select(path) {
    elements.get('/' + selected)?.setAttribute('aria-pressed', 'false')
    selected = path
    elements.get('/' + path)?.setAttribute('aria-pressed', 'true')
    highlight()
    details()
    panel.scrollTop = 0
    if (path) { reveal(path); closeButton.focus({ preventScroll: true }) }
  }

  let wiring, sources = [], edges = [], hovered, focused
  const related = svg('g')
  related.setAttribute('class', 'related')
  function highlight() {
    if (narrow) {
      const connected = new Set(visibleConnections(edges, null, null, selected).flat())
      for (const { path } of files)
        elements.get('/' + path).classList.toggle('connected', path !== selected && connected.has(path))
      return
    }
    related.replaceChildren()
    for (const [from,to] of visibleConnections(edges, hovered, focused, selected)) {
      const a = positions.get('/'+from), b = positions.get('/'+to)
      const mid = (a.x+b.x)/2 + (a.x === b.x ? Math.sign(a.x)*140 : 0)
      const path = svg('path')
      path.setAttribute('d', `M${a.x} ${a.y} C${mid} ${a.y} ${mid} ${b.y} ${b.x} ${b.y}`)
      related.append(path)
    }
  }
  function draw(layoutChanged) {
    const next = files.filter(f => part(f.path) === 'Pages').flatMap(f =>
      [f.path, ...f.steps.map(s => s.failed || s.card.op === 'read' ? null : s.card.text)])
    if (wiring && !layoutChanged && sources.length === next.length && next.every((v, i) => v === sources[i])) return
    sources = next
    edges = connections(files)
    const signature = JSON.stringify([[...positions], edges])
    if (signature === wiring) return
    wiring = signature
    links.replaceChildren()
    if (narrow) { highlight(); return }
    for (const n of positions.values()) if (n.kind !== 'project') {
      const path = svg('path')
      path.setAttribute('d', branch(positions.get(n.path ? part(n.path) : ''), n))
      links.append(path)
    }
    links.append(related)
    highlight()
  }
  function update(next) {
    const reset = x.b?.id !== next.b?.id
    x = next
    if (reset) { positions.clear(); selected = hovered = focused = null; fitted = true; wiring = null }
    const previous = files
    files = x.b ? filesOf(x.b, x.boards) : []
    const cast = x.b && castOf(x.b,x.boards)
    for (const f of files) {
      for (const s of f.steps) {
        s.actor = cast(s.who,s.turn)
        s.name = s.actor.name
      }
      f.who = [...new Set(f.steps.map(s=>s.name))]
    }
    controls.hidden = narrow || !files.length
    empty.hidden = !!files.length
    stage.hidden = !files.length
    const byPath = new Map(files.map(f => [f.path, f]))
    const initial = !positions.size
    const layoutChanged = initial || files.length !== previous.length || files.some((f,i) => f.path !== previous[i].path)
    if (layoutChanged) {
      positions = layout(files, positions)
      if (!byPath.has(hovered)) hovered = null
      if (!byPath.has(focused)) focused = null
      if (!byPath.has(selected)) selected = null
    }
    for (const [key, node] of elements) if (!positions.has(key)) { node.remove(); elements.delete(key) }
    for (const [key, n] of positions) {
      let node = elements.get(key)
      const path = n.path
      if (!node) {
        node = path ? el('button', { class: 'file', title: path, onclick: () => select(path),
          onpointerenter: e => { if (!narrow && e.pointerType !== 'touch') { hovered = path; highlight() } },
          onpointerleave: () => { if (narrow) return; hovered = null; highlight() },
          onblur: () => { if (narrow) return; focused = null; highlight() },
          onfocus: e => {
            if (narrow) return
            focused = path
            if (e.target.matches(':focus-visible')) { hovered = null; reveal(path) }
            highlight()
          } },
          el('strong', {}, label(path)), el('span', {}, path), el('b')) : el('div', { class: n.kind })
        elements.set(key, node)
        world.append(node)
      }
      if (path) { const h = x.b?.team?.findLast(h => h.files?.includes(path)); if (h) node.dataset.flow = h.id; else delete node.dataset.flow }
      if (reset || !node.style.left) {
        node.style.left = n.x + 'px'
        node.style.top = n.y + 'px'
      }
      if (!path) {
        const title = key || x.b?.title || 'Your project'
        if (node.title !== title) { node.title = title; setText(node, title) }
        continue
      }
      const f = byPath.get(path), badge = node.lastChild
      const names = f.who.join(', ')
      const actor = f.steps.at(-1).actor, identity = JSON.stringify(actor)
      if (badge.identity !== identity) {
        badge.identity = identity
        badge.replaceChildren(face(actor,30,'done'))
      }
      if (badge.title !== names || !node.hasAttribute('aria-label')) {
        badge.title = names
        node.setAttribute('aria-label', label(path) + ', ' + path + ', ' + names)
      }
      if (node.getAttribute('aria-pressed') !== String(selected === path)) node.setAttribute('aria-pressed', String(selected === path))
      node.classList.toggle('busy', f.steps.some(s => s.busy && s.card.op !== 'read'))
    }
    if (narrow && (layoutChanged || !wiring)) {
      // Match reading and keyboard order, including files added to an earlier group.
      let index = 2 // SVG and project
      for (const [name, paths] of groupsOf(files)) {
        const heading = elements.get(name)
        heading.setAttribute('role', 'heading')
        heading.setAttribute('aria-level', '2')
        for (const node of [heading, ...paths.map(path => elements.get('/' + path))]) {
          if (world.children[index] !== node) world.insertBefore(node, world.children[index] || null)
          index++
        }
      }
    }
    draw(layoutChanged)
    details()
    if (fitted && layoutChanged) fit()
  }
  arrange()
  return { update, close() { root.onkeydown = null; observer.disconnect() } }
}

export default { id: 'map', name: 'Map', scope: 'one', hint: 'All parts of your project, and how they connect', icon: 'map', open }
