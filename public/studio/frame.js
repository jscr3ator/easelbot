// Runs before the project's scripts. Only the embedding window can start a session.
;(() => {
  if (parent === window) return
  let origin, token, sheet, host, picked, over, editor, mode = 'pick', frame, observer
  const edits = new Map(), boxes = [], problems = new Set(), given = new WeakMap()
  // Scripts often add a class or an id later. The file only knows the first one.
  const remember = list => {
    for (const { target, attributeName: a, oldValue } of list) {
      if (!given.has(target)) given.set(target, {})
      if (!(a in given.get(target))) given.get(target)[a] = oldValue
    }
  }
  const names = new MutationObserver(remember)
  names.observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'id'] })
  const wrong = message => {
    message = String(message).slice(0, 200)
    if (problems.has(message) || problems.size > 30) return
    problems.add(message)
    if (sheet) send('problem', { message })
  }
  addEventListener('error', e => wrong(e.message))
  addEventListener('unhandledrejection', e => wrong(e.reason?.message || e.reason))
  const send = (type, fields) => parent.postMessage({ easelbot: token, type, ...fields }, origin)
  const path = url => {
    const u = new URL(url, location.href)
    if (u.origin !== location.origin) return ''
    try { return decodeURIComponent(u.pathname.slice(1)) + (u.pathname.endsWith('/') ? 'index.html' : '') } catch { return '' }
  }
  const rect = n => n.getBoundingClientRect().toJSON()
  const key = n => {
    const parts = []
    while (n && n !== document.body) {
      let i = 1
      for (let p = n.previousElementSibling; p; p = p.previousElementSibling) if (p.localName === n.localName) i++
      parts.unshift(CSS.escape(n.localName) + ':nth-of-type(' + i + ')')
      n = n.parentElement
    }
    return ['body', ...parts].join(' > ')
  }
  const find = k => {
    try { const n = k && document.querySelector(k); return n && document.body.contains(n) && n !== host ? n : null } catch { return null }
  }
  const words = n => (n?.innerText || n?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80)
  const name = n => {
    if (n.matches('section,article,header,footer,nav')) {
      const label = n.getAttribute('aria-label') || words(n.querySelector('h1,h2,h3'))
      const title = ({ header: 'Top', footer: 'Bottom', nav: 'Menu' })[n.localName] || 'Section'
      return label ? title + ': ' + label : title
    }
    if (n.matches('h1,h2,h3,h4,h5,h6')) return 'Heading'
    if (n.matches('button,[role=button]')) return 'Button'
    return ({ a: 'Link', img: 'Picture', svg: 'Drawing', p: 'Paragraph', body: 'Page', main: 'Main', ul: 'List', li: 'List item', input: 'Field', video: 'Video' })[n.localName] || (n.children.length ? 'Group' : 'Text')
  }
  const part = n => ({ key: key(n), name: name(n) })
  function tree() {
    let list = [...document.querySelectorAll('section,main > article,[role=region]')]
    if (!list.length) list = [...(document.querySelector('main') || document.body).children]
    return list.filter(n => n !== host && n.getClientRects().length).map(n => ({ ...part(n), rect: rect(n) }))
  }

  // Use the browser's cascade, including layers, selector lists and !important.
  // Temporary markers are removed before returning to page code.
  const properties = ('font-family font-size font-weight line-height letter-spacing text-align color background-color display flex-direction gap align-items justify-content border-radius border-width border-style border-color box-shadow opacity width height min-width min-height outline').split(' ')
  for (const side of ['top', 'right', 'bottom', 'left']) properties.push('margin-' + side, 'padding-' + side)
  function declarations(n) {
    const prefix = '--easelbot-' + Math.random().toString(36).slice(2) + '-', list = [], remove = []
    const mark = (style, rule) => {
      const id = String(list.push(rule) - 1)
      for (const p of [...properties, 'target']) {
        const value = style.getPropertyValue(p)
        if (!value && p !== 'target') continue
        style.setProperty(prefix + p, id, style.getPropertyPriority(p))
        remove.push([style, prefix + p])
      }
    }
    function visit(rules, file, media = '') {
      let index = 0
      for (const r of rules) {
        if (r instanceof CSSImportRule) { if (r.styleSheet) read(r.styleSheet); continue }
        if (r instanceof CSSStyleRule) {
          const rule = { sheet: file, selector: r.selectorText, media, index: index++, style: r.style }
          try { if (n.matches(rule.selector)) mark(r.style, rule) } catch {}
        }
        if (r.cssRules?.length) visit(r.cssRules, file, r.media?.mediaText || media)
      }
    }
    function read(s) {
      try {
        const file = s.href ? path(s.href) : path(location.href) + '#style' + [...document.querySelectorAll('style')].indexOf(s.ownerNode)
        if (!s.disabled && file) visit(s.cssRules, file)
      } catch {} // Third party sheets are opaque.
    }
    const matches = new Map(), rules = [], tokens = {}
    const describe = ({ style, ...rule }, property) => {
      if (!matches.has(rule.selector)) matches.set(rule.selector, document.querySelectorAll(rule.selector).length)
      return { ...rule, property, value: style.getPropertyValue(property), count: matches.get(rule.selector) }
    }
    try {
      for (const s of document.styleSheets) read(s)
      const css = getComputedStyle(n), winner = p => list[css.getPropertyValue(prefix + p).trim()]
      for (const property of properties) {
        const rule = winner(property)
        if (!rule || n.style?.getPropertyValue(property)) continue
        const info = describe(rule, property), variable = info.value.match(/var\(\s*(--[\w-]+)/)
        rules.push(info)
        if (variable) tokens[property] = variable[1]
      }
      const target = winner('target')
      return { rules, tokens, target: target && describe(target, ''), siblings: Math.max(0, ...rules.map(r => r.count - 1), (target ? matches.get(target.selector) : 1) - 1) }
    } finally { for (const [style, p] of remove) style.removeProperty(p) }
  }
  const ownText = n => {
    if (n.matches('script,style,textarea,noscript,template')) return null
    const nodes = [...n.childNodes].filter(c => c.nodeType === 3 && (!n.children.length || c.data.trim()))
    return nodes.length === 1 ? nodes[0] : null
  }
  /** Which of the same words on the page this is, counted by what they were before any change. */
  function order(n) {
    const node = ownText(n) || editor?.node, first = new Map()
    for (const e of edits.values()) if (e.node) first.set(e.node, e.before)
    const said = t => (first.get(t) ?? t.data).trim().replace(/\s+/g, ' ')
    if (!node) return {}
    const all = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) if (!walk.currentNode.parentElement?.closest('script,style,textarea,noscript,template') && said(walk.currentNode) === said(node)) all.push(walk.currentNode)
    return { count: all.length, nth: all.indexOf(node), holder: n.localName }
  }
  /** What the file needs to find this very element: its first names, and which of the same ones it is. */
  function identity(n) {
    remember(names.takeRecords())
    const first = (n, a) => ((given.has(n) && a in given.get(n) ? given.get(n)[a] : n.getAttribute(a)) || '').trim().replace(/\s+/g, ' ')
    const mark = first(n, 'id'), cls = first(n, 'class'), tag = n.localName, was = new Map()
    const same = [...document.getElementsByTagName(tag)].filter(x => x.localName === tag && first(x, 'id') === mark && first(x, 'class') === cls)
    for (const e of edits.values()) if (e.node) was.set(e.node, e.before)
    let said = ''
    const walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT)
    while (said.length < 2000 && walk.nextNode()) if (!walk.currentNode.parentElement.closest('script,style,textarea,title,xmp,iframe,noscript')) said += (was.get(walk.currentNode) ?? walk.currentNode.data).replace(/\s+/g, '')
    return { tag, mark, cls, nth: same.indexOf(n), count: same.length, said: said.slice(0, 2000) }
  }
  function describe(n) {
    const css = getComputedStyle(n), trail = [], text = ownText(n)
    for (let p = n.parentElement; p && p !== document.documentElement; p = p.parentElement) trail.unshift(part(p))
    return { ...part(n), tag: n.localName, text: text?.data ?? words(n), rect: rect(n), path: trail, ...declarations(n),
      styles: Object.fromEntries(properties.map(p => [p, css.getPropertyValue(p)])), own: { textNode: !!text, container: !!n.children.length }, ...(text && order(n)),
      background: backdrop(n), behind: backdrop(n.parentElement), alt: n.getAttribute('alt'), src: n.getAttribute('src'), identity: identity(n) }
  }

  const track = () => { if (!frame) frame = requestAnimationFrame(draw) }
  function draw() {
    frame = 0
    const nodes = [picked, over !== picked && over], bounds = nodes.map(n => mode === 'pick' && n?.isConnected && rect(n))
    boxes.forEach((b, i) => {
      const r = bounds[i]
      b.hidden = !r
      if (r) Object.assign(b.style, { transform: 'translate(' + r.x + 'px,' + r.y + 'px)', width: r.width + 'px', height: r.height + 'px' })
    })
    if (mode === 'pick' && nodes.some(n => n && n.getAnimations().some(a => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity))) track()
  }
  function watch() {
    observer.disconnect()
    for (const n of [picked, over, document.body]) if (n) observer.observe(n)
    track()
  }
  function select(n) {
    picked = n
    over = null
    watch()
    send('picked', { el: n && describe(n) })
  }
  function start() {
    sheet = new CSSStyleSheet()
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
    sheet.insertRule('[data-easelbot-removed]:not(#easelbot-preview#easelbot-preview){display:none!important}')
    host = document.createElement('easelbot-outline')
    host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;pointer-events:none!important;z-index:2147483647!important'
    const shadow = host.attachShadow({ mode: 'closed' })
    for (const width of [2, 1]) {
      const box = document.createElement('div')
      box.hidden = true
      box.style.cssText = 'position:absolute;top:0;left:0;outline:' + width + 'px solid #ff4b33;outline-offset:4px;pointer-events:none'
      boxes.push(box)
      shadow.append(box)
    }
    document.documentElement.append(host)
    observer = new ResizeObserver(track)
    addEventListener('scroll', track, true)
    addEventListener('resize', track)
    document.fonts.ready.then(track)
  }

  // One CSS rule per pending value. Scrubbing updates only its declaration.
  function reset(id) {
    const edit = edits.get(id)
    if (!edit) return
    if (edit.rule) sheet.deleteRule([...sheet.cssRules].indexOf(edit.rule))
    else edit.restore()
    edits.delete(id)
    track()
  }
  function preview(m) {
    const global = m.type === 'token', property = global ? m.name : m.property
    const id = m.id ?? [m.type, m.key, property].join('/')
    let edit = edits.get(id)
    if (m.type === 'style' || global) {
      if (/[{};<>]|url\s*\(|expression/i.test(m.value)) return
      if (!edit) {
        const n = find(m.key)
        if (global ? !/^--[\w-]+$/.test(property) : !n || !properties.includes(property)) return
        const shared = m.all && (m.selector || declarations(n).rules.find(r => r.property === property)?.selector)
        const selector = global ? ':root' : shared || key(n)
        if (/[{}]/.test(selector) || /[{}]/.test(m.media)) return
        try {
          const rule = ':is(' + selector + '):not(#easelbot-preview#easelbot-preview){}'
          const i = sheet.insertRule(m.media ? '@media ' + m.media + '{' + rule + '}' : rule, sheet.cssRules.length)
          const outer = sheet.cssRules[i]
          edits.set(id, edit = { rule: outer, style: (m.media ? outer.cssRules[0] : outer).style })
        } catch { return }
      }
      edit.style.setProperty(property, m.value, 'important')
      track()
      return
    }
    const n = find(m.key)
    if (m.type === 'remove') {
      // Hidden, not taken out: its neighbours keep their places until it is saved.
      const now = n && identity(n)
      if (!now || ['tag', 'mark', 'cls'].some(k => now[k] !== m[k]) || now.count < m.count) return send('gone', { id })
      if (!edit) edits.set(id, { restore: () => n.removeAttribute('data-easelbot-removed') })
      n.setAttribute('data-easelbot-removed', '')
    }
    if (!n) return
    if (m.type === 'text') {
      const node = edit?.node || ownText(n)
      if (!node) return
      const before = node.data
      if (!edit) edits.set(id, { node, before, restore: () => { node.data = before } })
      node.data = m.value
    } else if (m.type === 'image') {
      const before = n.getAttribute('src')
      if (!n.matches('img') || !path(m.value)) return
      if (!edit) edits.set(id, { restore: () => n.setAttribute('src', before) })
      n.setAttribute('src', m.value)
    }
    track()
  }
  /** What was typed, not how the page shows it: innerText would give capitals when the style makes them. */
  const plain = field => { const c = field.cloneNode(true); for (const br of c.querySelectorAll('br')) br.replaceWith('\n'); return c.textContent.replace(/\n$/, '') }
  function finish(cancel) {
    if (!editor) return
    const { n, before, attr, field, node } = editor, value = plain(field)
    editor = null
    if (field !== n) field.replaceWith(node)
    else {
      if (attr === null) n.removeAttribute('contenteditable')
      else n.setAttribute('contenteditable', attr)
      node.data = before
      n.replaceChildren(node)
    }
    if (!cancel && value !== before) {
      const keyName = key(n), id = path(location.href) + ':text:' + keyName
      preview({ type: 'text', key: keyName, value, id })
      send('edited', { key: keyName, before, value, id, name: name(n), ...order(n) })
    }
    select(n)
  }
  function begin(n) {
    const node = ownText(n)
    if (!node || !n.isConnected) return
    const field = n.children.length ? document.createElement('span') : n
    if (field !== n) { field.textContent = node.data; node.replaceWith(field) }
    editor = { n, field, node, before: node.data, attr: n.getAttribute('contenteditable') }
    field.contentEditable = 'plaintext-only'
    field.focus()
    getSelection().selectAllChildren(field)
  }
  const stopping = e => { e.preventDefault(); e.stopImmediatePropagation() }
  const target = e => e.target.ownerSVGElement || (e.target === document.documentElement ? document.body : e.target)
  addEventListener('pointermove', e => {
    if (!sheet || mode !== 'pick' || editor || over === target(e)) return
    over = target(e)
    watch()
  }, true)
  addEventListener('pointerout', e => { if (over && !e.relatedTarget) { over = null; watch() } }, true)
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'auxclick', 'dblclick', 'submit', 'dragstart']) addEventListener(type, e => {
    if (!sheet || mode !== 'pick' || editor?.field.contains(e.target)) return
    const n = target(e)
    if (editor) finish(false)
    if (type.startsWith('pointer')) e.stopImmediatePropagation()
    else stopping(e)
    if (type === 'click') { window.focus(); select(n) } // so that keys, such as Delete, mean this
    if (type === 'dblclick') begin(n)
  }, true)
  addEventListener('blur', e => { if (editor?.field === e.target) finish(false) }, true)
  addEventListener('keydown', e => {
    if (!sheet || mode !== 'pick' || e.isComposing) return
    if (editor) {
      if (['Escape', 'Enter'].includes(e.key)) { stopping(e); finish(e.key === 'Escape') }
      else e.stopImmediatePropagation()
    } else if (e.key === 'Escape') { stopping(e); send('escape') }
    else if (['Delete', 'Backspace'].includes(e.key) && picked) { stopping(e); if (!e.repeat) send('delete') }
    else if ((e.ctrlKey || e.metaKey) && ['z', 's'].includes(e.key.toLowerCase())) { stopping(e); send('shortcut', { key: e.key.toLowerCase(), shift: e.shiftKey }) }
    else if (['Enter', ' '].includes(e.key) && e.target !== document.body) { stopping(e); select(target(e)) }
    else if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
      stopping(e)
      const list = [...document.body.querySelectorAll('*')].filter(n => !n.ownerSVGElement && n.getClientRects().length)
      const i = list.indexOf(picked)
      const n = list[i + (e.key === 'ArrowDown' ? 1 : -1)] || list[0]
      if (n) { n.scrollIntoView({ block: 'nearest' }); select(n) }
    }
  }, true)

  const colours = new Map()
  function rgb(value) {
    if (!colours.has(value)) {
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.fillStyle = value
      ctx.fillRect(0, 0, 1, 1)
      colours.set(value, [...ctx.getImageData(0, 0, 1, 1).data])
    }
    return colours.get(value)
  }
  const blend = (a, b) => a.slice(0, 3).map((v, i) => b[i] + (v - b[i]) * ((a[3] ?? 255) / 255))
  function backdrop(n) {
    const layers = []
    for (; n; n = n.parentElement) {
      const s = getComputedStyle(n)
      if (s.backgroundImage !== 'none') return null
      const c = rgb(s.backgroundColor)
      layers.push(c)
      if (c[3] === 255) break
    }
    return layers.reduceRight((base, c) => blend(c, base), [255, 255, 255])
  }
  const light = c => c.reduce((v, x, i) => v + [.2126, .7152, .0722][i] * (x <= 10 ? x / 3294.6 : ((x / 255 + .055) / 1.055) ** 2.4), .05)
  const contrast = (a, b) => Math.max(light(a), light(b)) / Math.min(light(a), light(b))
  function cutOff(n, bounds) {
    for (let p = n; p && p !== document.body; p = p.parentElement) {
      const css = getComputedStyle(p)
      const x = /hidden|clip/.test(css.overflowX), y = /hidden|clip/.test(css.overflowY)
      if (!x && !y) continue
      const box = rect(p)
      if (x && (bounds.left < box.left - 2 || bounds.right > box.right + 2) ||
          y && (bounds.top < box.top - 2 || bounds.bottom > box.bottom + 2)) return true
    }
    return false
  }
  function check(phone) {
    const issues = [], fonts = new Set(), sizes = new Map(), lines = []
    const add = (n, message, severity = 'Review', property, value) => issues.push({ ...part(n), detail: n !== body && (n.alt || words(n)), message, severity, fix: property && { property, value } })
    const body = document.body, narrow = innerWidth === 390
    if (narrow && document.documentElement.scrollWidth > 391)
      add([...body.querySelectorAll('*')].find(n => rect(n).right > 391) || body, 'The page scrolls sideways on a phone.', 'Important')
    if (!phone) {
      if (!document.title.trim()) add(body, 'The page needs a title.')
      if (!document.querySelector('meta[name="description" i]')?.content.trim()) add(body, 'Add a short page description.')
    }
    let level = 0, main = false
    const focus = [], active = document.activeElement
    for (const n of body.querySelectorAll('*')) {
      if (n.ownerSVGElement || !n.getClientRects().length || !n.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      const s = getComputedStyle(n), r = rect(n)
      if (n.matches('a[href],button,input,select,textarea,[role=button],[tabindex]') && n.tabIndex >= 0 && !n.disabled) {
        const small = r.width < 40 || r.height < 40
        if (narrow && small) add(n, 'This is small to tap on a phone.', 'Review', r.height < 40 ? 'min-height' : 'min-width', '40px')
        if (!phone) focus.push(n)
      }
      if (phone) continue
      if (n.matches('img,video,button,input,select,textarea,canvas') && cutOff(n.parentElement, r)) add(n, 'Part of this is cut off.', 'Important')
      if (n.matches('img')) {
        if (!n.hasAttribute('alt')) add(n, 'This picture has no description.')
        if (n.complete && !n.naturalWidth) add(n, 'This picture did not load.', 'Important')
      }
      if (n.matches('a') && !(words(n) || n.getAttribute('aria-label') || n.querySelector('img[alt]:not([alt=""])'))) add(n, 'This link is empty.', 'Important')
      if (n.matches('h1,h2,h3,h4,h5,h6')) {
        const next = +n.localName[1]
        if (next === 1 && main) add(n, 'There is more than one main heading.')
        if (next > level + 1) add(n, 'This heading skips a level.')
        main ||= next === 1
        level = next
      }
      const image = s.backgroundImage
      if (image.includes('gradient')) {
        const hues = [...image.matchAll(/rgb[a]?\((\d+), (\d+), (\d+)/g)].map(([, r, g, b]) => +b > +g && +b >= +r ? (+r - g) / (+b - g) : -1)
        if (s.backgroundClip === 'text' || hues.some(h => h > .22) && hues.some(h => h >= 0 && h <= .22) || /purple|violet/i.test(image) && /blue/i.test(image))
          add(n, 'This colour blend looks machine-made.')
      }
      const nodes = [...n.childNodes].filter(c => c.nodeType === 3 && c.data.trim())
      if (!nodes.length) continue
      if (nodes.some(c => /lorem ipsum|your text here/i.test(c.data))) add(n, 'This looks like sample text.')
      const section = n.closest('section,article,header,footer,main') || body
      fonts.add(s.fontFamily.split(',')[0])
      if (!sizes.has(section)) sizes.set(section, new Set())
      sizes.get(section).add(s.fontSize)
      const size = parseFloat(s.fontSize), bg = backdrop(n)
      if (size < 12) add(n, 'This text is very small.', 'Important', 'font-size', '14px')
      if (!bg) add(n, 'Could not tell how easy this is to read over the picture.')
      else {
        const fg = [...rgb(s.color)]
        fg[3] *= +s.opacity
        if (contrast(blend(fg, bg), bg) < (size >= 24 || size >= 18.66 && +s.fontWeight >= 700 ? 3 : 4.5))
          add(n, 'This text is hard to read.', 'Important', 'color', light(bg) > .229 ? '#000000' : '#ffffff')
      }
      let clipped = false
      for (const node of nodes) {
        const range = document.createRange()
        range.selectNodeContents(node)
        for (const line of range.getClientRects()) {
          if (!line.width || !line.height) continue
          lines.push({ n, line })
          clipped ||= cutOff(n, line)
        }
      }
      if (clipped) add(n, 'Part of this text is cut off.', 'Important')
    }
    if (fonts.size > 3) add(body, 'The page uses more than three fonts.')
    for (const [section, set] of sizes) if (set.size > 6) add(section, 'This section has more than six text sizes.')
    const seen = new Set()
    lines.sort((a, b) => a.line.top - b.line.top)
    lines.forEach(({ n, line: a }, i) => {
      for (let j = i + 1; j < lines.length && lines[j].line.top < a.bottom; j++) {
        const { n: other, line: b } = lines[j]
        if (n !== other && !seen.has(other) && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && a.bottom - b.top > Math.min(a.height, b.height) * .3) {
          seen.add(other)
          add(other, 'Two pieces of text overlap.', 'Important')
        }
      }
    })
    const appearance = n => {
      const s = getComputedStyle(n)
      return [s.border, s.boxShadow, s.color, s.backgroundColor, s.textDecoration].join()
    }
    function hidesFocus(n) {
      function scan(rules) {
        for (const r of rules) {
          if (r.selectorText && /outline(?:-style|-width)?:\s*(none|0)/.test(r.style.cssText) && n.matches(r.selectorText.replaceAll(':focus-visible', ':focus'))) return true
          if (r.cssRules && scan(r.cssRules)) return true
        }
      }
      return n.style.outlineStyle === 'none' || [...document.styleSheets].some(s => { try { return scan(s.cssRules) } catch { return false } })
    }
    for (const n of focus) {
      const before = appearance(n)
      n.focus({ preventScroll: true, focusVisible: true })
      const s = getComputedStyle(n)
      if (!n.matches(':focus-visible') && s.outlineStyle === 'none' && !hidesFocus(n)) continue
      if (document.activeElement === n && s.outlineStyle === 'none' && before === appearance(n)) add(n, 'Keyboard focus is hard to see.', 'Review', 'outline', '2px solid currentColor')
    }
    if (focus.length) {
      if (active === body) document.activeElement.blur()
      else active?.focus({ preventScroll: true })
    }
    return issues
  }

  addEventListener('message', e => {
    const m = e.data
    if (e.source !== parent || !m || !m.easelbot) return
    if (!origin) {
      if (m.type !== 'hello' || e.origin === 'null' || typeof m.easelbot !== 'string') return
      origin = e.origin
      token = m.easelbot
    }
    if (origin !== e.origin || token !== m.easelbot) return
    if (m.type === 'hello') {
      const ready = () => {
        if (!sheet) start()
        send('ready', { url: location.href, title: document.title, size: { width: innerWidth, height: innerHeight }, problems: [...problems] })
      }
      if (document.body) ready()
      else addEventListener('DOMContentLoaded', ready, { once: true })
      return
    }
    if (!sheet) return
    switch (m.type) {
      case 'mode': case 'pick': case 'use':
        mode = (m.mode || m.value || m.type) === 'use' ? 'use' : 'pick'
        finish(false)
        over = null
        watch()
        break
      case 'select': select(find(m.key)); break
      case 'scrollTo': find(m.key)?.scrollIntoView({ block: m.block || 'start', behavior: 'instant' }); break
      case 'tree': send('tree', { sections: tree() }); break
      case 'check': send('checks', { issues: check(m.phone) }); break
      case 'style': case 'token': case 'text': case 'image': case 'remove': preview(m); break
      case 'reset': reset(m.id); break
      case 'resetAll': for (const id of edits.keys()) reset(id); break
    }
  })
})()
