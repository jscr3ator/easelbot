export const pagePath = url => {
  const path = new URL(url).pathname.slice(1)
  try { return decodeURIComponent(path) + (!path || path.endsWith('/') ? 'index.html' : '') } catch { return path }
}

export function field(n, property, all, path) {
  const { key, name } = n
  const label = name + ' · ' + property.replaceAll('-', ' ')
  if (property === 'text' || property === 'image') {
    const before = property === 'text' ? n.text : n.src
    return { id: property + ':' + key, label, base: before, live: { type: property, key }, change: { kind: property, path, before, ...(property === 'text' && { nth: n.nth, count: n.count, tag: n.holder }) } }
  }
  const rule = n.rules.find(r => r.property === property)
  const source = rule || n.target
  const shared = all && source?.count > 1
  // Never send a shared selector for an individual edit. If a unique rule
  // doesn't exist, the server will return this exact element for the agent.
  const dest = shared || source?.count === 1 ? source : n.target?.count === 1 ? n.target : null
  const { selector = key, sheet = path, media = '', index = 0 } = dest || {}
  const before = dest && dest === rule ? rule.value : ''
  const raw = rule?.value
  const base = raw && !/var\(|calc\(|clamp\(/.test(raw) ? raw : n.styles[property]
  return { id: [property, shared ? sheet + ':' + media + ':' + selector : media + ':' + key].join(':'), label, base,
    live: { type: 'style', property, key, all: !!shared, selector, media },
    change: { kind: 'rule', sheet, selector, property, before, media, index } }
}
export const variable = t => ({ id: 'token:' + t.name, label: t.name.slice(2).replaceAll('-', ' '), base: t.value,
  live: { type: 'token', name: t.name }, change: { kind: 'token', name: t.name, before: t.value } })

export function removal(n, path) {
  const said = String(n.alt || n.text || '').trim().replace(/\s+/g, ' ').slice(0, 40)
  return { id: 'remove:' + n.key, label: 'Delete ' + n.name + (said && !n.name.includes(said) ? ' “' + said + '”' : ''), base: '',
    live: { type: 'remove', key: n.key, ...n.identity }, change: { kind: 'remove', path, before: '', ...n.identity } }
}
const inside = (key, cut) => key === cut || key.startsWith(cut + ' > ')
/** Where an element is after another one was taken out: later ones of the same kind move up. */
export function moved(key, cut) {
  if (inside(key, cut)) return null
  const [, head, nth] = cut.match(/^(.*:nth-of-type\()(\d+)\)$/) || []
  if (!head || !key.startsWith(head)) return key
  const rest = key.slice(head.length), i = parseInt(rest)
  return i > nth ? head + (i - 1) + rest.slice(String(i).length) : key
}

export function request(items) {
  return 'Please make these design changes:\n' + items.map(({ label, change: c, live, page }) => c.kind === 'remove' ? '• ' + label + ' on ' + page + '. Only this one: <' + c.tag + (c.mark ? ' id="' + c.mark + '"' : '') + (c.cls ? ' class="' + c.cls + '"' : '') + '> at ' + live.key + '. Keep the rest of the page working.' :
    '• ' + label + ' on ' + page + (c.kind === 'rule' ? ' in ' + c.sheet + ' (' + c.selector + (c.media ? ', ' + c.media : '') + ')' : c.name ? ' ' + c.name : '') +
    (live.all ? ' for all matching elements' : live.key ? ' only at ' + live.key : '') +
    ' from ' + JSON.stringify(c.before) + ' to ' + JSON.stringify(c.after)).join('\n')
}

// The live instructions stay in this tab. Only changes in the server contract leave it.
export function history(board, send, changed, warn) {
  const storage = 'studio:' + board, back = [], forward = [], pending = new Map()
  let page, last, timer
  try { for (const item of JSON.parse(sessionStorage.getItem(storage) || '[]')) pending.set(item.id, item) } catch { warn() }
  for (const id of pending.keys()) back.push({ id })
  const persist = () => {
    clearTimeout(timer)
    try {
      if (pending.size) sessionStorage.setItem(storage, JSON.stringify([...pending.values()]))
      else sessionStorage.removeItem(storage)
    } catch { warn() }
  }
  const applies = item => item.page === page || item.change.kind === 'token'
  const show = item => send(item.live.type, { ...item.live, id: item.id, value: item.change.after })
  function put(id, item) {
    const old = pending.get(id)
    if (item) pending.set(id, item)
    else pending.delete(id)
    if (item && applies(item)) show(item)
    else if (old && applies(old)) send('reset', { id })
  }
  function edit(spec, value, group) {
    const id = spec.live.type === 'token' ? spec.id : page + ':' + spec.id
    const old = pending.get(id), base = old || spec
    if (value === old?.change.after) return
    const item = value === base.base || value == null ? null : { ...base, page, id, change: { ...base.change, id, after: value } }
    if (!old && !item) return
    const first = !group || last !== group || back.at(-1)?.id !== id
    if (first) {
      back.push({ id, old })
      if (back.length > 150) back.shift()
    }
    last = group
    forward.length = 0
    put(id, item)
    if (first || !old || !item) { persist(); changed() }
    else {
      clearTimeout(timer)
      timer = setTimeout(persist, 100)
    }
  }
  function move(redo) {
    last = null
    const step = (redo ? forward : back).pop()
    if (!step) return false
    const { id, old } = step, now = pending.get(id)
    const dest = redo ? back : forward
    dest.push({ id, old: now })
    put(id, old)
    persist()
    changed()
    return { restored: !old && now?.live.type === 'remove' && now.page === page ? now.live.key : null }
  }
  function saved(ids) {
    const done = ids.map(id => pending.get(id)).filter(Boolean)
    for (const id of ids) pending.delete(id)
    let cuts = done.filter(t => t.live.type === 'remove').map(t => ({ page: t.page, key: t.live.key }))
    while (cuts.length) {
      const cut = cuts.shift(), follow = t => t.page === cut.page && t.key ? moved(t.key, cut.key) : t.key
      cuts = cuts.map(c => ({ ...c, key: follow(c) })).filter(c => c.key)
      const items = [...pending.values()]
      pending.clear()
      for (const t of items) {
        const old = t.live.key, key = old && follow({ page: t.page, key: old })
        if (old && !key) continue
        const swap = v => v === old ? key : v, id = old && t.id.endsWith(old) ? t.id.slice(0, -old.length) + key : t.id
        pending.set(id, old === key ? t : { ...t, id, live: { ...t.live, key, selector: swap(t.live.selector) }, change: { ...t.change, id, ...(t.change.selector && { selector: swap(t.change.selector) }) } })
      }
    }
    forward.length = back.length = 0
    last = null
    persist()
    changed()
  }
  function drop(id) {
    pending.delete(id)
    for (const list of [back, forward]) list.splice(0, list.length, ...list.filter(s => s.id !== id))
    persist()
    changed()
  }
  /** Changes to something that is deleted as well. They never need to be written. */
  const covered = () => {
    const all = [...pending.values()], cuts = all.filter(t => t.live.type === 'remove')
    return all.flatMap(t => { const by = !t.live.all && t.live.key && cuts.find(c => c !== t && c.page === t.page && inside(t.live.key, c.live.key)); return by ? [{ id: t.id, by: by.id }] : [] })
  }
  return { pending, back, forward, edit, move, saved, persist, drop, covered,
    get: spec => pending.get(spec.live.type === 'token' ? spec.id : page + ':' + spec.id),
    replay(path, post = send) {
      page = path
      for (const item of pending.values()) if (applies(item)) post(item.live.type, { ...item.live, id: item.id, value: item.change.after })
    } }
}
