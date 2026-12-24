// Lets the agent use a terminal program the way a person would, and keeps what the screen looked like.
import { Terminal } from './terminal.mjs'
import { Screen } from '../public/term.js'
const wait = ms => new Promise(r => setTimeout(r, ms)), COLS = 80, ROWS = 24
const named = { Enter: '\r', Tab: '\t', Escape: '\x1b', Backspace: '\x7f', Space: ' ', ArrowUp: '\x1b[A', ArrowDown: '\x1b[B', ArrowRight: '\x1b[C', ArrowLeft: '\x1b[D', 'Control+c': '\x03', 'Control+d': '\x04' }
/** The screen as short pieces of text with their colours, without the empty edges. */
export function snap(s) {
  const rows = s.lines.map(l => { const out = []; for (const [ch, style] of l) { const last = out.at(-1); if (last && last[1] === (style || '')) last[0] += ch; else out.push([ch, style || '']) } while (out.length && !out.at(-1)[0].trim() && !/background/.test(out.at(-1)[1])) out.pop(); if (out.length && !/background/.test(out.at(-1)[1])) out.at(-1)[0] = out.at(-1)[0].trimEnd(); return out })
  while (rows.length && !rows.at(-1).length) rows.pop(); while (rows.length && !rows[0].length) rows.shift(); return rows
}
/** Starts it, presses the keys one after the other, and returns the fullest recent screen. */
export async function tryOut(oc, dir, command, keys = []) {
  const s = new Screen(COLS, ROWS, r => t.key(r)); let end = null, at = 0, best = null, text = ''; const t = new Terminal(oc, e => { if (e.out) { at = Date.now(); s.write(e.out) } if ('end' in e) end = e.end })
  const look = () => { const r = snap(s), x = s.text(ROWS); if (x.trim()) { best = r; text = x } }, quiet = async (max, still = 250) => { const until = Date.now() + max; while (Date.now() < until && end === null && !(at && Date.now() - at > still)) await wait(40) }
  try {
    await t.open(dir, { command, cols: COLS, rows: ROWS }); await quiet(15000, 500); look()
    for (const k of (Array.isArray(keys) ? keys : []).slice(0, 40)) { if (end !== null) break; look(); const key = String(k).slice(0, 200); t.key(Object.hasOwn(named, key) ? named[key] : key); await quiet(700, 140); if (end === null || !best) look() }
    if (end !== null) { await wait(120); const x = s.text(ROWS); if (x.trim() && !keys?.length) look(); text = x.trim() ? x : text } return { rows: best || [], text, end }
  } finally { t.close() }
}

export const screenSize = [COLS, ROWS]
