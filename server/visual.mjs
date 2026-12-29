// Turns what a connected app answered into things to look at: pictures, tables, charts, facts, links and documents.
// Plain data in, plain data out. Everything is cut to a sensible size, and nothing from the app is ever run or loaded.
const cap = (t, n) => { t = String(t ?? ''); return t.length > n ? t.slice(0, n - 1) + '…' : t }, isObj = v => v && typeof v === 'object' && !Array.isArray(v), web = u => typeof u === 'string' && /^https?:\/\/[^\s"<>]+$/.test(u)
const small = { url: 'URL', id: 'ID', api: 'API', html: 'HTML', pdf: 'PDF', sku: 'SKU' }
/** order_total, orderTotal and "order total" all read as "Order total". */
export const label = k => { const w = String(k).replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').trim().toLowerCase().split(/\s+/).map(x => small[x] || x).join(' '); return w.charAt(0).toUpperCase() + w.slice(1) }
const when = v => { const d = new Date(v); return Number.isNaN(+d) ? v : /T\d\d:/.test(v) ? d.toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : new Date(v + 'T12:00').toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) }
/** One value as short words. */
export function value(v) {
  if (v === null || v === undefined || v === '') return ''; if (v === true) return 'Yes'; if (v === false) return 'No'; if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) >= 1e4 ? v.toLocaleString('en') : String(+v.toFixed(4))
  if (typeof v === 'string') return /^\d{4}-\d\d-\d\d(T\d\d:\d\d.*)?$/.test(v) ? when(v) : cap(v.replace(/\s+/g, ' ').trim(), 240)
  if (Array.isArray(v)) return v.every(x => !x || typeof x !== 'object') ? cap(v.slice(0, 6).map(value).join(', ') + (v.length > 6 ? ` and ${v.length - 6} more` : ''), 200) : `${v.length} ${v.length === 1 ? 'item' : 'items'}`
  return cap(value(v.name ?? v.title ?? v.label ?? v.login ?? v.email ?? v.value ?? v.text ?? v.id ?? Object.values(v).find(x => typeof x !== 'object')), 120)
}
const nameKey = /^(title|name|full_?name|label|subject|headline|heading|summary|question|item|product|repo(sitory)?|path|key)$/i, urlKey = /(^|_)(url|link|href|html_url|web_?url|permalink)$|Url$|Link$/, dull = /^(_.*|object|cursor|etag|__typename|node_id|.*_(hash|token)|gravatar_id|icon|thumbnail|avatar.*|favicon|image|images|self|kind)$/i, timeKey = /^(date|day|month|year|week|quarter|hour|time|period|timestamp|created(_at)?|x)$/i
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^\s*[$€£¥]?\s*-?[\d,]+(\.\d+)?\s*%?\s*$/.test(v) && /\d/.test(v) && v.length < 18 ? Number(v.replace(/[^\d.-]/g, '')) : null
/** A short row of numbers with names is easier to see than to read. */
function chartOf(rows, cols, name) {
  if (rows.length < 3 || rows.length > 40 || cols.length < 2 || cols.length > 4) return null; const by = cols.find(c => timeKey.test(c)) || (cols.length === 2 && cols.find(c => rows.every(r => typeof r[c] === 'string' && r[c].length < 28 && num(r[c]) === null)))
  const what = by && cols.find(c => c !== by && !/(^|_)(id|year|lat|lng|lon|phone|zip|number|no)$/i.test(c) && rows.every(r => num(r[c]) !== null)); if (!what || new Set(rows.map(r => String(r[by]))).size !== rows.length) return null
  return { is: 'chart', name: `${label(what)} by ${label(by).toLowerCase()}`, title: name, style: timeKey.test(by) && rows.length > 8 ? 'line' : 'bar', labels: rows.map(r => cap(value(r[by]).replace(/, \d{4}$/, ''), 24)), values: rows.map(r => num(r[what])) }
}
function rowsOf(list, name) {
  const all = list.length, rows = list.slice(0, 40), keys = [...new Set(rows.flatMap(r => Object.keys(r)))], url = keys.find(k => urlKey.test(k) && rows.some(r => web(r[k]))), named = keys.find(k => nameKey.test(k) && rows.some(r => typeof r[k] === 'string'))
  const full = k => rows.filter(r => value(r[k]) !== '').length, long = k => rows.reduce((n, r) => n + String(typeof r[k] === 'string' ? r[k] : '').length, 0) / rows.length
  let cols = keys.filter(k => k !== url && !dull.test(k) && !(urlKey.test(k) && rows.some(r => web(r[k]))) && full(k) > rows.length * .3); const body = cols.find(k => k !== named && long(k) > 90)
  if (named && (body || (url && cols.length < 4))) return { is: 'links', title: name, items: rows.slice(0, 12).map(r => ({ title: cap(value(r[named]), 140), url: web(r[url]) ? r[url] : '', text: body ? cap(String(r[body] || '').replace(/[#*`>]+/g, '').replace(/\s+/g, ' ').trim(), 220) : cols.filter(k => k !== named).slice(0, 3).map(k => value(r[k])).filter(Boolean).join(', ') })), more: Math.max(0, all - 12) }
  if (rows.length > 1) { const more = cols.filter(k => k === named || /status|state|price|total|amount/i.test(k) || new Set(rows.map(r => value(r[k]))).size > 1); if (more.length > 1) cols = more } // the same in every row says nothing
  cols = cols.filter(k => !(/uri$/i.test(k) && rows.every(r => typeof r[k] !== 'string' || !web(r[k]))))
  if (named) cols = [named, ...cols.filter(k => k !== named)]; cols = cols.slice(0, 6); if (!cols.length) cols = keys.slice(0, 4); const seen = chartOf(rows, cols, name); if (seen) return seen
  return { is: 'table', title: name, columns: cols.map(label), rows: rows.slice(0, 20).map(r => cols.map(k => cap(value(typeof r[k] === 'string' ? r[k].replace(/^(\d{4}-\d\d-\d\d)T\d\d:.*$/, '$1') : r[k]), 90))), ...(url && { links: rows.slice(0, 20).map(r => web(r[url]) ? r[url] : '') }), more: Math.max(0, all - 20) }
}
const lists = o => isObj(o) && Object.values(o).some(v => Array.isArray(v) && v.length && v.every(isObj))
function fromData(d, name = '', deep = 0) {
  if (Array.isArray(d) && d.length && d.length < 7 && deep < 3 && d.every(isObj) && d.some(x => Object.values(x).some(lists))) return d.flatMap(x => { const v = Object.values(x).find(lists) || x, as = value(v.title ?? v.name ?? v.uri ?? v.url ?? v.query ?? '').replace(/^\w+:\/\//, ''); return fromData(Object.fromEntries(Object.entries(v).filter(([, y]) => Array.isArray(y))), as, deep + 1).map(p => ({ ...p, title: as ? label(as) : p.title })) }) // several answers in one
  if (Array.isArray(d)) { if (!d.length) return [{ is: 'none', text: name ? `No ${label(name).toLowerCase()} found` : 'Nothing found' }]; if (d.every(isObj)) return [rowsOf(d, name && label(name))]; return [{ is: 'list', title: name && label(name), items: d.slice(0, 20).map(x => cap(value(x), 200)), more: Math.max(0, d.length - 20) }] }
  if (!isObj(d)) return d === null || d === undefined || d === '' ? [] : words(String(d))
  const keys = Object.keys(d); if (keys.length === 1 && /^(error|err)$/i.test(keys[0])) return []; if (keys.length === 1 && typeof d[keys[0]] === 'object' && deep < 3) return fromData(d[keys[0]], /^(data|result|results|items|response|value|content|output)$/i.test(keys[0]) ? name : keys[0], deep + 1); if (keys.length === 1 && typeof d[keys[0]] === 'string') return words(d[keys[0]])
  const many = keys.filter(k => Array.isArray(d[k]) && d[k].length && d[k].every(isObj)), prose = keys.filter(k => typeof d[k] === 'string' && d[k].length > 240), plain = keys.filter(k => !many.includes(k) && !prose.includes(k) && !dull.test(k) && value(d[k]) !== '')
  const nums = plain.filter(k => typeof d[k] === 'number'); if (!many.length && !prose.length && nums.length === plain.length && nums.length > 3 && nums.length <= 16 && Math.max(...nums.map(k => Math.abs(d[k]))) < 200 * (Math.min(...nums.map(k => Math.abs(d[k]))) || 1)) return [{ is: 'chart', title: name && label(name), name: name ? label(name) : 'Amount', style: 'bar', labels: nums.map(k => cap(label(k), 24)), values: nums.map(k => d[k]) }]
  const main = plain.find(k => nameKey.test(k) && typeof d[k] === 'string'), link = plain.find(k => web(d[k])), facts = plain.filter(k => k !== main && k !== link).slice(0, 12).map(k => [label(k), cap(value(d[k]), 160)]), out = []
  const paging = many.length && facts.length && facts.every(([k]) => /total|count|page|more|limit|offset|next|size|success|ok/i.test(k)); if (main || (facts.length && !paging)) out.push({ is: 'facts', title: main ? value(d[main]) : name && label(name), url: link ? d[link] : '', rows: facts })
  for (const k of many.slice(0, 3)) out.push(rowsOf(d[k], label(k))); for (const k of prose.slice(0, 2)) out.push({ is: 'doc', title: label(k), text: cap(d[k], 5000) }); return out
}
const tableIn = t => { const m = t.match(/^\|.+\|[ \t]*\n\|[\s:|-]+\|[ \t]*\n(?:\|.*\|[ \t]*(?:\n|$))+/m); if (!m) return null; const [head, , ...rows] = m[0].trim().split('\n').map(l => l.trim().slice(1, -1).split(/(?<!\\)\|/).map(x => x.trim().replace(/\*\*|`/g, ''))); return { at: m.index, len: m[0].length, part: { is: 'table', columns: head.slice(0, 6), rows: rows.slice(0, 20).map(r => r.slice(0, 6).map(x => cap(x, 90))), more: Math.max(0, rows.length - 20) } } }
/** Text the way it was meant: data becomes a table, "Title: … URL: …" becomes links, the rest reads like a page. */
function words(t) {
  t = t.trim(); if (!t) return []; const raw = t.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/)?.[1] || t
  if (/^[[{]/.test(raw)) try { return fromData(JSON.parse(raw)) } catch { const lines = raw.split('\n').filter(l => l.trim()); if (lines.length > 1) try { return fromData(lines.map(l => JSON.parse(l))) } catch {} }
  const found = [...t.matchAll(/^\W*(?:title|name)\W*:\s*"?([^\n"]{2,200})"?,?\s*\n(?:.*\n){0,3}?\W*(?:url|link)\W*:\s*"?(https?:\/\/[^\s"<>]+)/gim)]; if (found.length > 1) return [{ is: 'links', items: found.slice(0, 12).map((m, i) => ({ title: cap(m[1].trim(), 140), url: m[2], text: cap(t.slice(m.index + m[0].length, found[i + 1]?.index).replace(/^\W*(text|snippet|content|description|summary|highlights?)\W*:/im, '').replace(/[#*`>]+/g, '').replace(/\s+/g, ' ').trim(), 220) })), more: Math.max(0, found.length - 12) }]
  const tb = tableIn(t); if (tb) return [...prose(t.slice(0, tb.at)), tb.part, ...prose(t.slice(tb.at + tb.len))]; return prose(t)
}
const prose = t => t.trim() ? [{ is: 'doc', text: cap(t.trim(), 5000) }] : []
/** An agent looking up which tools it has, or being told that one did not work, is its own business: nothing for the canvas. */
const inner = x => /^tools\.[\w$.[\]"'-]+/.test(String(x || ''))
const people = p => {
  if (p.is === 'links') { const items = p.items.filter(i => !inner(i.title)); return items.length ? { ...p, items } : null }
  if (p.is === 'list') { const items = p.items.filter(i => !inner(i)); return items.length ? { ...p, items } : null } if (p.is === 'table') { const keep = p.rows.map(r => !r.some(inner)); return keep.some(Boolean) ? { ...p, rows: p.rows.filter((_, i) => keep[i]), ...(p.links && { links: p.links.filter((_, i) => keep[i]) }) } : null }
  return p.is === 'facts' && (inner(p.title) || (p.rows.length === 1 && /^error$/i.test(p.rows[0][0]))) ? null : p
}
/** Everything an app sent back, as parts to draw. Pictures come out as data for the caller to keep. */
export function visual(content = [], structured) {
  const pics = [], parts = [], say = []; for (const c of (Array.isArray(content) ? content : []).slice(0, 40)) {
    const uri = c?.uri || c?.url || c?.source?.data && `data:${c.source.media_type};base64,${c.source.data}` || '', data = c?.type === 'image' && typeof c.data === 'string' ? c.data : String(uri).match(/^data:image\/(?:png|jpe?g|gif|webp);base64,(.+)$/)?.[1]
    if (data) { if (pics.length < 8 && data.length < 14e6) pics.push(Buffer.from(data, 'base64')) } else if (c?.type === 'resource_link' && web(c.uri)) parts.push({ is: 'links', items: [{ title: cap(c.title || c.name || c.uri, 140), url: c.uri, text: cap(c.description, 220) }], more: 0 })
    else { const t = c?.text ?? c?.resource?.text; if (typeof t === 'string' && t.trim()) say.push(t) }
  }
  if (isObj(structured) && Object.keys(structured).length) parts.unshift(...fromData(structured)); else for (const t of say.slice(0, 6)) parts.push(...words(t)); if (!parts.length && !pics.length) for (const t of say) parts.push(...words(t))
  return { pics, parts: parts.map(people).filter(Boolean).filter(p => p.is !== 'none' || (parts.length === 1 && !pics.length)).slice(0, 6) }
}
/** What was asked of the app, as short pairs. */
export const inputs = (i = {}) => Object.entries(i).filter(([k, v]) => !dull.test(k) && value(v) !== '' && !(typeof v === 'string' && v.length > 400)).slice(0, 5).map(([k, v]) => [label(k), cap(value(v), 90)])
/** "list_orders" on "clay-shop" reads as "List orders". */
export const action = (tool, app = '') => { const w = label(tool), a = label(app).split(' ')[0]; const cut = a.length > 2 && w.toLowerCase().startsWith(a.toLowerCase() + ' ') ? w.slice(a.length + 1) : w; const end = a.length > 2 && cut.toLowerCase().endsWith(' ' + a.toLowerCase()) ? cut.slice(0, -a.length - 1) : cut; return cap(end.charAt(0).toUpperCase() + end.slice(1), 60).replace(/\bgit hub\b/gi, 'GitHub') }
/** One call that OpenCode wrote as code: which app and tool it was for. */
export const inCode = code => {
  const t = String(code || ''), m = [...t.matchAll(/tools(?:\[\s*["'`]([\w.-]+)["'`]\s*\]|\.(\w+))(?:(?:\[\s*["'`]([\w.-]+)["'`]\s*\]|\.(\w+)))?\s*\(/g)].at(-1); if (!m) return
  const inner = m[3] || m[4], asked = {}; for (const x of t.slice(m.index + m[0].length).match(/^\s*\{([^{}]{0,2000})\}/)?.[1].matchAll(/["']?(\w+)["']?\s*:\s*(?:"([^"\\]*)"|'([^'\\]*)'|(-?\d+(?:\.\d+)?|true|false)\b)/g) || []) asked[x[1]] = x[2] ?? x[3] ?? x[4]
  return { ...(inner ? { app: m[1] || m[2], tool: inner } : { name: m[1] || m[2] }), input: asked }
}
