// What is used where it stands: an extension running in its own browser, seen live, with your clicks and keys sent to it.
import { el } from './kit.js'
/** `see` draws the newest picture of it. `send` passes on what you do. */
export function liveWindow({ width, poster, send }) {
  const k = width / 1280, cv = el('canvas', { width: 1280, height: 800, style: { width: width + 'px', height: 800 * k + 'px' } }), g = cv.getContext('2d'), box = el('div', { class: 'pic use on hands', tabIndex: 0, role: 'application', 'aria-label': 'Your extension, running. Click and type in it.', style: { height: 800 * k + 'px' } }, cv), at = e => { const r = cv.getBoundingClientRect(); return { x: Math.round((e.clientX - r.left) / r.width * 1280), y: Math.round((e.clientY - r.top) / r.height * 800) } }; let n = 0
  const see = async data => { const mine = ++n, b = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: 'image/jpeg' })).catch(() => null); if (b && mine >= n - 1) g.drawImage(b, 0, 0, 1280, 800); b?.close() }
  if (poster) { const old = new Image(); old.src = `/shots/${poster}.png`; old.onload = () => { if (!n) g.drawImage(old, 0, 0, 1280, 800) } }
  box.addEventListener('pointerdown', e => { e.stopPropagation(); box.focus({ preventScroll: true }) }); box.addEventListener('click', e => send({ do: 'click', ...at(e) })); box.addEventListener('wheel', e => { if (e.ctrlKey) return; e.preventDefault(); e.stopPropagation(); send({ do: 'scroll', ...at(e), dy: Math.round(e.deltaY) }) }, { passive: false })
  box.addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; e.stopPropagation(); if (e.key.length === 1) { e.preventDefault(); send({ do: 'text', text: e.key }) } else if (/^(Enter|Backspace|Delete|Arrow\w+)$/.test(e.key)) { e.preventDefault(); send({ do: 'key', key: e.key }) } else if (e.key === 'Escape') box.blur() })
  box.addEventListener('paste', e => { e.preventDefault(); e.stopPropagation(); send({ do: 'text', text: (e.clipboardData?.getData('text/plain') || '').slice(0, 200) }) }); setTimeout(() => send({ do: 'hello' }), 60)
  return { node: box, canvas: cv, see }
}
/** A page of the project, really running. It has an address of its own, so it can never reach into Easelbot. */
export const livePage = (src, title = 'Your page, ready to use') => el('iframe', { src, title, sandbox: 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads', referrerPolicy: 'no-referrer' })
