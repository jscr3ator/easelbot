// A long document someone added: read once on this computer, then only the pages that fit a question go to the AI.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
const bad = (m, status = 400) => Object.assign(new Error(m), { status })
const WHOLE = 70000, SOME = 50000, CHAPTER = 130000, FRONT = 12000
const common = new Set('a an and are as at be but by can did do does explain for from give had has have help her him his how i if in into is it its me my more most need no not of on one or our out she show so some tell test than that the their them then there these they this to us was we were what when where which who why will with would you your about all also any between book chapter chapters page pages quiz flashcard flashcards summary summarize summarise make study teach learn section unit module topic lesson question questions please important main simpler deeper notes'.split(' '))
const stem = w => w.length > 4 ? w.replace(/(ies)$/, 'y').replace(/(ations?|ing|ed|es|s)$/, '') : w.replace(/s$/, '')
const terms = t => (String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) || []).filter(w => w.length > 1 && !common.has(w)).map(stem)
const spelled = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
const count = s => { s = String(s).toLowerCase(); if (/^\d/.test(s)) return s; const i = spelled.indexOf(s); if (i >= 0) return String(i + 1); if (!/^[ivxl]+$/.test(s)) return null; const v = { i: 1, v: 5, x: 10, l: 50 }; return String([...s].reduce((n, c, i) => n + (v[c] < (v[s[i + 1]] || 0) ? -v[c] : v[c]), 0)) }
const NUM = `(\\d{1,3}(?:[.\\-]\\d{1,2})?|[ivxl]{1,7}|${spelled.join('|')})`, kindsOf = '(chapter|unit|module|topic|lesson|section|part)'
const edges = p => { const l = p.split('\n').map(s => s.trim()).filter(Boolean); return [...l.slice(0, 2), ...l.slice(-2)] }

/** What the whole book looks like: the number printed on each page, and which pages list the contents. */
export function shape(pages) {
  const votes = new Map(); pages.forEach((p, i) => { for (const n of new Set(edges(p).flatMap(l => [l.match(/^(\d{1,4})(?=\s|$)/)?.[1], l.match(/(?:^|\s)(\d{1,4})$/)?.[1]]).filter(Boolean).map(Number))) votes.set(i - n, (votes.get(i - n) || 0) + 1) })
  const [off, hits] = [...votes].sort((a, b) => b[1] - a[1])[0] || [-1, 0], printed = pages.length > 5 && hits >= pages.length * .3, label = i => printed && i - off > 0 ? i - off : i + 1
  const front = []; for (let i = 0; i < Math.min(40, pages.length); i++) { const l = pages[i].split('\n'); if (l.filter(s => /\S.*(\.\s?){3,}\s*\d{1,4}\s*$|[A-Za-z].*\s{2,}\d{1,4}\s*$/.test(s)).length >= 5 || l.filter(s => new RegExp(`^\\s*${kindsOf}\\s+${NUM}\\b`, 'i').test(s)).length >= 4) front.push(i) }
  return { label, at: n => { const i = printed ? n + off : n - 1; return pages[i] === undefined ? -1 : i }, front }
}
/** The places in the book of a chapter, unit or other numbered part. */
export function chapter(pages, kind, n, front = []) {
  const skip = new Set(front), starts = m => { const re = new RegExp(`^\\s*${kind}\\s+${NUM}\\b`, 'i'); return pages.findIndex((p, i) => !skip.has(i) && p.split('\n').filter(s => s.trim()).slice(0, 14).some(s => { const h = s.match(re); return h && s.trim().length < 110 && count(h[1]) === m })) }
  const a = starts(n); if (a < 0) return []; const [big, small] = n.split(/[.-]/), sep = n.match(/[.-]/)?.[0] || '', next = small ? [`${big}${sep}${+small + 1}`, `${+big + 1}${sep}1`] : [String(+big + 1)], z = next.map(starts).filter(i => i > a)
  return Array.from({ length: (z.length ? Math.min(...z) : Math.min(pages.length, a + (small ? 12 : 45))) - a }, (_, i) => a + i)
}
/** The pages to send for a question. `before` is what was asked earlier, for "quiz me on this". `had` are pages it already has. */
export function pick(pages, q, { before = '', had = [] } = {}) {
  const total = pages.reduce((n, p) => n + p.length, 0), all = pages.map((_, i) => i), have = new Set(had); if (total <= WHOLE) return { whole: true, list: all.filter(i => !have.has(i)), ...shape(pages) }
  const s = shape(pages), chosen = new Set(); let room = SOME, within = all, named = false
  const take = l => { for (const i of l) { if (chosen.has(i)) continue; if (have.has(i)) { chosen.add(i); continue } if (pages[i].length > room) continue; chosen.add(i); room -= pages[i].length } }
  const pg = q.match(/\bpages?\s+(\d{1,4})(?:\s*(?:-|–|to|and|through)\s*(\d{1,4}))?/i), ch = [...q.matchAll(new RegExp(`\\b(ch\\.?|${kindsOf.slice(1, -1)})s?\\s+${NUM}\\b`, 'gi'))].map(m => [/^ch\.?$/i.test(m[1]) ? 'chapter' : m[1].toLowerCase(), count(m[2])]).filter(c => c[1])
  if (pg) { const a = s.at(+pg[1]), z = pg[2] ? s.at(+pg[2]) : a; if (a >= 0) { within = all.slice(a, Math.max(a, z) + 1); named = true; room = CHAPTER } }
  else if (ch.length) { const l = [...new Set(ch.flatMap(([k, n]) => chapter(pages, k, n, s.front)))]; if (l.length) { within = l; named = true; room = CHAPTER } }
  let want = terms(q); if (!named && !want.length) want = terms(before)
  const words = pages.words ||= pages.map(p => { const m = new Map(); for (const w of terms(p)) m.set(w, (m.get(w) || 0) + 1); return m }), rare = new Map([...new Set(want)].map(w => { const d = words.filter(m => m.has(w)).length; return [w, Math.log(1 + (pages.length - d + .5) / (d + .5))] })), mean = total / pages.length, body = within.filter(i => named || !s.front.includes(i)), score = i => [...new Set(want)].reduce((n, w) => { const f = words[i].get(w) || 0; if (!f) return n; return n + rare.get(w) * f * 2.2 / (f + 1.2 * (.25 + .75 * pages[i].length / mean)) }, 0)
  const ranked = want.length ? body.map(i => [i, score(i)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]) : []
  if (named) { const size = within.reduce((n, i) => n + (have.has(i) ? 0 : pages[i].length), 0); if (size <= room) take(within); else { take(within.slice(0, 2)); take(ranked.slice(0, 12).map(x => x[0])); const step = size / room; take(Array.from({ length: Math.floor(within.length / step) }, (_, k) => within[Math.floor(k * step)])) } }
  else if (ranked.length) { const top = ranked[0][1]; for (const [i, n] of ranked.slice(0, 16)) if (n > top * .3) take([i, ...(n > top * .6 && i + 1 < pages.length ? [i + 1] : [])]) }
  else { take(all.slice(0, 6)); const n = Math.min(24, pages.length); take(Array.from({ length: n }, (_, k) => Math.floor(k * pages.length / n))) } // about the whole book: its start, and a look at every part
  let front = FRONT; const lists = s.front.filter(i => !have.has(i) && !chosen.has(i) && (front -= pages[i].length) >= 0)
  return { ...s, whole: false, named, part: named ? within.length : 0, lists, list: [...chosen].filter(i => !have.has(i)).sort((a, b) => a - b) }
}
/** 3, 4, 5, 9 as "3–5, 9". */
export const spans = l => { const out = []; for (const n of [...new Set(l)].sort((a, b) => a - b)) { const x = out.at(-1); if (x && n === x[1] + 1) x[1] = n; else out.push([n, n]) } return out.map(([a, b]) => a === b ? String(a) : `${a}–${b}`).join(', ') }

export class Books {
  constructor(dir) { this.dir = dir; this.open = new Map(); this.busy = new Map() }
  /** Every page of a file as words. Read once, and kept. */
  async read(u) {
    if (this.open.has(u.id)) return this.open.get(u.id); if (this.busy.has(u.id)) return this.busy.get(u.id); const job = this.load(u).finally(() => this.busy.delete(u.id)); this.busy.set(u.id, job); const p = await job; this.open.set(u.id, p); if (this.open.size > 4) this.open.delete(this.open.keys().next().value); return p
  }
  async load(u) {
    const kept = join(this.dir, u.id + '.txt'); let t
    if (extname(u.file).toLowerCase() === '.pdf') {
      if (!existsSync(kept)) { mkdirSync(this.dir, { recursive: true }); await new Promise((ok, no) => execFile('pdftotext', ['-layout', '-enc', 'UTF-8', u.file, kept + '.tmp'], { timeout: 300000 }, e => e ? no(bad(e.code === 'ENOENT' ? 'Reading PDFs needs the small program “pdftotext” (poppler) on this computer. Paste the text instead.' : `“${u.name}” could not be read.`)) : ok())); renameSync(kept + '.tmp', kept) }
      t = readFileSync(kept, 'utf8'); const pages = t.replace(/\f$/, '').split('\f').map(p => p.replace(/[ \t]{3,}/g, '   ').replace(/\n{3,}/g, '\n\n').trim()); const full = pages.filter(p => p.length > 60).length
      if (!pages.some(p => p.trim())) throw bad(`“${u.name}” is made of scanned pictures, so there is no text in it to read.`); return Object.assign(pages, { paged: true, empty: pages.length - full })
    }
    const b = readFileSync(u.file); if (b.subarray(0, 4000).includes(0)) throw bad(`“${u.name}” is not text, a PDF or a picture.`); t = b.toString('utf8'); if (!t.trim()) throw bad(`There is no text in “${u.name}”.`); const pages = []; let now = ''
    for (const l of t.split('\n')) { for (let i = 0; i <= l.length; i += 3000) { const x = l.slice(i, i + 3000); if (now.length + x.length > 3000 && now) { pages.push(now); now = '' } now += x + '\n' } } if (now.trim()) pages.push(now); return Object.assign(pages, { paged: false, empty: 0 })
  }
  drop(i) { if (/^[0-9a-f]{32}$/.test(i || '')) { this.open.delete(i); rmSync(join(this.dir, i + '.txt'), { force: true }) } }
}
