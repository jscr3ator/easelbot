#!/usr/bin/env node
// Gathers the files of the website into relay/cloudflare/site, ready to be put online.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { files, pageOf, plain } from '../relay/page.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const origin = 'https://easelbot.com'
const groups = {
  Easelbot: { why: 'Why a canvas?', 'use-cases': 'What to make', compare: 'Compare' },
  'Watch it work': { 'live-tool-calls': 'Live tool calls', mcp: 'MCP connections' },
  'AI programs': { 'claude-code': 'Claude Code', codex: 'Codex', opencode: 'OpenCode' }
}
const labels = Object.assign({}, ...Object.values(groups))
const links = names => names.map(n => `<a href="/${n}">${labels[n]}</a>`).join('\n')
const nav = `<nav class="directory" aria-label="Explore">${Object.entries(groups).map(([group, items]) =>
  `<div><b>${group}</b>${links(Object.keys(items))}</div>`).join('\n')}</nav>`
const escape = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function render(home, name, fragment) {
  const [, block, body] = fragment.match(/^<!--([\s\S]*?)-->\s*([\s\S]*)$/)
  const meta = JSON.parse(block), title = escape(meta.title), description = escape(meta.description), url = origin + '/' + name
  const graph = [{ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Easelbot', item: origin + '/' },
    { '@type': 'ListItem', position: 2, name: labels[name], item: url }
  ] }]
  const content = body.replace(/<!-- video ([a-z0-9-]+) -->/g, (_, id) => {
    const { caption, description, duration } = meta.videos[id]
    const launch = id === 'launch'
    const poster = launch ? '/home/film.webp' : `/home/v/${id}.webp`
    const src = launch ? '/film/720.mp4' : `/film/${id}.mp4`
    graph.push({ '@type': 'VideoObject', name: caption, description, thumbnailUrl: origin + poster,
      contentUrl: origin + src, uploadDate: '2026-12-24T12:00:00Z', duration })
    return `<figure>
<video ${launch ? '' : 'muted loop '}playsinline preload="none" controls poster="${poster}" src="${src}${launch ? '?2' : ''}" width="${launch ? 1160 : 1280}" height="${launch ? 653 : 720}" aria-label="${escape(caption)}"></video>
<figcaption><button class="pill" type="button" hidden>Play</button><span>${escape(caption)}<small>${launch ? 'With music.' : 'Real run. Waiting time sped up.'}</small></span></figcaption>
</figure>`
  })
  const data = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c')
  // Keep the front page's theme, fonts, floating pills and footer in one place.
  const common = home.slice(home.indexOf('<meta name="theme-color"'), home.indexOf('<script type="module"'))
  const header = home.slice(home.indexOf('<a class="skip"'), home.indexOf('</header>') + 9)
    .replace('href="#main" aria-label="Easelbot, to the top"', 'href="/" aria-label="Easelbot home"')
  return `${home.slice(0, home.indexOf('<title>'))}<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image">
${Object.entries({ title, description, image: origin + '/home/card.png' }).map(([k, v]) =>
    `<meta property="og:${k}" content="${v}">\n<meta name="twitter:${k}" content="${v}">`).join('\n')}
${common}<script type="application/ld+json">${data}</script>
<script type="module" src="/home/pages.js?2"></script>
</head>
<body class="article">
${header}
<main id="main">
${content}
<section class="finish">
<div><h2>Get Easelbot</h2><p>Free and open source for Windows, Mac and Linux. You’ll need Git and an AI program.</p>
<div class="go"><a class="btn main" href="/#get">Download Easelbot</a><a class="btn" href="https://github.com/jscr3ator/easelbot">GitHub</a></div></div>
<nav aria-label="Related pages">${links(meta.related)}</nav>
</section>
</main>
${home.slice(home.indexOf('<footer')).replace(' It asks GitHub how many stars there are.', '')}`
}

function landing(front, to) {
  cpSync(join(front, 'home'), join(to, 'home'), { recursive: true })
  for (const file of ['android.json', 'robots.txt']) cpSync(join(front, file), join(to, file))
  const home = readFileSync(join(front, 'home.html'), 'utf8').replace('<!-- directory -->', nav)
  writeFileSync(join(to, 'home.html'), home)
  mkdirSync(join(to, 'pages'), { recursive: true })
  const names = Object.keys(labels)
  for (const name of names) {
    const fragment = readFileSync(join(front, 'pages', name + '.html'), 'utf8')
    writeFileSync(join(to, 'pages', name + '.html'), render(home, name, fragment))
  }
  writeFileSync(join(to, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...names].map(n => `<url><loc>${origin}/${n}</loc><lastmod>2026-12-24</lastmod></url>`).join('\n')}
</urlset>
`)
  const film = join(front, 'film')
  if (existsSync(film)) {
    cpSync(film, join(to, 'film'), { recursive: true })
    writeFileSync(join(to, 'film/sizes.json'), JSON.stringify(Object.fromEntries(readdirSync(film).map(f => [f, statSync(join(film, f)).size]))))
  }
}
export function gather(to) {
  mkdirSync(to, { recursive: true }); for (const [at, from] of Object.entries(files)) { mkdirSync(dirname(join(to, at)), { recursive: true }); cpSync(join(root, from), join(to, at)) }
  // The front page of easelbot.com. A copy without it shows the sign-in page there.
  const front = join(root, 'landing'); if (existsSync(front)) landing(front, to)
  // These files go out without starting the program, so their rules are written down here.
  writeFileSync(join(to, '_headers'), `/*\n${Object.entries(plain).map(([k, v]) => `  ${k}: ${v}\n`).join('')}/font.woff2\n  cache-control: max-age=604800\n`)
  writeFileSync(join(to, 'page.html'), pageOf(readFileSync(join(root, 'public/index.html'), 'utf8'))); return to
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) { const to = join(root, 'relay/cloudflare/site'); rmSync(to, { recursive: true, force: true }); gather(to); console.log(`${Object.keys(files).length + 1} files ready`) }
