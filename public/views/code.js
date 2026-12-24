import { castOf } from '../views.js'
import { face } from '../face.js'
import { filesOf } from '../now.js'
import { el, icon } from '../kit.js'

const lines = text => text?.match(/[^\n]*\n|[^\n]+$/g) || []

// Strip common ends before allocating the LCS table. For large middles,
// use ordered matches instead, keeping memory linear and both texts exact.
export function compare(old, text) {
  const a = lines(old), b = lines(text), out = []
  let i = 0, j = 0, m = a.length, n = b.length
  const same = () => out.push({ left: ++i, right: ++j, text: a[i - 1] })
  const remove = () => out.push({ left: ++i, text: a[i - 1] })
  const add = () => out.push({ right: ++j, text: b[j - 1] })
  while (i < m && j < n && a[i] === b[j]) same()
  while (m > i && n > j && a[m - 1] === b[n - 1]) { m--; n-- }
  const start = i, width = n - j + 1
  if (m > i && n > j && (m - i + 1) * width <= 750000) {
    const table = new Uint32Array((m - i + 1) * width)
    for (let r = m - 1; r >= start; r--) for (let c = n - 1; c >= start; c--) {
      const k = (r - start) * width + c - start
      table[k] = a[r] === b[c] ? 1 + table[k + width + 1] : Math.max(table[k + width], table[k + 1])
    }
    while (i < m && j < n) {
      const k = (i - start) * width + j - start
      if (a[i] === b[j]) same()
      else if (table[k + width] >= table[k + 1]) remove()
      else add()
    }
  } else if (m > i && n > j) {
    const indices = new Map()
    for (let c = n - 1; c >= j; c--) {
      if (!indices.has(b[c])) indices.set(b[c], [])
      indices.get(b[c]).push(c)
    }
    while (i < m && j < n) {
      const matches = indices.get(a[i])
      while (matches?.at(-1) < j) matches.pop()
      if (!matches?.length) { remove(); continue }
      while (j < matches.at(-1)) add()
      same()
    }
  }
  while (i < m) remove()
  while (j < n) add()
  while (i < a.length) same()
  return out
}

export function* pairs(rows) {
  let removed = [], added = []
  function* flush() {
    for (let i = 0; i < Math.max(removed.length, added.length); i++) yield [removed[i], added[i]]
    removed = []
    added = []
  }
  for (const row of rows) {
    if (row.left && row.right) { yield* flush(); yield [row, row] }
    else (row.left ? removed : added).push(row)
  }
  yield* flush()
}

function cell(row, side) {
  if (!row) return el('div', { class: 'blank' })
  const { left, right, text } = row
  const mark = !left ? '+' : !right ? '−' : ' '
  const value = text.replace(/\r?\n$/, '')
  return el('div', { class: 'cell ' + (!left ? 'added' : !right ? 'removed' : '') },
    side !== 'right' && el('span', {}, left || ''), side !== 'left' && el('span', {}, right || ''),
    el('span', {}, mark), el('code', {}, value, !text.endsWith('\n') && el('em', {}, ' No final newline')))
}

function open(root, x) {
  let files = [], selected, split = false, frame
  let cast
  const buttons = new Map(), sections = new Map(), pending = new Set()
  const list = el('nav', { 'aria-label': 'Changed files' })
  const filter = el('input', { type: 'search', placeholder: 'Filter files', 'aria-label': 'Filter files', oninput: refresh })
  const none = el('p', {class:'vw-none'})
  const changes = el('div', { class: 'changes wrap' }), heading = el('strong')
  const wrap = el('button', { 'aria-pressed': 'true', onclick() {
    wrap.setAttribute('aria-pressed', String(changes.classList.toggle('wrap')))
  } }, 'Wrap')
  const mode = el('button', { onclick() {
    split = !split
    mode.textContent = split ? 'One column' : 'Side by side'
    changes.classList.toggle('split', split)
    render()
  } }, 'Side by side')
  const viewer = el('div', { class: 'viewer' }, el('header', {}, heading, wrap, mode), changes)
  root.append(el('div', { class: 'panes' }, el('div', { class: 'files' }, filter, none, list), viewer))

  // Append small groups. An update can replace or cancel a single unfinished step.
  function pump() {
    frame = null
    const until = performance.now() + 7
    do {
      const job = pending.keys().next().value
      if (!job) break
      if (job.next().done) pending.delete(job)
    } while (performance.now() < until)
    if (pending.size) frame = requestAnimationFrame(pump)
  }
  function* fill(body, card) {
    const rows = compare(card.old, card.text)
    // Give every chunk the same column boundaries when wrapping is off.
    let longest = 0
    for (const row of rows) longest = Math.max(longest, row.text.replace(/\t/g, '    ').length)
    body.style.setProperty('--line-width', (longest + 17) + 'ch')
    if (!rows.length) { body.append(el('p', {}, 'No lines recorded')); return }
    let chunk
    for (const row of split ? pairs(rows) : rows) {
      if (!chunk) chunk = el('div', { class: 'chunk' })
      chunk.append(split ? el('div', { class: 'pair' }, cell(row[0], 'left'), cell(row[1], 'right')) : cell(row))
      if (chunk.childElementCount === 64) {
        body.append(chunk)
        chunk = null
        yield
      }
    }
    if (chunk) { chunk.style.setProperty("--chunk-height",chunk.childElementCount*22+"px"); body.append(chunk) }
  }
  function render() {
    const file = files.find(f => f.path === selected)
    viewer.hidden = !file
    const keep = new Set()
    if (file) {
      if (heading.textContent !== selected) {
        heading.textContent = heading.title = selected
        changes.scrollTop = 0
      }
      file.steps.slice().reverse().forEach((s, i) => {
        const key = JSON.stringify([selected, s.who, s.id]), c = s.card
        keep.add(key)
        let entry = sections.get(key)
        if (!entry) {
          const info = el('span', {class:'author'}), body = el('div', { class: 'lines', tabIndex: 0, 'aria-label': 'Changed lines' })
          const copy = el('button', { title: 'Copy new text', onclick: async () => {
            try {
              await navigator.clipboard.writeText(entry.text || '')
              copy.textContent = 'Copied'
            } catch { copy.textContent = 'Copy failed' }
          } }, icon('copy'), 'Copy')
          const node = el('section', {}, el('div', { class: 'meta' }, info, copy), body)
          entry = { node, body, info, copy }
          sections.set(key, entry)
        }
        const status = s.failed ? 'Failed' : s.busy ? 'In progress' : ''
        const actor = cast(s.who,s.turn)
        const signature = JSON.stringify([actor,s.at,status,c.op])
        if (entry.signature !== signature) {
          entry.signature = signature
          const label = [c.op,new Date(s.at).toLocaleString(),status].filter(Boolean).join(' · ')
          entry.info.replaceChildren(face(actor,24,'done'),el('span',{},el('b',{title:actor.name},actor.name),label))
        }
        if (entry.split !== split || entry.old !== c.old || entry.text !== c.text) {
          pending.delete(entry.job)
          entry.body.replaceChildren()
          entry.copy.replaceChildren(icon('copy'), 'Copy')
          entry.copy.disabled = c.text == null
          Object.assign(entry, { split, old: c.old, text: c.text, job: fill(entry.body, c) })
          pending.add(entry.job)
        }
        if (changes.children[i] !== entry.node) changes.insertBefore(entry.node, changes.children[i] || null)
      })
    }
    for (const [key, item] of sections) if (!keep.has(key)) {
      pending.delete(item.job)
      item.node.remove()
      sections.delete(key)
    }
    if (pending.size && frame == null) pump()
  }
  function refresh() {
    const query = filter.value.trim().toLowerCase()
    const visible = files.filter(f => f.path.toLowerCase().includes(query))
    if (!visible.some(f => f.path === selected)) selected = visible[0]?.path
    filter.hidden = !files.length
    root.classList.toggle('empty',!files.length)
    none.hidden = !!visible.length
    if (!visible.length) none.textContent = files.length ? 'No matching files' : 'No file changes yet'
    const keep = new Set()
    let i = 0
    for (const f of files) {
      const path = f.path
      keep.add(path)
      if (!buttons.has(path)) {
        const node = el('button', { title: path, onclick() { selected = path; refresh() } },
          el('span', {}, path), el('b'))
        list.append(node)
        buttons.set(path, node)
      }
      const node = buttons.get(path)
      if (list.children[i] !== node) list.insertBefore(node,list.children[i] || null)
      i++
      const hidden = !path.toLowerCase().includes(query)
      if (node.hidden !== hidden) node.hidden = hidden
      if (node.getAttribute('aria-pressed') !== String(path === selected)) node.setAttribute('aria-pressed', String(path === selected))
      if (node.lastChild.textContent !== String(f.steps.length)) node.lastChild.textContent = String(f.steps.length)
    }
    for (const [path, node] of buttons) if (!keep.has(path)) { node.remove(); buttons.delete(path) }
    render()
  }
  function update(next) {
    if (x.b?.id !== next.b?.id) { selected = null; filter.value = ''; changes.scrollTop = 0 }
    x = next
    cast = x.b && castOf(x.b,x.boards)
    files = (x.b ? filesOf(x.b, x.boards) : []).map(f => ({ ...f,
      steps: f.steps.filter(s => s.card.op !== 'read') })).filter(f => f.steps.length)
    refresh()
  }
  update(x)
  return { update, close() { cancelAnimationFrame(frame); pending.clear() } }
}

export default { id: 'code', name: 'Code', scope: 'one', hint: 'Every file and exact change, for coders', icon: 'term', open }
