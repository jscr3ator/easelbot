// Reads the first rows of an Excel file, so a spreadsheet looks like one on the canvas. Values only: nothing in it is ever run.
import { inflateRawSync } from 'node:zlib'
const plain = s => s.replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|apos|amp);/g, (_, x) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[x]).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(0x10ffff, Number(n))))
function unzip(b) {
  let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error('Not a spreadsheet')
  const out = new Map(); let at = b.readUInt32LE(e + 16)
  for (let i = Math.min(b.readUInt16LE(e + 10), 2000); i > 0 && b.readUInt32LE(at) === 0x02014b50; i--) { const how = b.readUInt16LE(at + 10), size = b.readUInt32LE(at + 20), n = b.readUInt16LE(at + 28), name = b.toString('utf8', at + 46, at + 46 + n); out.set(name, { how, size, from: b.readUInt32LE(at + 42) }); at += 46 + n + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32) }
  return name => { const f = out.get(name); if (!f) return ''; const s = f.from + 30 + b.readUInt16LE(f.from + 26) + b.readUInt16LE(f.from + 28), d = b.subarray(s, s + f.size); return (f.how === 8 ? inflateRawSync(d, { maxOutputLength: 2e7 }) : d).toString('utf8') }
}
const column = r => { let n = 0; for (const c of r.match(/^[A-Z]+/)?.[0] || 'A') n = n * 26 + c.charCodeAt(0) - 64; return n - 1 }
/** Works out everyday formulas: sums, averages, shares, simple conditions. Anything else gives null. `cell(sheet, 'B4')` returns a value. */
export function work(f, sheet, cell) {
  const t = f.match(/"(?:[^"]|"")*"|(?:'[^']+'|[A-Za-z_][\w.]*)!|\$?[A-Z]{1,3}\$?\d+(?![\w(])|\d+\.?\d*(?:E[+-]?\d+)?|[A-Za-z_][\w.]*|<>|<=|>=|[-+*/^&=<>(),:%]/g) || []; let i = 0
  const no = () => { throw 0 }, num = v => Array.isArray(v) ? num(v[0]) : v === '' || v === undefined || v === null ? 0 : typeof v === 'boolean' ? +v : Number.isFinite(Number(v)) ? Number(v) : no(), eat = x => { if (t[i] !== x) no(); i++ }, flat = a => a.flat(3), nums = a => flat(a).filter(v => typeof v === 'number')
  const fns = { SUM: a => nums(a).reduce((x, y) => x + y, 0), AVERAGE: a => { const n = nums(a); return n.length ? n.reduce((x, y) => x + y, 0) / n.length : no() }, MIN: a => Math.min(...nums(a)), MAX: a => Math.max(...nums(a)), COUNT: a => nums(a).length, COUNTA: a => flat(a).filter(v => v !== '' && v !== undefined).length, ROUND: a => { const p = 10 ** num(a[1] ?? 0); return Math.round(num(a[0]) * p) / p }, ABS: a => Math.abs(num(a[0])), IF: a => (num(a[0]) ? a[1] : a[2] ?? false), IFERROR: a => a[0] }
  const spot = r => { const m = r.replaceAll('$', '').match(/^([A-Z]+)(\d+)$/); return [column(m[1]), Number(m[2])] }, name = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s }
  const atom = () => {
    let k = t[i++], on = sheet; if (k === undefined) no(); if (k === '(') { const v = cmp(); eat(')'); return v } if (k === '-') return -num(atom()); if (k === '+') return num(atom()); if (k[0] === '"') return k.slice(1, -1).replaceAll('""', '"'); if (/^\d/.test(k)) return Number(k)
    if (k.endsWith('!')) { on = k.slice(0, -1).replace(/^'|'$/g, ''); k = t[i++] || no() }
    if (/^\$?[A-Z]{1,3}\$?\d+$/.test(k)) { if (t[i] !== ':') return cell(on, k.replaceAll('$', '')); i++; const [c1, r1] = spot(k), [c2, r2] = spot(t[i++] || no()); if ((c2 - c1 + 1) * (r2 - r1 + 1) > 5000) no(); const out = []; for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) out.push(cell(on, name(c) + r)); return out }
    if (/^(IF|IFERROR)$/i.test(k) && t[i] === '(') { // only the part that counts is worked out, so “divide unless it is zero” works
      const parts = [[++i]]; for (let d = 0; ; i++) { if (t[i] === undefined) no(); if (t[i] === '(') d++; else if (t[i] === ')' && !d--) break; else if (t[i] === ',' && !d) { parts.at(-1).push(i); parts.push([i + 1]) } } parts.at(-1).push(i); const end = i + 1, at = p => { if (!p) return false; i = p[0]; const v = cmp(); return i === p[1] ? v : no() }
      let v; if (/^IF$/i.test(k)) v = at(parts[at(parts[0]) ? 1 : 2]); else try { v = at(parts[0]) } catch { v = at(parts[1]) } i = end; return v
    }
    const fn = Object.hasOwn(fns, k.toUpperCase()) && fns[k.toUpperCase()]; if (fn && t[i] === '(') { i++; const a = []; if (t[i] !== ')') do a.push(cmp()); while (t[i] === ',' && ++i); eat(')'); return fn(a) } if (/^(TRUE|FALSE)$/i.test(k)) return /^t/i.test(k); return no()
  }
  const pct = () => { let v = atom(); while (t[i] === '%') { i++; v = num(v) / 100 } return v }, pow = () => { const v = pct(); return t[i] === '^' ? (i++, num(v) ** num(pow())) : v }, chain = (next, ops) => { let v = next(); while (Object.hasOwn(ops, t[i])) v = ops[t[i++]](v, next()); return v }
  const times = () => chain(pow, { '*': (a, b) => num(a) * num(b), '/': (a, b) => num(b) ? num(a) / num(b) : no() }), plus = () => chain(times, { '+': (a, b) => num(a) + num(b), '-': (a, b) => num(a) - num(b) }), join = () => chain(plus, { '&': (a, b) => String(a ?? '') + String(b ?? '') }), cmp = () => chain(join, { '=': (a, b) => (a || 0) == (b || 0), '<>': (a, b) => (a || 0) != (b || 0), '<': (a, b) => num(a) < num(b), '>': (a, b) => num(a) > num(b), '<=': (a, b) => num(a) <= num(b), '>=': (a, b) => num(a) >= num(b) })
  try { const v = cmp(); return i === t.length && !Array.isArray(v) && (typeof v !== 'number' || Number.isFinite(v)) ? v : null } catch { return null }
}
/** [{ name, rows, more }] with text for each cell. A formula nobody has worked out yet is shown as the formula. */
export function sheets(data, rows = 30, cols = 10) {
  const file = unzip(data), shared = [...file('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m => plain((m[1] || '').replace(/<rPh[\s\S]*?<\/rPh>/g, ''))), rel = new Map([...file('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map(m => [m[0].match(/\bId="([^"]+)"/)?.[1], m[0].match(/\bTarget="([^"]+)"/)?.[1]]))
  const styles = file('xl/styles.xml'), own = new Map([...styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].map(m => [Number(m[1]), plain(m[2])])), looks = [...(styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] || '').matchAll(/<xf\b[^>]*numFmtId="(\d+)"/g)].map(m => Number(m[1]))
  const nice = (v, s) => { const n = Number(v), id = looks[s], f = own.get(id) || ''; if (!Number.isFinite(n) || v === '') return v; if (id === 9 || id === 10 || /%/.test(f)) return (n * 100).toFixed(/\.0/.test(f) || id === 10 ? 1 : 0) + '%'; if ((id >= 14 && id <= 17) || (/[dmy]{2}/i.test(f) && !/[#0]/.test(f))) return new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 10); const sign = f.match(/[$€£¥]/)?.[0]; return (sign ? sign : '') + (sign || !Number.isInteger(n) ? n.toLocaleString('en-US', { minimumFractionDigits: /\.0/.test(f) ? 2 : 0, maximumFractionDigits: 2 }) : /,/.test(f) ? n.toLocaleString('en-US') : String(n)) }
  const books = [...file('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].slice(0, 8).map(m => {
    const to = rel.get(m[0].match(/r:id="([^"]+)"/)?.[1]) || '', xml = file(to.startsWith('/') ? to.slice(1) : 'xl/' + to), all = [...xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)], cells = new Map()
    for (const r of all.slice(0, 5000)) for (const c of (r[1] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const at = c[1].match(/\br="([A-Z]+\d+)"/)?.[1]; if (!at) continue; const t = c[1].match(/\bt="(\w+)"/)?.[1], v = c[2]?.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1], f = c[2]?.match(/<f[^>]*>([\s\S]*?)<\/f>/)?.[1]; cells.set(at, { look: Number(c[1].match(/\bs="(\d+)"/)?.[1] || 0), ...(v !== undefined && v !== '' ? { v: t === 's' ? shared[Number(v)] ?? '' : t === 'b' ? v === '1' : t === 'str' || t === 'e' ? plain(v) : Number(v) } : t === 'inlineStr' ? { v: plain(c[2] || '') } : f ? { f: plain(f) } : { v: '' }) }) }
    return { name: plain(m[0].match(/\bname="([^"]*)"/)?.[1] || 'Sheet'), cells }
  }), by = new Map(books.map(b => [b.name, b.cells])), busy = new Set()
  const value = (s, at) => { const c = by.get(s)?.get(at); if (!c) return ''; if ('v' in c || !c.f) return c.v; const k = s + '!' + at; if (busy.has(k) || busy.size > 200) throw 0; busy.add(k); try { const v = work(c.f, s, value); if (v === null) throw 0; return c.v = v } finally { busy.delete(k) } }
  const show = (s, at, c) => { let v; try { v = value(s, at) } catch { return '=' + c.f } return typeof v === 'number' ? nice(v, c.look) : v === true ? 'Yes' : v === false ? 'No' : String(v ?? '') }
  return books.map(({ name, cells }) => {
    const lines = new Map(); for (const [at, c] of cells) { const [, l, n] = at.match(/^([A-Z]+)(\d+)$/), i = column(l); if (i < cols) { if (!lines.has(+n)) lines.set(+n, []); lines.get(+n)[i] = show(name, at, c) } }
    const all = [...lines].sort((a, b) => a[0] - b[0]).map(x => Array.from(x[1], y => y ?? '')).filter(r => r.some(Boolean)); return { name, rows: all.slice(0, rows), more: Math.max(0, all.length - rows) }
  })
}
