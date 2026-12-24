// Older canvases kept every circled note inside one long turn. This gives each ask its own.
export function splitTurns(b, id) {
  const out = []
  b.turns.forEach((t, i) => {
    const end = b.turns[i + 1]?.at ?? 1 / 0, trail = t.trail || [], first = f => f.past?.[0]?.at ?? f.at, acts = [...trail.map(c => c.at), ...b.frames.filter(f => f.turn === t.id).flatMap(f => [first(f), f.at])]
    // Only notes sent while nothing was going on start something new; the others steered work that was already running.
    const cuts = b.notes.filter(n => n.at > t.at && n.at < end && !acts.some(a => a <= n.at && n.at - a < 12000)).sort((x, y) => x.at - y.at)
    const parts = [{ ...t, trail: [], reply: cuts.length ? '' : t.reply }, ...cuts.map((n, j) => ({ id: id(), text: n.text, note: n.id, message: n.message, at: n.at, reply: j === cuts.length - 1 ? t.reply : '', files: [], trail: [] }))]
    const home = at => parts.findLast(p => p.at <= at) || parts[0]
    for (const c of trail) home(c.at).trail.push(c)
    for (const f of b.frames) if (f.turn === t.id) { const p = home(first(f)); f.turn = p.id; if (p !== parts[0]) p.files = [...new Set([...p.files, ...(f.files || [])])] }
    out.push(...parts)
  })
  return out
}
