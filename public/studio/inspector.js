import { el, icon } from '../kit.js'
import { bytes, chip, hex, picker } from './color.js'
import { variable, field } from './changes.js'

export const button = (title, glyph, onclick, text = '') => el('button', { type: 'button', title, 'aria-label': title, onclick }, glyph && icon(glyph), text && el('span', {}, text))
const group = (title, ...kids) => el('section', {}, el('h3', {}, title), kids)
const human = s => s.replace(/^--/, '').replaceAll('-', ' ').replace(/^./, x => x.toUpperCase())
const fonts = ['Arial', 'Georgia', 'Verdana', 'Trebuchet MS', 'Times New Roman', 'Courier New', 'system-ui', 'serif', 'sans-serif', 'monospace']
export function step(value, delta, property) {
  const match = value.match(/^(-?(?:\d*\.)?\d+)([a-z%]*)$/i)
  const unit = match?.[2] ?? (property === 'opacity' ? '' : 'px')
  const scale = /^(rem|em|vh|vw)$/.test(unit) || !unit && ['line-height', 'opacity'].includes(property) ? .01 : property === 'font-weight' ? 100 : 1
  let num = Number(match?.[1] || 0) + delta * scale
  if (!/margin|letter-spacing|^--/.test(property)) num = Math.max(0, num)
  if (property === 'opacity') num = Math.min(unit ? 100 : 1, num)
  if (property === 'font-weight') num = Math.min(1000, Math.max(1, num))
  return +num.toFixed(4) + unit
}

/** What a person reads: 110.72px, not 110.7184px. The exact value stays underneath. */
const short = v => String(v).replace(/^-?\d*\.\d{3,}/, n => String(+Number(n).toFixed(Math.abs(n) < 1 ? 3 : 1)))

function number(label, property, value, set, compact) {
  let drag, group
  const input = el('input', { value: short(value), title: value, 'aria-label': label, spellcheck: false, onfocus() { group = {} },
    oninput() {
      const v = input.value.trim()
      if (v && (property.startsWith('--') || CSS.supports(property, v))) change(v, group)
    },
    onchange() {
      const v = input.value.trim()
      if (/^-?[\d.]+$/.test(v) && !CSS.supports(property, v)) change(v + (value.match(/[a-z%]+$/i)?.[0] || 'px'), group)
      input.value = short(value)
    },
    onkeydown(e) {
      if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return
      e.preventDefault()
      change(step(value, (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1), property))
      input.value = short(value)
    } })
  const handle = compact ? input : el('span', { title: label + '. Drag sideways to change.' }, label)
  function change(v, group) {
    if (v === value) return
    value = v; input.title = v
    if (document.activeElement !== input) input.value = short(v)
    set(v, group)
  }
  handle.onpointerdown = e => {
    if (e.button) return
    drag = { x: e.clientX, value }
    handle.setPointerCapture(e.pointerId)
  }
  handle.onpointermove = e => {
    if (!drag) return
    const distance = Math.round(e.clientX - drag.x)
    if (Math.abs(distance) > 1 || drag.moved) {
      drag.moved = true
      change(step(drag.value, distance * (e.shiftKey ? 10 : 1), property), drag)
    }
  }
  handle.onlostpointercapture = () => { drag = null }
  return el('div', { class: 'st-number' }, !compact && handle, input)
}

export function inspector(panel, ui) {
  const { n, tokens, files, history, close, select, path, redraw } = ui
  const scroller = el('div', { class: 'st-scroll' }), rows = new Map()
  const title = el('h2', { title: n?.name || 'Style' }, n?.name || 'Style')
  const exit = button(n ? 'Close selection' : 'Hide style', 'x', close)
  const bin = n && n.key !== 'body' && button('Delete this (Delete key)', 'trash', ui.remove, 'Delete')
  if (bin) bin.className = 'st-bin'
  const heading = el('div', { class: 'st-head' }, title, bin, exit)
  const value = spec => history.get(spec)?.change.after ?? spec.base
  const colours = () => tokens.filter(t => t.kind === 'color').map(t => ({ ...t, label: human(t.name), value: value(variable(t)) }))
  const spec = p => typeof p === 'object' ? variable(p) : field(n, p, ui.all, path)
  panel.replaceChildren(heading, scroller)
  const mark = (s, label, wrap) => {
    const dot = button('Reset ' + label, null, () => {
      const item = history.get(s)
      if (n && item) {
        if (item.change.kind === 'text') n.text = item.base
        else if (item.change.kind === 'image') n.src = item.base
        else n.styles[item.change.property] = item.base
      }
      history.edit(s, null)
      redraw(label)
    })
    dot.className = 'st-dot'
    dot.hidden = !history.get(s)
    rows.set(s.id, dot)
    wrap.append(dot)
    return wrap
  }
  function bind(p) {
    const s = spec(p)
    return { s, current: value(s), set(v, group) {
      history.edit(s, v, group)
      const dot = rows.get(s.id)
      if (dot && dot.hidden === !!history.get(s)) dot.hidden = !dot.hidden
    } }
  }
  function num(label, p, compact) {
    const { s, current, set } = bind(p)
    return mark(s, label, number(label, s.change.property || p.name, current, set, compact))
  }
  function choice(label, p, list, font = false) {
    const { s, current, set } = bind(p)
    const options = [...new Set([current, ...list])]
    const caption = v => {
      if (font) return v.split(',')[0].replace(/["']/g, '')
      if (p === 'box-shadow') return ['None', 'Light', 'Medium', 'Strong'][list.indexOf(v)] || 'Custom'
      if (p === 'image') return (v || '').split('/').at(-1)
      return human(v)
    }
    const input = el('select', { 'aria-label': label, title: current, onchange() { set(input.value); input.title = input.value } },
      options.map(v => el('option', { value: v }, caption(v))))
    return mark(s, label, el('div', { class: 'st-choice' }, el('span', { title: label }, label), input))
  }
  function colour(label, p, small) {
    const { s, current, set } = bind(p), v = hex(bytes(current))
    const control = chip(v, label, () => {
      const top = scroller.scrollTop
      const back = () => redraw(label, top)
      panel.classList.add('st-picking')
      const content = picker({ value: v, colours: colours(), set, property: p,
        selected: n && { ...n, styles: { ...n.styles, color: value(spec('color')) } },
        background: n && history.get(spec('background-color'))?.change.after })
      const prev = button('Back', 'left', back)
      ui.back(back)
      const done = button('Done', null, back, 'Done')
      panel.replaceChildren(el('div', { class: 'st-head' }, prev, el('h2', { title: label }, label), done), el('div', { class: 'st-scroll' }, content))
      ui.handle()
      ui.reveal(content)
      prev.focus()
    })
    if (!small) control.append(el('span', {}, label), el('span', {}, v))
    return mark(s, label, el('div', { class: 'st-paint' }, control))
  }
  const fontList = [...tokens.filter(t => t.kind === 'font').map(t => value(variable(t))), ...fonts]
  if (!n) {
    const colors = tokens.filter(t => t.kind === 'color'), type = tokens.filter(t => t.kind === 'font')
    const sizes = tokens.filter(t => t.kind === 'size'), corners = sizes.filter(t => /round|corner|radius/i.test(t.name)), simple = t => !/^(clamp|calc|min|max)\(/.test(t.value), text = sizes.filter(t => !corners.includes(t) && simple(t) && (t.type || /text|font|title|headline|label|copy|leading/i.test(t.name))), space = sizes.filter(t => simple(t) && !corners.includes(t) && !text.includes(t))
    if (colors.length) scroller.append(group('Colours', el('div', { class: 'st-palette' }, colors.map(t => colour(human(t.name), t, true)))))
    if (type.length) scroller.append(group('Fonts', type.map(t => choice(human(t.name), t, fontList, true))))
    for (const [title, list] of [['Text sizes', text], ['Corners', corners], ['Spacing', space]]) if (list.length) scroller.append(group(title, list.map(t => num(human(t.name), t))))
    if (!scroller.children.length) scroller.append(el('p', {}, 'Pick something on the page to change how it looks.'))
    return
  }
  const trail = el('div', { class: 'st-trail' }, n.path.map((item, i) => [
    i > 0 && icon('right'), button(item.name, null, () => select(item.key), item.name.replace(/^Section: /, ''))]))
  if (n.path.length) { scroller.append(trail); trail.scrollLeft = trail.scrollWidth }
  if (n.siblings) {
    const toggle = el('div', { class: 'st-switch' }, ['Only this one', 'All like this'].map((text, i) => el('button', {
      'aria-pressed': String(ui.all === !!i), onclick: () => ui.scope(!!i, text), 'aria-label': text }, text)))
    scroller.append(toggle)
  }
  if (n.own.textNode) {
    const { s, current, set } = bind('text')
    let groupId
    const input = el('textarea', { 'aria-label': 'Text', value: current, rows: current.length > 32 ? 3 : 2, onfocus() { groupId = {} }, oninput() { set(input.value, groupId) } })
    scroller.append(mark(s, 'Text', group('Text', input)))
  }
  if (n.tag === 'img') {
    const list = files.filter(f => f.kind === 'image' || /\.(png|svg|webp|jpe?g|avif|gif)$/i.test(f.path))
    scroller.append(group('Picture', choice('File', 'image', list.map(f => '/' + f.path))))
  }
  const pair = (...kids) => el('div', { class: 'st-pair' }, kids)
  scroller.append(group('Type', choice('Font', 'font-family', fontList, true),
    pair(num('Size', 'font-size'), num('Weight', 'font-weight')), pair(num('Line', 'line-height'), num('Letters', 'letter-spacing')),
    choice('Alignment', 'text-align', ['left', 'center', 'right', 'justify'])),
  group('Colour', colour('Text colour', 'color'), colour('Background', 'background-color')))
  const sides = (p, label) => ['top', 'right', 'bottom', 'left'].map(side => num(label + ' ' + side, p + '-' + side, true))
  scroller.append(group('Space', el('div', { class: 'st-space' }, el('span', {}, 'Margin'), sides('margin', 'Margin'),
    el('div', { class: 'st-inside' }, sides('padding', 'Padding'), el('span', {}, 'Padding')))))
  if (n.own.container || !n.own.textNode && n.tag !== 'img' || /flex|grid/.test(n.styles.display)) scroller.append(group('Layout',
    choice('Display', 'display', ['block', 'flex', 'grid', 'inline-block']), choice('Direction', 'flex-direction', ['row', 'column', 'row-reverse', 'column-reverse']),
    num('Gap', 'gap'), choice('Align', 'align-items', ['start', 'center', 'end', 'stretch']), choice('Arrange', 'justify-content', ['start', 'center', 'end', 'space-between'])))
  scroller.append(group('Corners', num('Radius', 'border-radius')),
    group('Border', num('Width', 'border-width'), choice('Style', 'border-style', ['none', 'solid', 'dashed', 'dotted']), colour('Border colour', 'border-color')),
    group('Shadow', choice('Shadow', 'box-shadow', ['none', '0 2px 6px #0002', '0 8px 24px #0003', '0 16px 48px #0004'])),
    group('Opacity', num('Opacity', 'opacity')))
}
