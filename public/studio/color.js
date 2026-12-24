import { el, icon } from '../kit.js'

const clamp = v => Math.min(1, Math.max(0, v))
export function hsv([r, g, b, a = 255]) {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b)
  const hue = !d ? 0 : max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d
  return [(hue + 6) % 6 * 60, max ? d / max : 0, max / 255, a / 255]
}
export function rgba([h, s, v, a = 1]) {
  const channel = n => Math.round(255 * v * (1 - s * clamp(Math.min((n + h / 60) % 6, 4 - (n + h / 60) % 6))))
  return [channel(5), channel(3), channel(1), Math.round(255 * a)]
}
export const hex = bytes => '#' + bytes.slice(0, bytes[3] === 255 ? 3 : 4).map(x => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase()
export function bytes(value) {
  const ctx = el('canvas', { width: 1, height: 1 }).getContext('2d')
  ctx.fillStyle = value
  ctx.fillRect(0, 0, 1, 1)
  return [...ctx.getImageData(0, 0, 1, 1).data]
}
const mix = (a, b) => a.slice(0, 3).map((x, i) => b[i] + (x - b[i]) * (a[3] / 255))
const light = c => c.reduce((v, x, i) => v + [.2126, .7152, .0722][i] * (x <= 10 ? x / 3294.6 : ((x / 255 + .055) / 1.055) ** 2.4), .05)
export function ratio(text, bg) {
  const a = light(mix(text, bg)), b = light(bg)
  return Math.max(a, b) / Math.min(a, b)
}
export const chip = (value, title, onclick) => el('button', { class: 'st-chip', type: 'button', title, 'aria-label': title, onclick }, el('span', { style: { backgroundColor: value } }))

export function picker({ value, colours, set, selected, property, background }) {
  const base = background && selected?.behind ? mix(bytes(background), selected.behind) : selected?.background
  const foreground = selected && bytes(selected.styles.color)
  let state = hsv(bytes(value)), lastHue, lastColour, drag
  const field = el('canvas', { width: 256, height: 164, tabIndex: 0, role: 'slider', 'aria-label': 'Saturation and brightness', 'aria-description': 'Left and right change saturation. Up and down change brightness.' })
  const point = el('span'), pad = el('div', { class: 'st-pad' }, field, point)
  const swatches = colours.map(t => chip(t.value, t.label, () => choose(t.value)))
  const preview = el('span', { class: 'st-sample' })
  const input = el('input', { 'aria-label': 'Hex colour', spellcheck: false, maxlength: 9, oninput() {
    const v = input.value.replace(/^#/, '')
    if (/^(?:[\da-f]{6}|[\da-f]{8})$/i.test(v)) choose('#' + v, true)
  }, onchange() {
    const v = input.value.replace(/^#/, '')
    if (/^[\da-f]{3,4}$/i.test(v)) choose('#' + v)
    input.value = hex(rgba(state))
  } })
  const meter = el('div', { class: 'st-meter', role: 'status' })
  const drop = window.EyeDropper && el('button', { title: 'Pick from the screen', 'aria-label': 'Pick from the screen', async onclick() {
    try { const { sRGBHex } = await new EyeDropper().open(); if (input.isConnected) choose(sRGBHex) } catch {}
  } }, icon('pencil'))
  function slider(label, i, max) {
    const canvas = el('canvas', { width: 240, height: 12 })
    const control = el('input', { type: 'range', min: 0, max, 'aria-label': label, oninput() {
      state[i] = +control.value / (i === 3 ? 100 : 1)
      paint(true, control)
    } })
    return { control, canvas, row: el('div', { class: 'st-slider' }, canvas, control) }
  }
  const hue = slider('Hue', 0, 360), alpha = slider('Opacity', 3, 100)
  function choose(value, typing) { state = hsv(bytes(value)); paint(true, typing && input) }
  function paint(commit, group) {
    const [h, s, v, a] = state, color = rgba(state), value = hex(color), solid = hex(color.slice(0, 3))
    if (lastHue !== h) {
      const ctx = field.getContext('2d'), x = ctx.createLinearGradient(0, 0, 256, 0), y = ctx.createLinearGradient(0, 0, 0, 164)
      x.addColorStop(0, 'white')
      x.addColorStop(1, hex(rgba([h, 1, 1])))
      y.addColorStop(0, 'transparent')
      y.addColorStop(1, 'black')
      for (const fill of [x, y]) { ctx.fillStyle = fill; ctx.fillRect(0, 0, 256, 164) }
      lastHue = h
    }
    if (lastColour !== solid) {
      const ctx = alpha.canvas.getContext('2d'), fill = ctx.createLinearGradient(0, 0, 240, 0)
      fill.addColorStop(0, solid + '00')
      fill.addColorStop(1, solid)
      ctx.clearRect(0, 0, 240, 12)
      ctx.fillStyle = fill
      ctx.fillRect(0, 0, 240, 12)
      lastColour = solid
    }
    point.style.left = s * 100 + '%'
    point.style.top = (1 - v) * 100 + '%'
    field.setAttribute('aria-valuenow', Math.round(s * 100))
    field.setAttribute('aria-valuetext', Math.round(s * 100) + '% saturation, ' + Math.round(v * 100) + '% brightness')
    hue.control.value = h
    alpha.control.value = a * 100
    if (group !== input) input.value = value
    preview.style.backgroundColor = value
    if (selected && property !== 'border-color') {
      const bg = property === 'background-color' ? selected.behind && mix(color, selected.behind) : base
      const fg = property === 'background-color' ? foreground : color
      const large = parseFloat(selected.styles['font-size']) >= (+selected.styles['font-weight'] >= 700 ? 18.66 : 24)
      const score = bg && ratio(fg, bg)
      meter.replaceChildren(!score ? 'Could not tell over the picture' : score >= (large ? 3 : 4.5) ? 'Easy to read' : 'Hard to read', score && el('span', {}, score.toFixed(2) + ' to 1'))
    }
    if (commit) set(value, group || drag)
  }
  function move(e) {
    if (!drag) return
    const r = drag.rect
    state[1] = clamp((e.clientX - r.left) / r.width)
    state[2] = clamp(1 - (e.clientY - r.top) / r.height)
    paint(true)
  }
  field.onpointerdown = e => { drag = { rect: field.getBoundingClientRect() }; field.setPointerCapture(e.pointerId); move(e) }
  field.onpointermove = move
  field.onlostpointercapture = () => { drag = null }
  field.onkeydown = e => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    const i = /Up|Down/.test(e.key) ? 2 : 1
    state[i] = clamp(state[i] + (/Up|Right/.test(e.key) ? 1 : -1) * (e.shiftKey ? .1 : .01))
    paint(true, field)
  }
  const ctx = hue.canvas.getContext('2d')
  for (let i = 0; i < 240; i++) { ctx.fillStyle = hex(rgba([i * 1.5, 1, 1])); ctx.fillRect(i, 0, 1, 12) }
  paint()
  return el('div', { class: 'st-colour' }, swatches.length > 0 && el('div', { class: 'st-palette' }, swatches), pad,
    hue.row, alpha.row, el('div', { class: 'st-hex' }, preview, input, drop), meter)
}
