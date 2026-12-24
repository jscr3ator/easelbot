import { el, icon } from '../kit.js'
import { button } from './inspector.js'

const devices = [['Desktop', 'desktop', 1280], ['Tablet', 'panel', 768], ['Phone', 'phone', 390]]
export const motion = (node, from, delay = 0) => node.animate([
  matchMedia('(prefers-reduced-motion:reduce)').matches ? { opacity: 0 } : from,
  { transform: 'none', opacity: 1 }
], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)', delay, fill: 'backwards' })

export function preview(root, site, panel, refresh) {
  let width = root.clientWidth < 680 ? 390 : root.clientWidth < 1100 ? 768 : 1280
  const surface = el('div', { class: 'st-surface' }, site)
  const stage = el('div', { class: 'st-stage' }, surface)
  const widths = devices.map(([name, icon, w]) => button(name + ' · ' + w + ' px', icon, () => resize(w)))
  const narrow = el('select', { 'aria-label': 'Screen size', onchange() {
    if (+narrow.value) resize(+narrow.value)
    else edges[1].focus()
  } },
    ...devices.map(([label, , w]) => el('option', { value: w }, label)), el('option', { value: 0 }, 'Free'))
  const sizes = el('div', { class: 'st-width' }, narrow), edges = []
  const dimension = el('input', { 'aria-label': 'Page width', inputMode: 'numeric', onchange: () => resize(+dimension.value || width),
    onkeydown(e) {
      if (e.key === 'Enter') dimension.blur()
      if (['ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); resize(width + (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1)) }
    } })
  function visibility(hidden) {
    if (panel.hidden === hidden) return
    const before = surface.getBoundingClientRect()
    for (const a of surface.getAnimations()) a.cancel()
    panel.hidden = hidden
    fit()
    const after = surface.getBoundingClientRect()
    if (after.width && before.width) {
      motion(surface, { transform: 'translate(' + (before.left - after.left) + 'px,' + (before.top - after.top) + 'px) scale(' + before.width / after.width + ',' + before.height / after.height + ')' })
    }
  }
  function resize(w, drag = false) {
    width = Math.max(320, Math.min(2560, Math.round(w)))
    dimension.value = width
    const device = devices.find(d => d[2] === width)
    if (sizes.dataset.device !== (device?.[1] || 'desktop')) {
      const glyph = icon(device?.[1] || 'desktop')
      if (sizes.firstChild === narrow) sizes.prepend(glyph)
      else sizes.firstChild.replaceWith(glyph)
      sizes.dataset.device = device?.[1] || 'desktop'
    }
    narrow.value = device?.[2] || 0
    for (const edge of edges) edge.setAttribute('aria-valuenow', width)
    widths.forEach((b, i) => b.setAttribute('aria-pressed', String(width === devices[i][2])))
    fit()
    if (!drag) refresh()
  }
  function fit() {
    const available = stage.clientWidth, height = stage.clientHeight
    if (!height || !available) return
    const scale = Math.min(1, available / width)
    surface.style.width = width * scale + 'px'
    site.style.width = width + 'px'
    // On a phone the panel covers part of the page. A page squeezed into that little space would lay itself out wrongly, so it keeps a real screen's height.
    site.style.height = Math.floor(Math.max(height, root.classList.contains('st-mobile') ? 480 : 0) / scale) + 'px'
    site.style.transform = 'scale(' + scale + ')'
  }
  for (const sign of [-1, 1]) {
    let drag
    const edge = el('div', { class: 'st-edge', title: 'Drag to change the page width', tabIndex: sign < 0 ? -1 : 0, role: 'slider',
      'aria-label': 'Preview width', 'aria-valuemin': 320, 'aria-valuemax': 2560,
      onkeydown(e) {
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          resize(width + (e.shiftKey ? 10 : 1) * (e.key === 'ArrowRight' ? 1 : -1))
        }
      },
      onpointerdown(e) {
        drag = { x: e.clientX, width }
        edge.setPointerCapture(e.pointerId)
      },
      onpointermove(e) { if (drag) resize(drag.width + sign * 2 * (e.clientX - drag.x), true) },
      onlostpointercapture() { drag = null; resize(width) } })
    edges.push(edge)
    surface.append(edge)
  }
  const observe = new ResizeObserver(() => {
    root.classList.toggle('st-mobile', root.clientWidth - parseFloat(getComputedStyle(root).paddingLeft) * 2 < 700)
    fit()
  })
  return { stage, visibility, resize, choices: [...widths, dimension, sizes], phone: () => width === 390,
    start() { observe.observe(root); observe.observe(stage); resize(width) },
    close() { observe.disconnect() } }
}
