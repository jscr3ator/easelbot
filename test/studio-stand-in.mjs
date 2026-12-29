import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { getBrowser, closeBrowser } from '../server/shots.mjs'
import { files } from '../public/views/all.js'

const read = (path, encoding) => readFileSync(new URL(path, import.meta.url), encoding)
const site = ['index.html', 'style.css', 'ridge.svg', 'coast.svg', 'forest.svg']
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2' }

function listen(t, handle) {
  return new Promise(resolve => {
    const server = createServer((req, res) => {
      if (req.headers.host !== '127.0.0.1:' + server.address().port) return res.writeHead(403).end()
      res.setHeader('cache-control', 'no-store')
      res.setHeader('content-type', types[req.url.split('.').at(-1)] || 'text/html')
      handle(req.url.slice(1), req, res)
    })
    server.listen(0, '127.0.0.1', () => {
      t.after(() => { server.closeAllConnections(); server.close() })
      resolve('http://127.0.0.1:' + server.address().port)
    })
  })
}

export async function studio(t, { frame = false, size = [1440, 900], dark = false, extra = '' } = {}) {
  const browser = await getBrowser()
  t.after(closeBrowser)
  const token = randomUUID(), access = randomUUID(), calls = [], errors = [], undo = [], redo = []
  let docs = Object.fromEntries(site.map(path => [path, read('site-studio/' + path, 'utf8')]))
  const state = { calls, errors, token, docs: () => docs }
  const url = await listen(t, (path, req, res) => {
    if (path === '__easelbot/frame.js') return res.end(read('../public/studio/frame.js'))
    if (!path || path === 'index.html') return res.end(docs['index.html'].replace('</head>', '<script src="/__easelbot/frame.js"></script></head>').replace('</body>', extra + '</body>'))
    if (site.includes(path)) return res.end(docs[path])
    res.writeHead(404).end()
  })
  const filesList = site.map(path => ({ path, kind: path.endsWith('.svg') ? 'image' : path.split('.').at(-1) }))
  const counts = () => ({ undo: undo.length, redo: redo.length })
  const tokens = () => [...docs['style.css'].matchAll(/(--[\w-]+): (.+);/g)].map(([, name, value]) =>
    ({ name, value, file: 'style.css', uses: docs['style.css'].split('var(' + name).length - 1, kind: value.startsWith('#') ? 'color' : /^\d/.test(value) ? 'size' : 'font' }))
  function save(changes) {
    const saved = [], ask = [], next = { ...docs }
    for (const c of changes) {
      const file = c.sheet || c.path || 'style.css'
      const before = c.kind === 'rule' ? c.property + ': ' + c.before : c.before
      const after = c.kind === 'rule' ? c.property + ': ' + c.after : c.after
      if (state.ask || !site.includes(file) || !c.before || !next[file].includes(before) || c.kind === 'rule' && !next[file].includes(c.selector + ' {')) ask.push({ id: c.id, why: 'The agent can help with this.' })
      else { next[file] = next[file].replace(before, () => after); saved.push(c.id) }
    }
    if (saved.length) { undo.push(docs); redo.length = 0; docs = next }
    return { saved, ask, ...counts() }
  }
  const app = await listen(t, (path, req, res) => {
    if (path === 'api/boards/one/studio') {
      if (req.method !== 'POST' || req.headers.origin !== app || req.headers.authorization !== 'Bearer ' + access) return res.writeHead(403).end()
      let raw = ''
      req.on('data', c => { raw += c }).on('end', () => {
        const body = JSON.parse(raw)
        calls.push(body)
        if (state.error && body.do !== 'close') return res.writeHead(409).end(JSON.stringify({ error: state.error }))
        const done = obj => res.end(JSON.stringify(obj))
        if (body.do === 'open') return done({ url, token, tokens: tokens(), files: filesList, canWrite: true, ...counts() })
        if (body.do === 'save') return done(save(body.changes))
        if (body.do === 'undo' && undo.length) { redo.push(docs); docs = undo.pop() }
        if (body.do === 'redo' && redo.length) { undo.push(docs); docs = redo.pop() }
        done({ ...counts(), files: filesList })
      })
      return
    }
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-src " + url + "; object-src 'none'; base-uri 'none'")
    if (!path) return res.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/style.css"><main><button hidden id="look-one"></button><button hidden id="look-all"></button><div id="pop" hidden></div><div id="dock"></div></main><script type="module" src="/start.js"></script>')
    if (path === 'start.js') return res.end(frame ? `
      window.messages = []
      window.addEventListener('message', e => messages.push(e.data))
      const child = document.createElement('iframe')
      child.src = '${url}'
      child.style.border = 'none'
      child.width = 1280
      child.height = 800
      document.body.append(child)
      window.post = m => child.contentWindow.postMessage({easelbot:'${token}', ...m}, '${url}')
    ` : `
      import { makeViews } from '/views.js'
      const b = {id:'one'}
      async function api(method, path, data) {
        const r = await fetch('/api'+path, {method, headers:{authorization:'Bearer ${access}','content-type':'application/json'}, body:JSON.stringify(data)})
        const j = await r.json()
        if (!r.ok) throw Error(j.error)
        return j
      }
      window.views = makeViews({$:s=>document.querySelector(s),api,cur:()=>b,boards:new Map([['one', b]]), store:{viewOne:'studio'},
        tell:t=>window.told=t,aim:(l,w)=>window.about=w,ways:()=>({chatting:()=>false}),closePop(){},draw:()=>views.sync(),toast:t=>console.error(t)})
      views.sync()
    `)
    if (path === 'font.woff2') return res.end(read('../node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2'))
    if ([...files, 'style.css', 'kit.js', 'motion.js', 'views.js', 'views/all.js'].includes(path)) return res.end(read('../public/' + path))
    res.writeHead(404).end()
  })
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, colorScheme: dark ? 'dark' : 'light' })
  page.setDefaultTimeout(4000)
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(app)
  const preview = page.frameLocator(frame ? 'iframe' : 'iframe[title="Page preview"]')
  await preview.locator('h1').first().waitFor({ timeout: 20000 })
  if (!frame) await preview.locator('easelbot-outline').waitFor({ state: 'attached' })
  return Object.assign(state, { page, preview, app, url })
}
