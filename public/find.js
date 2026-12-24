/** Projects search: title, folder, what was asked, what was answered, and notes. Plain functions, so tests can run them. */

const KEEP = 70

/** The first line of `text` that holds `q` (already lower case), cut short around the match. */
export function lineWith(text, q) {
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim(), i = line.toLowerCase().indexOf(q)
    if (i < 0) continue
    const start = Math.max(0, i - KEEP), end = Math.min(line.length, Math.floor(i + q.length + KEEP * 1.3))
    return { before: (start ? '…' : '') + line.slice(start, i), match: line.slice(i, i + q.length), after: line.slice(i + q.length, end) + (end < line.length ? '…' : '') }
  }
  return null
}

/**
 * Why a canvas matches the search, or null. `title` is true when its name or folder matches.
 * `where` and the `before`/`match`/`after` parts describe the newest line of chat that matches,
 * labelled `asked` (your words), `answered` (the agent's reply) or `note`.
 */
export function matchOf(b, query) {
  const q = String(query ?? '').trim().toLowerCase()
  if (!q) return null
  const title = [b.title, b.dir].some(x => String(x ?? '').toLowerCase().includes(q)), found = { title, where: null, before: '', match: '', after: '' }
  const take = (where, text) => { const l = lineWith(text, q); if (l && !found.where) Object.assign(found, { where, ...l }) }
  for (const t of [...(b.turns || [])].reverse()) {
    take('answered', t.reply)
    for (const a of [...(t.added || [])].reverse()) take('asked', a.text)
    take('asked', t.text)
  }
  for (const n of [...(b.notes || [])].reverse()) take('note', n.text)
  for (const i of b.items || []) {
    take('note', i.text || i.name || i.panel?.title)
    for (const m of i.talk || []) take('note', m.text)
  }
  return title || found.where ? found : null
}
