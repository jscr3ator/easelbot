// A finished page as one file: its styles, scripts, pictures and fonts are put inside, so it opens anywhere with a double click.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, sep } from 'node:path'
import { secretFile } from './people.mjs'
const bad = m => Object.assign(new Error(m), { status: 400 }), types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.webm': 'video/webm' }
const away = u => /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(u), online = u => /^(?:https?:)?\/\//i.test(u)

export function single(folder, limit = 4e7) {
  const built = ['dist', 'build', 'out'].map(d => join(folder, d)).find(d => existsSync(join(d, 'index.html'))), needsBuild = d => { try { return /<script[^>]+src=["'][^"']*(?:\/src\/|^src\/|\.(?:tsx?|jsx|vue|svelte)["'])/i.test(readFileSync(join(d, 'index.html'), 'utf8')) } catch { return true } }
  const top = !needsBuild(folder) ? folder : built; if (!top) throw bad(existsSync(join(folder, 'index.html')) ? 'This project has to be built first. Ask for “a finished build”, then try again.' : 'There is no page here to save. Use “Download as ZIP” instead.')
  const root = realpathSync(top), net = new Set(), missing = new Set(), modules = new Map(); let total = 0
  /** The file a page means by an address. Never outside the project, never through a link, never one with keys in it. */
  const find = (u, from) => {
    if (!u || /\$\{|\{\{|<%/.test(u) || away(u)) { if (online(u || '')) net.add(new URL(u, 'https://x').hostname); return null }
    let p; try { p = decodeURIComponent(u.replace(/[?#].*$/s, '')) } catch { return null } if (!p) return null; const f = p.startsWith('/') ? join(root, p) : join(from, p)
    try { const real = realpathSync(f), rel = relative(root, real); if (!rel || rel.startsWith('..' + sep) || rel === '..' || !statSync(real).isFile() || secretFile(rel)) throw 0; return real } catch { missing.add(p); return null }
  }
  const load = f => { const d = readFileSync(f); if ((total += d.length) > limit) throw bad('This page is too big for one file. Use “Download as ZIP” instead.'); return d }
  const data = (f, body = load(f)) => `data:${types[extname(f).toLowerCase()] || 'application/octet-stream'};base64,${Buffer.from(body).toString('base64')}`
  const css = (text, from, seen = []) => text.replace(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?([^;]*);/gi, (all, u, media) => { const f = find(u, from); if (!f || seen.includes(f)) return f ? '' : all; const t = css(load(f).toString('utf8'), dirname(f), [...seen, f]); return media.trim() ? `@media ${media.trim()}{${t}}` : t }).replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (all, q, u) => { const f = find(u.trim(), from); return f ? `url("${data(f)}")` : all })
  // Script files that use each other keep doing so: each gets a name, and a list at the top of the page says where it is.
  const js = (text, from) => text.replace(/(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])([^"'\n]+)\2/g, (all, a, q, u) => { if (!/^(\.{0,2}\/|https?:)/.test(u)) return all; const f = find(u, from); return f ? a + q + module(f) + q : all })
  const module = f => { const name = 'file:///' + relative(root, f).split(sep).join('/').replace(/["'<>\\]/g, '_'); if (!modules.has(name)) { modules.set(name, ''); modules.set(name, data(f, js(load(f).toString('utf8'), dirname(f)))) } return name }
  const attr = (tag, n) => { const m = tag.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')); return m ? m[1] ?? m[2] ?? m[3] : null }, drop = (tag, ...n) => n.reduce((t, x) => t.replace(new RegExp(`\\s${x}(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s>]+))?(?=[\\s/>])`, 'ig'), ''), tag)
  let page = load(join(root, 'index.html')).toString('utf8'), late = ''
  const own = page.match(/<script[^>]*type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/i), asked = page.match(/(?:fetch|XMLHttpRequest|EventSource|WebSocket)\b/)
  page = page.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (all, a, body) => {
    const tag = `<script${a}>`, src = attr(tag, 'src'), type = (attr(tag, 'type') || '').toLowerCase(); if (type === 'importmap') return ''; const f = src === null ? null : find(src, root); if (src !== null && !f) return all
    const from = f ? dirname(f) : root; let code = f ? load(f).toString('utf8') : body; if (type === 'module') code = js(code, from); else if (type && !/javascript|babel|jsx/.test(type)) return f ? `${drop(tag, 'src')}${code.replace(/<\/script/gi, '<\\/script')}</script>` : all
    const waits = f && type !== 'module' && /\sdefer\b/i.test(tag), out = `${drop(tag, 'src', 'integrity', 'crossorigin', ...(f ? ['defer', 'async'] : []))}${code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')}</script>`; if (waits) { late += out; return '' } return out
  }).replace(/<link\b[^>]*>/gi, tag => { const rel = (attr(tag, 'rel') || '').toLowerCase(), href = attr(tag, 'href'); if (/preload|prefetch|manifest/.test(rel) && href && !online(href)) return ''; const f = href && find(href, root); if (!f) return tag; if (/stylesheet/.test(rel)) { const media = attr(tag, 'media'); return `<style${media ? ` media="${media.replace(/"/g, '')}"` : ''}>${css(load(f).toString('utf8'), dirname(f), [f]).replace(/<\/style/gi, '<\\/style')}</style>` } return /icon/.test(rel) ? tag.replace(href, () => data(f)) : tag })
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (all, a, t, z) => a + css(t, root) + z)
    .replace(/<(?:img|source|video|audio|track|input|image|use)\b[^>]*>/gi, tag => { for (const n of ['src', 'poster', 'href', 'xlink:href']) { const u = attr(tag, n), f = u && !u.startsWith('#') && find(u, root); if (f) tag = tag.replace(u, () => data(f)) } const set = attr(tag, 'srcset'); if (set && !set.startsWith('data:')) tag = tag.replace(set, () => set.split(',').map(x => { const [u, ...w] = x.trim().split(/\s+/), f = find(u, root); return [f ? data(f) : u, ...w].join(' ') }).join(', ')); return tag })
  const pages = [...new Set([...page.matchAll(/<a\b[^>]*\shref=["']([^"'#?]+\.html?)["'#?]/gi)].map(m => m[1]).filter(u => !away(u) && !/^\.?\/?index\.html$/.test(u)))]
  if (late) page = /<\/body>/i.test(page) ? page.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => late + '</body>') : page + late
  if (modules.size || own) { let had = {}; try { had = JSON.parse(own[1]) } catch {} for (const u of Object.values(had.imports || {})) find(u, root); const map = `<script type="importmap">${JSON.stringify({ ...had, imports: { ...had.imports, ...Object.fromEntries(modules) } }).replace(/</g, '\\u003c')}</script>`; page = /<head\b[^>]*>/i.test(page) ? page.replace(/<head\b[^>]*>/i, h => h + map) : map + page }
  return { html: page, net: [...net], missing: [...missing], pages, asks: !!asked }
}
