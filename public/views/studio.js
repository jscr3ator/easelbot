import { preview, motion } from '../studio/stage.js'
import { el } from '../kit.js'
import { inspector, button } from '../studio/inspector.js'
import { history, pagePath, field, removal, request } from '../studio/changes.js'

export default {
  id: 'studio', name: 'Design', scope: 'one', icon: 'pencil', hint: 'Change the look by hand, live',
  open(root, x) {
    const id = x.b.id, api = (action, data) => x.api('POST', '/boards/' + encodeURIComponent(id) + '/studio', { do: action, ...data })
    let session, origin, url, page, n, asking, all = false, use = false, gone = false, busy = false, back, checking, probe, timeout, watching = false
    const known = new Set() // what already went wrong on this page before anything was deleted
    const abort = new AbortController(), options = { signal: abort.signal }
    const panel = el('aside', { class: 'st-panel', 'aria-label': 'Inspector' })
    const bar = el('div', { class: 'st-bar', role: 'group', 'aria-label': 'Design tools' })
    const strip = el('div', { class: 'st-strip', role: 'navigation', 'aria-label': 'Page sections' })
    const iframe = (title, onload) => el('iframe', { title, onload, sandbox: 'allow-scripts allow-same-origin allow-forms', referrerPolicy: 'no-referrer' })
    const site = iframe('Page preview', () => send('hello'))
    const screen = preview(root, site, panel, () => {
      if (n && !checking && !use) send('select', { key: n.key })
    })
    const area = el('div', { class: 'st-area' }, bar, screen.stage, strip)
    const note = el('div', { class: 'st-note', role: 'status', hidden: true })
    const status = (text, act) => {
      note.hidden = !text
      note.replaceChildren(text, act || '', button('Dismiss', 'x', () => { note.hidden = true }))
    }
    const drafts = history(id, send, controls, () => status('This tab could not keep a copy. Save before leaving.'))
    const pick = button('Pick', 'pencil', () => mode(false), 'Pick'), run = button('Use', 'hand', () => mode(true), 'Use')
    const undo = button('Undo', 'undo', () => move(false)), redo = button('Redo', 'redo', () => move(true))
    const check = button('Check', 'check', checks, 'Check')
    const style = button('Style', 'gear', () => mode(false), 'Style')
    style.className = 'st-show'
    const save = el('button', { class: 'st-save', onclick: write })
    const tools = (...kids) => el('div', {}, kids)
    bar.append(tools(pick, run), tools(...screen.choices), tools(undo, redo), tools(check, style, save))
    const hide = () => {
      screen.visibility(true)
      controls()
      if (style.offsetWidth) style.focus()
      else pick.focus()
    }
    function post(frame, type, fields) {
      if (!gone && origin) frame?.contentWindow?.postMessage({ easelbot: session.token, type, ...fields }, origin)
    }
    function send(type, fields) { post(site, type, fields) }
    function controls() {
      const count = drafts.pending.size
      undo.disabled = busy || !(drafts.back.length || session?.undo)
      redo.disabled = busy || !(drafts.forward.length || session?.redo)
      save.hidden = !count
      save.disabled = busy
      const label = 'Save ' + count
      if (save.textContent !== label) save.textContent = label
      style.hidden = !panel.hidden
      for (const [b, on] of [[pick, !use], [run, use], [check, !!checking]]) b.setAttribute('aria-pressed', String(on))
    }
    function mode(on) {
      use = on
      send('mode', { mode: on ? 'use' : 'pick' })
      if (on) { back = null; stopCheck(); screen.visibility(true) }
      else if (panel.hidden) display()
      controls()
    }
    function select(key, block = 'center') {
      if (use) mode(false)
      if (key) send('scrollTo', { key, block })
      send('select', { key })
    }
    function remove() {
      if (busy || use || checking || back || !n || n.key === 'body') return
      drafts.edit(removal(n, page), 'Delete')
      if (panel.contains(document.activeElement)) pick.focus()
      select(null)
      send('tree')
    }
    /** Something new went wrong right after a deletion was saved: a script probably needed that part. */
    function problem(message) {
      const fresh = !known.has(message)
      known.add(message)
      if (!fresh || !watching) return
      watching = false
      status('Something on the page needed that part and stopped working.', button('Put it back', null, () => { note.hidden = true; action('undo') }, 'Put it back'))
    }
    function shortcut(key, shift) {
      if (key === 's') write()
      else move(shift)
    }
    function handle() {
      let y
      const grip = button('Collapse inspector', null, () => { stopCheck(); hide() })
      grip.className = 'st-grip'
      grip.onpointerdown = e => { y = e.clientY; grip.setPointerCapture(e.pointerId) }
      grip.onpointerup = e => { if (e.clientY - y > 35) grip.click() }
      panel.prepend(grip)
    }
    function display(focus, top = 0) {
      const entering = panel.hidden || panel.classList.contains('st-style') === !!n
      stopCheck()
      back = asking = null
      panel.classList.remove('st-picking')
      screen.visibility(false)
      panel.classList.toggle('st-style', !n)
      inspector(panel, { n, all, history: drafts, path: page, tokens: session.tokens, files: session.files,
        select, remove, handle, reveal: content => motion(content, { transform: 'translateX(16px)', opacity: 0 }), redraw: (label, scroll) => display(label, scroll ?? panel.querySelector('.st-scroll')?.scrollTop),
        scope(v, label) { all = v; display(label) }, back(fn) { back = fn }, close: escape })
      handle()
      panel.querySelector('.st-scroll').scrollTop = top
      if (focus) [...panel.querySelectorAll('[aria-label]')].find(b => b.getAttribute('aria-label') === focus)?.focus({ preventScroll: true })
      const said = n && (n.own.textNode ? n.text : words(n))
      x.about?.(n ? n.name + (said ? ': ' + said.trim().slice(0, 28) : '') : '', n && 'On ' + page + ', ' + n.name + (said ? ' “' + said.trim().slice(0, 120) + '”' : '') + ', found with ' + n.key)
      if (entering) {
        const offset = n ? 36 : -12
        motion(panel, { transform: root.classList.contains('st-mobile') ? 'translateY(' + offset + 'px)' : 'translateX(' + offset + 'px)', opacity: 0 })
      }
      controls()
    }
    const words = n => String(n.alt || n.text || '').replace(/\s+/g, ' ')
    function escape() {
      if (back) return back()
      if (checking) { display(); check.focus(); return }
      if (n) { select(null); pick.focus() }
      else if (!panel.hidden) hide()
    }
    function stopCheck() {
      clearTimeout(timeout)
      probe?.remove()
      probe = checking = null
    }
    function list(title, items, extra, close) {
      screen.visibility(false)
      panel.classList.remove('st-style', 'st-picking')
      const done = button('Close', 'x', close)
      panel.replaceChildren(el('div', { class: 'st-head' }, el('h2', {}, title), done), el('div', { class: 'st-scroll' }, ...items))
      if (extra) panel.append(extra)
      items.slice(0, 10).forEach((row, i) => motion(row, { transform: 'translateY(5px)', opacity: 0 }, 22 * i))
      handle()
      done.focus()
      controls()
    }
    function checks() {
      if (checking) return escape()
      if (use) mode(false)
      back = null
      checking = { phone: screen.phone() ? [] : null }
      list('Checks', [el('p', {}, 'Checking the page…')], null, escape)
      send('check')
      if (!screen.phone()) {
        probe = iframe('Phone check', () => post(probe, 'hello'))
        probe.className = 'st-probe'
        probe.inert = true
        probe.src = url
        root.append(probe)
      }
      timeout = setTimeout(() => {
        if (!checking) return
        status('Some checks could not finish.')
        checking.phone ||= []
        checking.main ||= []
        results()
      }, 5000)
    }
    function results() {
      if (!checking?.main || !checking.phone) return
      clearTimeout(timeout)
      probe?.remove()
      probe = null
      const issues = [...checking.main, ...checking.phone].sort((a, b) => a.severity.localeCompare(b.severity))
      const rows = issues.map(issue => {
        const jump = () => {
          if (checking.phone.includes(issue)) screen.resize(390)
          select(issue.key)
        }
        const row = el('div', { class: 'st-issue' }, el('button', { onclick: jump }, el('span', { title: issue.detail || issue.name }, issue.severity + ' · ' + (issue.detail || issue.name)), issue.message))
        if (issue.fix) row.append(el('button', { class: 'st-fix', onclick() { checking.fix = issue; jump() } }, 'Fix'))
        return row
      })
      list('Checks · ' + rows.length, rows.length ? rows : [el('p', {}, 'No problems found.')], null, escape)
    }
    function message(e) {
      const m = e.data, phone = probe && e.source === probe.contentWindow
      if (!session || !origin || e.origin !== origin || !m || m.easelbot !== session.token || !phone && e.source !== site.contentWindow) return
      if (phone) {
        if (m.type === 'ready') {
          drafts.replay(page, (type, fields) => post(probe, type, fields))
          post(probe, 'check', { phone: true })
        } else if (m.type === 'checks') { checking.phone = m.issues; results() }
        return
      }
      if (m.type === 'ready') {
        if (!URL.canParse(m.url) || new URL(m.url).origin !== origin) return
        if (page && page !== pagePath(m.url)) n = null
        url = m.url
        page = pagePath(url)
        send('mode', { mode: use ? 'use' : 'pick' })
        drafts.replay(page)
        send('tree')
        for (const text of m.problems || []) problem(text)
        if (watching) setTimeout(() => { watching = false }, 5000)
        if (n && !use && !asking) select(n.key)
      } else if (m.type === 'tree') {
        strip.replaceChildren(...m.sections.map(s => {
          const label = s.name.replace(/^Section: /, '')
          return button(label, null, () => send('scrollTo', { key: s.key }), label)
        }))
      } else if (m.type === 'picked') {
        if (n?.key !== m.el?.key) all = false
        n = m.el
        const issue = checking?.fix
        if (n && issue?.key === n.key) drafts.edit(field(n, issue.fix.property, false, page), issue.fix.value)
        display()
      } else if (m.type === 'edited') {
        drafts.edit(field({ ...m, text: m.before }, 'text', false, page), m.value)
      } else if (m.type === 'checks' && checking) { checking.main = m.issues; results() }
      else if (m.type === 'escape') escape()
      else if (m.type === 'delete') remove()
      else if (m.type === 'shortcut') shortcut(m.key, m.shift)
      else if (m.type === 'problem') problem(m.message)
      else if (m.type === 'gone' && drafts.pending.get(m.id)?.told) drafts.drop(m.id)
    }

    function keyboard(e) {
      if (e.key === 'Escape' && session) { e.stopPropagation(); escape() }
      const key = e.key.toLowerCase(), typing = e.target.matches('input,textarea,select')
      if ((e.ctrlKey || e.metaKey) && (key === 's' || key === 'z' && !e.target.matches('input,textarea'))) {
        e.preventDefault()
        e.stopPropagation()
        shortcut(key, e.shiftKey)
      }
      if (['Delete', 'Backspace'].includes(e.key) && !typing && n) {
        e.preventDefault()
        if (!e.repeat) remove()
      }
    }
    function ask(items) {
      const label = items.length === 1 ? '1 change needs the agent' : items.length + ' changes need the agent'
      const done = () => { display(); save.focus() }
      asking = true
      back = done
      list(label, items.map(t => el('p', {}, t.change.kind === 'remove' ? t.label : t.label + ' · ' + t.change.after)),
        el('button', { class: 'st-action', onclick: () => { for (const t of items) t.told = true; drafts.persist(); display(); x.tell(request(items)) } }, 'Let the agent do them'), done)
    }
    async function action(doWhat, data) {
      busy = true
      panel.inert = site.inert = true
      controls()
      note.hidden = true
      try {
        const result = await api(doWhat, data)
        if (gone) return
        Object.assign(session, { undo: result.undo, redo: result.redo })
        const ids = result.saved || []
        if (doWhat === 'save') ids.push(...drafts.covered().filter(t => ids.includes(t.by)).map(t => t.id))
        const items = (result.ask || []).map(t => drafts.pending.get(t.id)).filter(Boolean)
        if (ids.length || doWhat !== 'save') {
          for (const saved of ids) {
            const c = drafts.pending.get(saved)?.change
            if (c?.kind === 'token') for (const t of session.tokens) if (t.name === c.name) t.value = c.after
          }
          drafts.saved(ids)
          if (doWhat !== 'save') Object.assign(session, await api('open'))
          if (gone) return
          if (result.moved) { n = null; all = false; watching = doWhat !== 'undo' }
          if (!n && !use) display()
          site.src = url
        }
        if (items.length) { stopCheck(); panel.inert = false; ask(items) }
      } catch (e) { if (!gone) status(e.message) }
      finally { busy = panel.inert = site.inert = false; controls() }
    }
    function write() {
      if (busy || !drafts.pending.size) return
      const covered = new Set(drafts.covered().map(t => t.id))
      action('save', { changes: [...drafts.pending.values()].filter(t => !covered.has(t.id)).map(t => t.change) })
    }
    function move(again) {
      if (busy) return
      const step = drafts.move(again)
      if (step) {
        send('tree')
        if (use) return
        if (step.restored) select(step.restored, 'nearest')
        else if (n && drafts.pending.has(page + ':remove:' + n.key)) select(null)
        else if (n) send('select', { key: n.key })
        else display()
      } else if (again ? session.redo : session.undo) action(again ? 'redo' : 'undo')
    }
    function release() { api('close').catch(() => {}) }
    /** The page comes from a program that is not running yet. It only starts when you say so. */
    function start() {
      const go = el('button', { class: 'st-action', async onclick() {
        go.disabled = true
        go.textContent = 'Starting…'
        try {
          await x.api('POST', '/boards/' + encodeURIComponent(id) + '/live', {})
          if (!gone) { root.replaceChildren(); open() }
        } catch (e) { if (!gone) root.replaceChildren(el('div', { class: 'st-empty' }, el('p', {}, e.message), el('button', { class: 'st-action', onclick: () => x.go(id, 'canvas') }, 'Back to canvas'))) }
      } }, 'Start it')
      root.replaceChildren(el('div', { class: 'st-empty' }, el('p', {}, 'This project has to run before you can design it.'), go))
    }
    async function open() {
      root.append(el('p', {}, 'Opening the page…'))
      try {
        session = await api('open')
        if (gone) return release()
        if (!session?.url) { if (session?.needs) return start(); throw Error() }
        const parsed = new URL(session.url)
        if (parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1' || parsed.origin === location.origin || !session.token) throw Error()
        origin = parsed.origin
        url = session.url
        page = pagePath(url)
        root.replaceChildren(area, panel, note)
        root.addEventListener('keydown', keyboard, options)
        window.addEventListener('message', message, options)
        window.addEventListener('pagehide', drafts.persist, options)
        root.addEventListener('pointerup', drafts.persist, options)
        display()
        screen.start()
        site.src = url
      } catch (e) {
        if (!gone) root.replaceChildren(el('div', { class: 'st-empty' }, el('p', {}, e.message || 'There is no page to design yet.'),
          el('button', { class: 'st-action', onclick: () => x.go(id, 'canvas') }, 'Back to canvas')))
      }
    }
    open()
    return {
      update(next) { x = next },
      close() {
        gone = true
        x.about?.('')
        drafts.persist()
        stopCheck()
        abort.abort()
        screen.close()
        if (session) release()
      }
    }
  }
}
