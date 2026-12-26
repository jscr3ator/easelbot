import { settings } from './calm.mjs'
import { randomBytes } from 'node:crypto'
import { createServer, request } from 'node:http'
import { request as secureRequest } from 'node:https'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { readFileSync, writeFileSync, readdirSync, realpathSync, statSync, renameSync, unlinkSync, existsSync } from 'node:fs'
import { join, relative, posix } from 'node:path'
import { spawnSync } from 'node:child_process'
import { tracked } from './changes.mjs'
import { near } from './files.mjs'
import { devScript, madeAlone, noFront, pageAt, resolvePreview, serverFile } from './preview.mjs'

const bad = (message, status = 409) => Object.assign(new Error(message), { status })
const key = () => randomBytes(24).toString('hex')
const space = c => /\s/.test(c)
const escapeText = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\xa0', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', euro: '€', trade: '™' }
const latin = 'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ')
latin.forEach((name, i) => { entities[name] = String.fromCharCode(160 + i) })
function decode(s) {
  return s.replaceAll('\r\n', '\n').replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, name) => {
    if (name[0] !== '#') return Object.hasOwn(entities, name) ? entities[name] : all
    const n = Number(name.slice(1).replace(/^x/i, '0x'))
    return n && n <= 0x10ffff ? String.fromCodePoint(n) : '�'
  })
}

function quoted(s, i, escapes = true) {
  const quote = s[i++]
  while (i < s.length) {
    if (escapes && s[i] === '\\') i += 2
    else if (s[i++] === quote) return i
  }
  return s.length
}

function expressionEnd(s, at) {
  let depth = 1, i = at + 1
  while (depth && i < s.length) {
    if (s.startsWith('/*', i)) i = commentEnd(s, i)
    else if (s.startsWith('//', i)) { i = s.indexOf('\n', i); if (i < 0) return s.length }
    else if (s[i] === '"' || s[i] === "'" || s[i] === '`') i = quoted(s, i)
    else {
      if (s[i] === '{') depth++
      if (s[i] === '}') depth--
      i++
    }
  }
  return i
}

const empty = new Set('area base br col embed hr img input link meta source track wbr'.split(' '))
// These may end without a closing tag: at the next one of their kind, or with what they are in.
const loose = { li: ['li'], dt: ['dt', 'dd'], dd: ['dt', 'dd'], tr: ['tr'], td: ['td', 'th'], th: ['td', 'th'], option: ['option'] }
const optional = new Set([...Object.keys(loose), 'p', 'thead', 'tbody', 'tfoot', 'optgroup', 'html', 'body'])
const endsP = new Set('address article aside blockquote details div dl fieldset figure footer form h1 h2 h3 h4 h5 h6 header hr main nav ol p pre section table ul'.split(' '))
const plainName = a => (a?.value || '').trim().replace(/\s+/g, ' ')

// Keep offsets in the original string, including CRLF and both halves of a surrogate pair.
function html(s, jsx = false) {
  const texts = [], images = [], styles = [], policy = [], elements = [], open = []
  let opened = null // the tag right before a text, when nothing stands between them
  let head, body, first, i = 0, start = 0, depth = 0
  // Where each element starts and ends. Whenever the browser might see it differently, the end stays unknown.
  function begin(tag, attrs, at, end) {
    if (tag.startsWith('!') || tag.startsWith('?')) return
    const drawing = open.some(e => e.tag === 'svg'), top = open.at(-1)
    if (!drawing) {
      const p = open.findLastIndex(e => e.tag === 'p')
      if (loose[tag]?.includes(top?.tag)) open.pop().end = at
      else if (endsP.has(tag) && p >= 0) {
        if (p === open.length - 1) open.pop().end = at
        else { for (const e of open) e.unclear = true; open.length = p }
      }
    }
    const e = { tag, start: at, mark: plainName(attrs.get('id')), cls: plainName(attrs.get('class')), hidden: open.some(e => e.tag === 'template') }
    elements.push(e)
    if (empty.has(tag) || drawing && s[end - 2] === '/') e.end = end
    else open.push(e)
  }
  function finish(tag, at, end) {
    const i = open.findLastIndex(e => e.tag === tag)
    if (i < 0) return
    const [e, ...inside] = open.splice(i)
    for (const x of inside) if (optional.has(x.tag)) x.end = at
    if (tag === 'svg' || inside.every(x => optional.has(x.tag))) e.end = end
  }
  const text = end => {
    if (end <= start || (jsx && !depth)) return
    const raw = s.slice(start, end)
    if (!raw.trim()) return
    const value = decode(raw)
    if (!value.trim()) return
    let a = start + raw.length - raw.trimStart().length, b = start + raw.trimEnd().length
    // Keep encoded spaces, including nonbreaking ones, in their original spelling.
    if (value.trim() !== value && raw.includes('&')) {
      while (s[a] === '&') {
        const stop = s.indexOf(';', a) + 1
        if (!stop || stop > b || decode(s.slice(a, stop)).trim()) break
        a = stop
        while (a < b && space(s[a])) a++
      }
      while (s[b - 1] === ';') {
        const from = s.lastIndexOf('&', b - 1)
        if (from < a || decode(s.slice(from, b)).trim()) break
        b = from
        while (b > a && space(s[b - 1])) b--
      }
    }
    texts.push({ start: a, end: b, value: value.trim(), tag: opened })
  }
  while (i < s.length) {
    if (jsx && depth && s[i] === '{') {
      // Treat embedded code as opaque, even when it contains markup in strings.
      text(i)
      i = expressionEnd(s, i)
      start = i
      continue
    }
    if (jsx && !depth) {
      if ('"\'`'.includes(s[i])) { i = quoted(s, i); continue }
      if (s.startsWith('//', i)) { i = s.indexOf('\n', i); if (i < 0) break; continue }
      if (s.startsWith('/*', i)) { i = commentEnd(s, i); continue }
    }
    if (s[i] !== '<' || !/[a-z!/?]/i.test(s[i + 1] || '')) { i++; continue }
    text(i)
    opened = null
    const at = i++
    if (s.startsWith('!--', i)) { const end = s.indexOf('-->', i + 3); start = i = end < 0 ? s.length : end + 3; continue }
    const closing = s[i] === '/'
    if (closing) i++
    const from = i
    while (i < s.length && !/[\s/>]/.test(s[i])) i++
    const tag = s.slice(from, i).toLowerCase(), attrs = new Map()
    while (i < s.length && s[i] !== '>') {
      if (jsx && s[i] === '{') { i = expressionEnd(s, i); continue }
      if (/[\s/=]/.test(s[i])) { i++; continue }
      const a = i
      while (i < s.length && !/[\s=/>]/.test(s[i])) i++
      const name = s.slice(a, i).toLowerCase()
      while (space(s[i])) i++
      if (s[i] !== '=') continue
      i++
      while (space(s[i])) i++
      const q = s[i] === '"' || s[i] === "'"
      const begin = i + Number(q)
      if (jsx && s[i] === '{') { i = expressionEnd(s, i); continue }
      if (q) i = quoted(s, i, false)
      else while (i < s.length && !/[\s>]/.test(s[i])) i++
      const end = i - Number(q)
      attrs.set(name, attrs.has(name) ? null : { start: begin, end, value: decode(s.slice(begin, end)), q })
    }
    if (i >= s.length) { start = s.length; break }
    start = ++i
    if (closing) {
      if (tag === 'head') head ??= at
      if (!jsx) finish(tag, at, i)
      depth = Math.max(0, depth - 1)
      continue
    }
    if (!tag.startsWith('!')) { first ??= at; opened = tag }
    if (!jsx) begin(tag, attrs, at, i)
    if (tag === 'body') body ??= i
    if (tag === 'meta' && attrs.get('http-equiv')?.value.trim().toLowerCase() === 'content-security-policy') policy.push([at, i])
    if (tag === 'img' && attrs.get('src')) images.push(attrs.get('src'))
    if (s[i - 2] === '/' && jsx) continue
    if (['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noscript'].includes(tag)) {
      let end = i
      while ((end = s.indexOf('</', end)) >= 0) {
        if (s.slice(end + 2, end + 2 + tag.length).toLowerCase() === tag && /[\s/>]/.test(s[end + 2 + tag.length])) break
        end += 2
      }
      if (end < 0) { start = s.length; break }
      if (tag === 'style') styles.push({ start: i, end })
      start = i = end
    }
    depth++
  }
  text(s.length)
  return { texts, images, styles, policy, elements, insert: head ?? body ?? first ?? 0 }
}

function inject(s) {
  const { insert, policy } = html(s)
  policy.push([insert, insert, '<script src="/__easelbot/frame.js"></script>'])
  for (const [a, b, value = ''] of policy.sort(([a], [b]) => b - a)) s = s.slice(0, a) + value + s.slice(b)
  return s
}

function commentEnd(s, i) { const end = s.indexOf('*/', i + 2); return end < 0 ? s.length : end + 2 }
// Collapse whitespace between tokens only. Spaces inside a quoted attribute matter.
function normal(s, tight = '') {
  let out = '', gap = false
  for (let i = 0; i < s.length;) {
    const c = s[i]
    if (space(c)) { gap = true; i++; continue }
    if (gap && out && !tight.includes(c) && !tight.includes(out.at(-1))) out += ' '
    gap = false
    const end = c === '"' || c === "'" ? quoted(s, i) : i + (c === '\\' ? 2 : 1)
    out += s.slice(i, end)
    i = end
  }
  return out
}
const important = /!\s*important\s*$/i
const property = /^(?:--[\w-]+|-?[a-z][\w-]*)$/i

// Each block owns its declarations. Strings, comments and function arguments cannot end a block.
function css(s, start, end, rules, uses) {
  const stack = [{ media: '', base: true }]
  let i = start, parts = [], level = 0
  function declaration(rule) {
    const colon = parts.findIndex(p => p.word === ':')
    if (!rule || colon !== 1 || parts.length < 3 || !property.test(parts[0].word)) return
    const name = parts[0].word, value = parts.slice(2)
    const priority = /^important$/i.test(value.at(-1).word) && value.at(-2)?.word === '!'
    if (priority) value.splice(-2)
    if (!value.length) return
    const start = value[0].start, end = value.at(-1).end
    rule.props.push({ name, start, end, priority, value: s.slice(start, end), split: value.some((p, j) => j && s.slice(value[j - 1].end, p.start).includes('/*')) })
    for (let j = 2; j < value.length; j++) if (value[j - 2].word.toLowerCase() === 'var' && value[j - 1].word === '(') {
      const n = value[j].word
      uses.set(n, (uses.get(n) || 0) + 1)
      if (/^font(-size)?$/i.test(name)) uses.type = (uses.type || new Set()).add(n)
    }
  }
  while (i < end) {
    const at = i, c = s[i++], parent = stack.at(-1)
    if (space(c)) continue
    if (c === '/' && s[i] === '*') { i = commentEnd(s, at); continue }
    if (!level && c === '{') {
      const name = parts.map((p, j) => (j && p.start > parts[j - 1].end ? ' ' : '') + p.word).join('')
      const group = name.startsWith('@'), query = /^@media\b/i.test(name) && name.slice(6).trim()
      const media = query ? [parent.media, query].filter(Boolean).join(' and ') : parent.media
      const base = parent.base && /^@layer\b/i.test(name)
      const selector = group ? parent.rule?.selector : name
      const rule = selector ? { selector, media, base: !group && parent.base, open: at, props: [] } : null
      stack.push({ rule, media, base, group })
      parts = []
    } else if (!level && (c === ';' || c === '}')) {
      declaration(parent.rule)
      parts = []
      if (c === '}' && stack.length > 1) {
        stack.pop()
        if (parent.rule && (!parent.group || parent.rule.props.length)) rules.push({ ...parent.rule, end: at })
      }
    } else {
      if (c === '"' || c === "'") i = quoted(s, at)
      else if (c === '\\') i++
      else if (c === '(' || c === '[') level++
      else if ((c === ')' || c === ']') && level) level--
      else if (/[\w-]/.test(c)) while (i < end && /[\w-]/.test(s[i])) i++
      parts.push({ word: s.slice(at, i), start: at, end: i })
    }
  }
}

const blocked = name => name.startsWith('.') || ['node_modules', 'dist', 'build', 'out'].includes(name)
const source = /\.(tsx|jsx|vue|svelte|scss)$/i
const picture = /\.(png|gif|jpe?g|webp|avif|svg|ico|bmp)$/i
const page = /\.html?$/i
const sheet = /\.css$/i
const list = project => [...project.files].map(([path, f]) => ({ path, kind: f.kind }))
function projectAt(root, folder) {
  const files = new Map(), paths = []
  let framework = false
  function walk(dir) {
    for (const item of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (blocked(item.name) || item.name.includes('\\')) continue
      const path = dir + item.name
      if (item.isDirectory()) walk(path + '/')
      if (!item.isFile()) continue
      if (/^tailwind\.config\./.test(item.name)) framework = true
      if (item.name === 'package.json') {
        try { const p = JSON.parse(readFileSync(join(root, path))); if (p.dependencies?.tailwindcss || p.devDependencies?.tailwindcss) framework = true } catch {}
      }
      if (page.test(path) || sheet.test(path) || source.test(path) || picture.test(path)) paths.push(path)
    }
  }
  walk('')
  const ignored = new Set()
  if (paths.length && tracked(root)) {
    const git = spawnSync('git', ['check-ignore', '--no-index', '--stdin', '-z'], { cwd: root, input: paths.join('\0') + '\0', encoding: 'utf8', timeout: 3000, env: { ...process.env, LC_ALL: 'C', ...settings() } })
    // A leftover .git somewhere above is not a history: then nothing is ignored.
    const none = git.status === 128 && /not a git repository/i.test(git.stderr || '')
    if (!none && ![0, 1].includes(git.status)) throw bad('Could not check which files you can change.')
    for (const path of git.stdout.split('\0')) ignored.add(path)
  }
  for (const path of paths) {
    if (ignored.has(path)) continue
    const kind = picture.test(path) ? 'image' : page.test(path) ? 'html' : sheet.test(path) ? 'css' : 'source'
    if (kind === 'source') framework = true
    const full = join(root, path)
    if (realpathSync(full) !== full) continue
    const f = { path, full, kind, styles: [], uses: new Map() }
    if (kind !== 'image') {
      const bytes = readFileSync(full), s = bytes.toString()
      if (!bytes.equals(Buffer.from(s)) || s.includes('\0')) continue
      f.s = s
      if (kind === 'css') f.styles.push({ start: 0, end: s.length })
      else if (!path.endsWith('.scss')) Object.assign(f, html(s, /\.[jt]sx$/i.test(path)))
      for (const style of f.styles) css(s, style.start, style.end, style.rules = [], f.uses)
    }
    files.set(path, f)
  }
  const prefix = folder && folder !== root ? near(root, folder) + '/' : ''
  const locate = path => prefix && !path.startsWith(prefix) ? prefix + path : path
  return { files, framework, locate }
}

function tokens(project) {
  const result = [], uses = new Map(), type = new Set()
  for (const f of project.files.values()) {
    for (const [name, n] of f.uses) uses.set(name, (uses.get(name) || 0) + n)
    for (const name of f.uses.type || []) type.add(name)
    for (const style of f.styles) for (const rule of style.rules) {
      if (!rule.base || !rule.selector.split(',').every(name => /^(?:html|:root)$/i.test(name.trim()))) continue
      for (const p of rule.props) if (p.name.startsWith('--')) {
        const { name, value } = p
        const kind = /^(#|(?:rgb|hsl|oklch|oklab|lab|lch|color|hwb)a?\(|red$|black$|white$|transparent$)/i.test(value) || /color|colour/i.test(name) ? 'color'
          : /^-?[\d.]+(?:px|r?em|%|pt|v[wh]|ch)$|^(?:calc|clamp)\(/i.test(value) ? 'size' : /font|family/i.test(name) ? 'font' : 'other'
        result.push({ name, value, kind, file: f.path, p })
      }
    }
  }
  return result.map(t => ({ ...t, uses: uses.get(t.name) || 0, ...(t.kind === 'size' && type.has(t.name) && { type: true }) }))
}

function validValue(s) {
  if (!s.trim() || s.length > 300 || /[{};<\\\x00-\x1f]|expression|\/\*|\*\/|(?:image-set|image|src)\s*\(/i.test(s)) return false
  let depth = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '"' || s[i] === "'") {
      const end = quoted(s, i)
      if (end <= i + 1 || s[end - 1] !== s[i]) return false
      i = end - 1
    } else if (s[i] === '(') {
      if (/url\s*$/i.test(s.slice(0, i)) && !/^\s*['"]?(?!\/\/)[\w./#%+-]+['"]?\s*\)/.test(s.slice(i + 1))) return false
      depth++
    } else if (s[i] === ')' && --depth < 0) return false
  }
  return depth === 0
}

function changeValue(file, p, { before, after }) {
  if (!p || p.split || normal(p.value) !== normal(before.replace(important, ''))) return
  return { file, start: p.start, end: p.end, value: p.priority ? after.replace(important, '').trimEnd() : after }
}

function ruleEdit(project, c) {
  if (typeof c.sheet !== 'string' || typeof c.selector !== 'string' || typeof c.property !== 'string' || !property.test(c.property)) return
  const match = /^(.+?)(?:(?:#|::?)style[-:=#]?(\d+))?$/i.exec(c.sheet)
  if (!match) return
  const file = project.locate(match[1]), number = match[2]
  const f = project.files.get(file)
  if (!f || !['css', 'html'].includes(f.kind)) return
  const styles = number == null ? f.styles : /^\d+$/.test(number) && f.kind === 'html' ? [f.styles[Number(number)]] : []
  const media = s => normal(s, ':,').replace(/^@media\s*/i, '')
  const selector = normal(c.selector, ',>+~'), query = media(String(c.media || ''))
  const rule = styles.flatMap(style => style?.rules || []).filter(r => normal(r.selector, ',>+~') === selector && media(r.media) === query).sort((a, b) => a.open - b.open).at(-1)
  if (!rule || !rule.selector) return
  const props = rule.props.filter(p => p.name === c.property)
  if (props.length) return changeValue(file, props.findLast(p => p.priority) || props.at(-1), c)
  if (c.before) return
  const body = f.s.slice(rule.open + 1, rule.end), trim = body.trimEnd()
  const start = rule.open + 1 + trim.length, newline = body.includes('\r\n') ? '\r\n' : '\n'
  const gap = body.includes('\n') ? newline + (body.match(/\n([ \t]*)\S/)?.[1] ?? '  ') : body.startsWith(' ') ? ' ' : ''
  const semi = trim && !/[;}]$/.test(trim) ? ';' : ''
  return { file, start, end: start, value: semi + gap + c.property + ':' + (gap ? ' ' : '') + c.after + ';' }
}

/** One whole element, and its line when nothing else is on it. Only when the page and the file agree on which one it is. */
function removal(project, c) {
  if (typeof c.path !== 'string' || c.path.startsWith('//') || c.path.split('/').some(blocked) || /[\\:]/.test(c.path)) return
  const file = project.locate(c.path || 'index.html'), f = project.files.get(file)
  if (f?.kind !== 'html' || [...project.files.values()].some(f => f.kind === 'source') || ['html', 'head', 'body'].includes(c.tag)) return
  const same = f.elements.filter(e => !e.hidden && e.tag === c.tag && e.mark === c.mark && e.cls === c.cls), e = Number.isInteger(c.nth) && same[c.nth]
  if (!e || same.length !== c.count || !e.end || e.unclear) return
  if (same.length > 1 && f.texts.filter(t => t.start >= e.start && t.end <= e.end).map(t => t.value).join('').replace(/\s+/g, '').slice(0, 2000) !== c.said) return
  let { start, end } = e
  const line = f.s.lastIndexOf('\n', start - 1) + 1, next = f.s.indexOf('\n', end), stop = next < 0 ? f.s.length : next + 1
  if (!f.s.slice(line, start).trim() && !f.s.slice(end, stop).trim()) { start = line; end = stop }
  return { file, start, end, value: '', whole: true }
}

function edit(project, c, definitions) {
  if (typeof c?.before !== 'string' || typeof c.after !== 'string' || !c.after.isWellFormed() || c.after.includes('\0')) return
  const { before, after } = c
  if (c.kind === 'remove') return removal(project, c)
  if (c.kind === 'text' || c.kind === 'image') {
    if (typeof c.path !== 'string' || c.path.startsWith('//') || c.path.split('/').some(blocked) || /[\\:]/.test(c.path)) return
    const path = project.locate(c.path.replace(/^\//, '') + (c.path.endsWith('/') || !c.path ? 'index.html' : ''))
    const pageFile = project.files.get(path)
    if (c.kind === 'image') {
      if (project.framework || pageFile?.kind !== 'html' || after.split('/').some(blocked) || /[\\:?#]/.test(after) || after.startsWith('//')) return
      const target = after.startsWith('/') ? project.locate(after.slice(1)) : posix.join(posix.dirname(path), after)
      const hits = pageFile.images.filter(a => a.value === before)
      if (hits.length !== 1 || project.files.get(target)?.kind !== 'image') return
      const src = escapeText(after).replaceAll('"', '&quot;').replaceAll("'", '&#39;')
      return { file: path, ...hits[0], value: hits[0].q ? src : '"' + src + '"' }
    }
    const candidates = project.framework ? [...project.files.values()].filter(f => f.texts) : pageFile?.kind === 'html' ? [pageFile] : []
    const needle = before.trim()
    if (!needle) return
    let hits = candidates.flatMap(f => f.texts.filter(t => t.value === needle).map(t => ({ f, t })))
    // The same words more than once: certain only when the page and the file agree on how often, and on the tag around this one.
    if (hits.length > 1 && candidates.length === 1 && hits.length === c.count && Number.isInteger(c.nth) && hits[c.nth] && (!hits[c.nth].t.tag || hits[c.nth].t.tag === c.tag)) hits = [hits[c.nth]]
    if (hits.length !== 1) return
    const [{ f, t }] = hits
    if (f.kind === 'source' && /[{}]/.test(before + after)) return
    return { file: f.path, start: t.start, end: t.end, value: escapeText(after.trim()) }
  }
  if (project.framework || !validValue(after) || !after.replace(important, '').trim()) return
  if (c.kind === 'token') {
    const matches = definitions.filter(t => t.name === c.name)
    if (matches.length === 1) return changeValue(matches[0].file, matches[0].p, c)
  }
  if (c.kind === 'rule') return ruleEdit(project, c)
}

function plan(project, changes) {
  const saved = [], ask = [], edits = new Map(), definitions = tokens(project)
  for (const c of changes) {
    const e = edit(project, c, definitions), group = edits.get(e?.file) || []
    if (!e || group.some(p => e.start === p.start && (e.end !== e.start || p.end !== p.start))) {
      ask.push({ id: c?.id, why: 'I could not tell exactly what to change safely.' })
      continue
    }
    group.push(e)
    edits.set(e.file, group)
    saved.push(c.id)
  }
  const batch = []
  for (const [path, group] of edits) {
    const before = project.files.get(path).s
    let after = before
    // What was changed inside something that goes, goes with it.
    const kept = group.filter(e => !group.some(g => g.whole && g !== e && g.start <= e.start && e.end <= g.end))
    for (const e of kept.sort((a, b) => b.start - a.start)) after = after.slice(0, e.start) + e.value + after.slice(e.end)
    if (before !== after) batch.push({ path, before, after })
  }
  // Taking something out moves its neighbours, so the page has to look for them again.
  batch.moved = [...edits.values()].flat().some(e => e.whole)
  return { saved, ask, batch }
}

// Check every original before replacing any file, including on redo.
function write(project, batch, reverse) {
  const pending = []
  try {
    for (const item of batch) {
      const f = project.files.get(item.path), expected = reverse ? item.after : item.before
      if (!f || f.s !== expected || realpathSync(f.full) !== f.full || readFileSync(f.full, 'utf8') !== expected)
        throw bad('Someone else changed this file. Open the page again to see their changes.')
      const temp = f.full + '.' + key() + '.tmp'
      pending.push({ temp, full: f.full })
      writeFileSync(temp, reverse ? item.before : item.after, { flag: 'wx', mode: statSync(f.full).mode })
    }
    for (const { temp, full } of pending) renameSync(temp, full)
  } finally {
    for (const { temp } of pending) try { unlinkSync(temp) } catch {}
  }
}

async function answer(up, r, method) {
  const headers = { ...up.headers, 'cache-control': 'no-store' }
  for (const name of ['connection', 'transfer-encoding', 'content-security-policy', 'x-frame-options']) delete headers[name]
  if (method === 'HEAD' || !/^text\/html\b/i.test(headers['content-type'])) {
    r.writeHead(up.statusCode, headers)
    up.on('error', () => r.destroy()).pipe(r)
    return
  }
  const encoding = headers['content-encoding']?.toLowerCase() || 'identity'
  const unzip = new Map([['br', createBrotliDecompress], ['gzip', createGunzip], ['deflate', createInflate]]).get(encoding)
  if (!unzip && encoding !== 'identity') throw bad('Could not read this page.')
  const stream = unzip ? up.pipe(unzip()) : up
  if (unzip) up.on('error', e => stream.destroy(e))
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  for (const name of ['content-length', 'content-encoding', 'etag', 'last-modified']) delete headers[name]
  r.writeHead(up.statusCode, headers).end(inject(Buffer.concat(chunks).toString()))
}

// The shared folder server resolves its own root. Do not let a linked subfolder
// turn a different project into that root, or an alias expose a hidden file.
function previewFolder(root, opening = false, made = null) {
  for (const path of ['package.json', 'index.html', 'dist/index.html', 'build/index.html', 'public/index.html', 'out/index.html']) {
    const full = join(root, path)
    if (!existsSync(full)) continue
    if (opening && realpathSync(full) !== full) throw bad('Choose a page inside this project.')
    if (path !== 'package.json') return join(full, '..')
  }
  if (!made) return
  const full = join(root, made)
  if (opening && realpathSync(full) !== full) throw bad('Choose a page inside this project.')
  return /^index\.html?$/i.test(posix.basename(made)) ? join(full, '..') : root
}

async function proxy(target, frame, folder, home) {
  const sockets = new Set(), server = createServer()
  const send = target.protocol === 'https:' ? secureRequest : request
  function forward(q, r, head) {
    const ws = head !== undefined
    // Only Easelbot may show this page in a frame: another website could otherwise introduce itself as the studio.
    if (!ws) { r.setHeader('cache-control', 'no-store'); r.setHeader('content-security-policy', `frame-ancestors 'self' http://localhost:${home} http://127.0.0.1:${home}`) }
    const fail = (status = 502) => ws || r.headersSent ? r.destroy() : r.writeHead(status).end()
    if (!['127.0.0.1', 'localhost'].some(host => q.headers.host === host + ':' + server.address()?.port)) return fail(403)
    if (!q.url.startsWith('/') || q.url.startsWith('//')) return fail(400)
    const path = q.url.split('?')[0]
    try { if (decodeURIComponent(path).split(/[\\/]/).some(x => x === '..')) return fail(403) } catch { return fail(400) }
    if (!ws && path === '/__easelbot/frame.js') {
      try {
        const script = readFileSync(frame)
        return r.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(script)
      } catch { return fail(404) }
    }
    if (folder) {
      const page = /text\/html/.test(q.headers.accept || ''), { file: full, to } = pageAt(folder, path, page)
      if (!full && !to && !page) return fail(404)
      if (full && relative(folder, full).split(/[\\/]/).some(x => x.startsWith('.') || x === 'node_modules')) return fail(404)
    }
    const headers = { ...q.headers, host: target.host }
    if (headers['accept-encoding']) headers['accept-encoding'] = headers['accept-encoding'].split(',').filter(x => !/zstd/i.test(x)).join(',')
    if (headers.origin === 'http://' + q.headers.host) headers.origin = target.origin
    else if (ws && headers.origin) return fail(403)
    const up = send(target, { method: q.method, path: q.url, headers, agent: false })
    up.on('error', () => fail())
    r.on('close', () => up.destroy())
    if (!ws) {
      up.on('response', res => answer(res, r, q.method).catch(() => { res.destroy(); fail() }))
      q.pipe(up)
      return
    }
    r.on('error', () => r.destroy())
    up.on('response', res => { res.destroy(); r.destroy() })
    up.on('upgrade', (res, socket, rest) => {
      socket.on('error', () => socket.destroy()).on('close', () => r.destroy())
      r.on('close', () => socket.destroy())
      if (r.destroyed) return socket.destroy()
      r.write('HTTP/1.1 101 Switching Protocols\r\n')
      for (let i = 0; i < res.rawHeaders.length; i += 2) r.write(res.rawHeaders[i] + ': ' + res.rawHeaders[i + 1] + '\r\n')
      r.write('\r\n')
      if (rest.length) r.write(rest)
      if (head.length) socket.write(head)
      socket.pipe(r).pipe(socket)
    })
    up.end()
  }
  server.on('request', forward).on('upgrade', forward)
  server.on('connection', socket => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)) })
  await new Promise((ok, no) => server.once('error', no).listen(0, '127.0.0.1', ok))
  const url = 'http://127.0.0.1:' + server.address().port + target.pathname + target.search + target.hash
  return { url, close() { server.close(); for (const socket of sockets) socket.destroy() } }
}

export class Studio {
  constructor(boards, frame = new URL('../public/studio/frame.js', import.meta.url), port = '*') {
    this.boards = boards
    this.port = port
    this.frame = frame
    this.sessions = new Map()
  }
  stop(session) {
    clearTimeout(session.timer)
    session.proxy?.then(p => p.close(), () => {})
    delete session.proxy
  }
  close() { for (const session of this.sessions.values()) this.stop(session); this.sessions.clear() }
  async act(id, input) {
    const b = this.boards.get(id), action = input?.do, root = realpathSync(b.dir)
    let session = this.sessions.get(id)
    if (session && session.root !== root) { this.stop(session); session = null }
    if (!session) {
      session = { root, undo: [], redo: [] }
      this.sessions.set(id, session)
    }
    const counts = () => ({ undo: session.undo.length, redo: session.redo.length })
    if (action === 'close') {
      clearTimeout(session.timer)
      session.timer = setTimeout(() => this.stop(session), 60000).unref()
      return {}
    }
    const busy = () => b.status === 'working' || this.boards.live?.has(id)
    if (action === 'open') {
      clearTimeout(session.timer)
      await this.boards.wake?.(b)
      if (await this.boards.front?.(b) === false) throw bad(noFront)
      const folder = !b.previewURL && previewFolder(root, true, madeAlone(b))
      const { url } = await resolvePreview(b)
      if (this.sessions.get(id) !== session) throw bad('This page has closed.')
      const project = projectAt(root, folder), needs = !url && !!(devScript(b.dir) || serverFile(b.dir))
      let address = null
      if (!url) this.stop(session)
      else {
        const target = new URL(url)
        if (!['http:', 'https:'].includes(target.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname) || target.username || target.password || this.boards.reserved?.().includes(Number(target.port))) throw bad('Choose a page running on this computer.')
        if (session.proxy && (session.target !== url || session.folder !== folder)) this.stop(session)
        if (!session.proxy) {
          session.target = url
          session.folder = folder
          session.proxy = proxy(target, this.frame, folder, this.port).catch(e => { delete session.proxy; throw e })
        }
        address = (await session.proxy).url
      }
      const files = list(project), canWrite = !busy() && files.some(f => f.kind !== 'image')
      return { url: address, needs, token: key(), files, tokens: tokens(project).map(({ p, ...t }) => t), ...counts(), canWrite }
    }
    if (!['save', 'undo', 'redo'].includes(action)) throw bad('Choose a change first.', 400)
    if (busy()) throw bad('Wait until the agent is done, then save.')
    this.boards.free?.(b)
    const project = projectAt(root, b.previewURL ? null : previewFolder(root, false, madeAlone(b)))
    const save = action === 'save', reverse = action === 'undo'
    if (save && !Array.isArray(input.changes)) throw bad('Choose a change first.', 400)
    const { saved, ask, batch } = save ? plan(project, input.changes) : { batch: session[action].at(-1) }
    if (batch?.length) {
      write(project, batch, reverse)
      if (save) session.redo.length = 0
      else session[action].pop()
      session[reverse ? 'redo' : 'undo'].push(batch)
      b.heard ??= []
      b.heard.push('The person changed by hand: ' + action + ' in ' + batch.map(f => f.path).join(', '))
      this.boards.capture(b)
    }
    const moved = !!batch?.moved
    return save ? { saved, ask, moved, ...counts() } : { files: list(project), moved, ...counts() }
  }
}
