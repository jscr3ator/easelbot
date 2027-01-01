#!/usr/bin/env node
// Gathers the files of the website into relay/cloudflare/site, ready to be put online.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { files, pageOf, plain } from '../relay/page.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const origin = 'https://easelbot.com'
const groups = {
  Easelbot: { why: 'Why a canvas?', 'use-cases': 'What to make', compare: 'Compare', updates: 'Updates' },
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
    const { caption, description, duration, date = '2026-12-24T12:00:00Z', size: [w, h] = [1280, 720], note = 'Real run. Waiting time sped up.', sound } = meta.videos[id]
    const poster = `/home/v/${id}.webp`, src = `/film/${id}.mp4`
    graph.push({ '@type': 'VideoObject', name: caption, description, thumbnailUrl: origin + poster,
      contentUrl: origin + src, uploadDate: date, duration })
    return `<figure>
<video muted loop playsinline preload="none" controls poster="${poster}" src="${src}" width="${w}" height="${h}" aria-label="${escape(caption)}"></video>
<figcaption><button class="pill" type="button" hidden>Play</button><span>${escape(caption)}<small>${escape(note)}</small></span>${sound ? '<button class="pill sound" type="button" hidden>Watch with sound</button>' : ''}</figcaption>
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
${Object.entries({ title, description, image: origin + '/home/share.jpg' }).map(([k, v]) =>
    `<meta property="og:${k}" content="${v}">\n<meta name="twitter:${k}" content="${v}">`).join('\n')}
${common}<script type="application/ld+json">${data}</script>
<script type="module" src="/home/pages.js?3"></script>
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

/** The few marks a change log needs: points, bold, slanted, code and links. */
function marked(text) {
  const inline = s => escape(s).replaceAll('&quot;', '"').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>')
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s"]+|\/[^)\s"]*)\)/g, '<a href="$2">$1</a>')
  return text.trim().split(/\n\n+/).map(part => part.startsWith('- ')
    ? `<ul>\n${part.split(/\n(?=- )/).map(l => `<li>${inline(l.slice(2))}</li>`).join('\n')}\n</ul>` : `<p>${inline(part)}</p>`).join('\n')
}
/** Every version, the newest first: one file each in landing/updates. The first lines say when it came out, what it is about and which video belongs to it. */
export function versions(front) {
  const dir = join(front, 'updates')
  return readdirSync(dir).filter(f => f.endsWith('.md')).map(f => {
    const [, top, text] = readFileSync(join(dir, f), 'utf8').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/), phone = f.startsWith('android-'), number = f.slice(phone ? 8 : 0, -3)
    return { ...Object.fromEntries(top.split('\n').map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()])), id: f.slice(0, -3), phone, number, name: (phone ? 'Android ' : '') + number, text }
  }).sort((a, b) => b.date.localeCompare(a.date))
}
function updates(front) {
  const all = versions(front), now = all.find(v => !v.phone), day = v => `<time datetime="${v.date.slice(0, 10)}">${new Date(v.date).toLocaleDateString('en-US', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })}</time>`
  const videos = Object.fromEntries(all.filter(v => v.video).map(v => [v.video, { caption: `What’s new in Easelbot ${v.name}`, description: v.about, duration: `PT${v.seconds}S`, date: v.date.replace(/Z$/, ':00Z'), ...(v.note && { note: v.note }), ...(v.sound && { sound: true }) }]))
  const link = v => `https://github.com/jscr3ator/easelbot/releases/tag/${v.phone ? 'android-' : ''}v${v.number}`
  return `<!--${JSON.stringify({ title: `What’s new in Easelbot ${now.number}: updates`, description: `${now.about} Read what changed in every version of Easelbot.`, related: ['why', 'use-cases', 'live-tool-calls'], videos })}-->
<section class="intro wide" id="${now.id}">
<h1>New in <em>${now.number}</em></h1>
<p class="lead">${escape(now.about)}</p>
${now.video ? `<!-- video ${now.video} -->` : ''}
</section>
<section class="row changes"><div><h2>What changed</h2><p class="when">${day(now)}</p></div><div>
${marked(now.text)}
<p>Easelbot 0.2.0 and newer updates by itself. <a href="${link(now)}">Downloads for ${now.number}</a></p>
</div></section>
<section class="row changes"><div><h2>Earlier versions</h2></div><div class="older">
${all.filter(v => v !== now).map(v => `<details id="${v.id}"><summary><b>${v.name}</b><span>${escape(v.about)}</span>${day(v)}</summary>
${v.video ? `<!-- video ${v.video} -->\n` : ''}${marked(v.text)}
<p><a href="${link(v)}">Downloads for ${v.name}</a></p></details>`).join('\n')}
</div></section>
`
}

function landing(front, to) {
  cpSync(join(front, 'home'), join(to, 'home'), { recursive: true })
  for (const file of ['android.json', 'robots.txt']) cpSync(join(front, file), join(to, file))
  const home = readFileSync(join(front, 'home.html'), 'utf8').replace('<!-- directory -->', nav)
  writeFileSync(join(to, 'home.html'), home)
  mkdirSync(join(to, 'pages'), { recursive: true })
  const names = Object.keys(labels)
  for (const name of names) {
    const fragment = name === 'updates' ? updates(front) : readFileSync(join(front, 'pages', name + '.html'), 'utf8')
    writeFileSync(join(to, 'pages', name + '.html'), render(home, name, fragment))
  }
  writeFileSync(join(to, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...names].map(n => `<url><loc>${origin}/${n}</loc><lastmod>${n === 'updates' ? versions(front)[0].date.slice(0, 10) : '2026-12-24'}</lastmod></url>`).join('\n')}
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
