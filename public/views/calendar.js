import { momentsOf } from '../now.js'
import { el, icon } from '../kit.js'

const key = d => [d.getFullYear(), d.getMonth(), d.getDate()].join('/')
const date = (month, day = 1, offset = 0) => new Date(month.getFullYear(), month.getMonth() + offset, day)
const label = d => d.toLocaleDateString(undefined, { dateStyle: 'long' })

export function weekStart(language) {
  try {
    const locale = new Intl.Locale(language)
    return (locale.getWeekInfo?.() ?? locale.weekInfo).firstDay % 7
  } catch { return 1 }
}

export function monthDays(month, first) {
  const start = (date(month).getDay() - first + 7) % 7
  return Array.from({ length: date(month, 0, 1).getDate() }, (_, i) => ({
    day: date(month, i + 1), column: (i + start) % 7 + 1
  }))
}

export function openingDay({ list, boards }, now = new Date()) {
  let newest = 0
  for (const b of list) {
    const last = momentsOf(b, boards, { helpers: false }).at(-1)
    if (last && last.at > newest) newest = last.at
  }
  return newest && newest < +date(now, now.getDate()) ? new Date(newest) : now
}

export function projectsByDay({ list, boards }, month) {
  const days = new Map(), start = +date(month), end = +date(month, 1, 1)
  for (const b of list) {
    const requests = new Map()
    for (const m of momentsOf(b, boards, { helpers: false })) {
      if (m.at >= end) break
      if (m.kind === 'ask') {
        if (!requests.has(m.turn)) requests.set(m.turn, [])
        requests.get(m.turn).push(m.title)
      }
      if (m.at < start) continue
      const day = key(new Date(m.at))
      if (!days.has(day)) days.set(day, new Map())
      const projects = days.get(day)
      if (!projects.has(b.id)) projects.set(b.id, { id: b.id, title: b.title, asks: [], shots: [] })
      const p = projects.get(b.id)
      for (const ask of requests.get(m.turn) || []) if (!p.asks.includes(ask)) p.asks.push(ask)
      if (m.shot && !p.shots.includes(m.shot)) {
        if (m.kind === 'result') p.shots.unshift(m.shot)
        else p.shots.push(m.shot)
      }
    }
  }
  return days
}

const picture = shot => el('img', { src: '/shots/' + encodeURIComponent(shot) + '.png', alt: '', loading: 'lazy',
  onerror: e => e.target.hidden = true })
const count = n => n === 1 ? '1 project' : n + ' projects'
export default {
  id: 'calendar', name: 'Calendar', scope: 'all', hint: 'What was made on which day', icon: 'days',
  open(root, x) {
    let month = date(new Date()), selected, days, today
    const first = weekStart(navigator.language)
    const heading = el('strong'), cells = el('div', { class: 'dates' }), grid = new Map()
    const nav = (name, direction) => el('button', { title: name, 'aria-label': name, onclick: () => change(date(month, 1, direction)) }, icon(direction < 0 ? 'left' : 'right'))
    const next = nav('Next month', 1)
    const weekdays = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(2023, 0, 1 + first + i)
      return el('span', { title: d.toLocaleDateString(undefined, { weekday: 'long' }) }, d.toLocaleDateString(undefined, { weekday: 'short' }))
    })
    const title = el('strong'), rows = el('div'), detail = el('section', { hidden: true },
      el('div', { class: 'day-head' }, title, el('button', { 'aria-label': 'Close day', onclick: closeDay }, icon('x'))), rows)
    const empty = el('p', {}, 'No projects this month')
    const scroll = el('div', { class: 'months' }, el('div', { class: 'week' }, weekdays), cells)
    root.append(el('header', {}, heading, el('button', { onclick: () => change(new Date(), true) }, 'Today'), nav('Previous month', -1), next),
      el('div', { class: 'spread' }, scroll, detail), empty)
    function closeDay() {
      const origin = grid.get(key(selected)).button
      select(null)
      origin.focus()
    }
    root.onkeydown = e => {
      if (e.key === 'Escape' && selected) { e.stopPropagation(); closeDay() }
    }
    function select(d, focus = false) {
      if (selected) grid.get(key(selected)).button.setAttribute('aria-pressed', 'false')
      selected = d
      detail.hidden = !d
      if (!d) return
      grid.get(key(d)).button.setAttribute('aria-pressed', 'true')
      rows.replaceChildren()
      detail.scrollTop = 0
      showDay()
      grid.get(key(d)).button.scrollIntoView({ block: 'nearest' })
      if (focus) detail.querySelector('button').focus({preventScroll:true})
    }
    function showDay() {
      const projects = days.get(key(selected)) || new Map()
      const caption = label(selected) + (projects.size ? ' · ' + count(projects.size) : '')
      if (title.textContent !== caption) title.textContent = caption
      for (const row of [...rows.children]) if (!projects.has(row.dataset.id)) row.remove()
      if (!projects.size) { rows.textContent = 'No projects this day'; return }
      if (!rows.children.length) rows.textContent = ''
      const existing = new Map([...rows.children].map(row => [row.dataset.id, row]))
      for (const p of projects.values()) {
        let row = existing.get(p.id)
        if (!row) {
          row = el('button', { onclick: () => x.go(p.id) })
          row.dataset.id = p.id
          rows.append(row)
        }
        const signature = JSON.stringify(p)
        if (row.signature === signature) continue
        row.signature = signature
        row.replaceChildren(el('b', {title:p.title}, p.title), el('div', { class: 'photos' }, p.shots.slice(0, 2).map(picture)),
          ...p.asks.map(a => el('span', {title:a}, '“' + a + '”')))
      }
    }
    function change(d, choose = false) {
      select(null)
      month = date(d)
      heading.textContent = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      grid.clear()
      cells.replaceChildren(...monthDays(month, first).map(({ day, column }) => {
        const photos = el('span', { class: 'photos' }), total = el('span', { class: 'total' })
        const button = el('button', { style: { gridColumn: column }, 'aria-pressed': 'false', onclick: () => select(day,true), onkeydown: e => {
          const delta = {ArrowRight:1,ArrowLeft:-1,ArrowUp:-7,ArrowDown:7}[e.key]
          if (!delta) return
          e.preventDefault()
          grid.get(key(date(month,day.getDate()+delta)))?.button.focus()
        } },
          el('b', {}, day.getDate()), photos, total)
        grid.set(key(day), { button, photos, total, day })
        return button
      }))
      scroll.scrollTop = 0
      update(x)
      if (choose && days.size) select(d)
    }
    function update(value) {
      x = value
      const now = new Date()
      today = key(now)
      next.disabled = month >= date(now)
      days = projectsByDay(x, month)
      empty.hidden = !!days.size
      for (const [id, cell] of grid) {
        const items = [...(days.get(id)?.values() || [])]
        const shots = items.map(p => p.shots[0]).filter(Boolean)
        const preview = shots.slice(0, 1)
        const signature = JSON.stringify([id === today, items.length, preview])
        if (cell.signature === signature) continue
        cell.signature = signature
        const { button, day, total, photos } = cell
        button.setAttribute('aria-current', id === today ? 'date' : 'false')
        button.classList.toggle('worked', !!items.length)
        button.title = label(day) + ', ' + count(items.length)
        button.setAttribute('aria-label', button.title)
        total.replaceChildren(...(items.length ? [String(items.length), el('span', {}, items.length === 1 ? ' project' : ' projects')] : []))
        photos.replaceChildren(...preview.map(picture))
      }
      if (selected) showDay()
    }
    change(openingDay(x), true)
    return { update, close() { root.onkeydown = null } }
  }
}
