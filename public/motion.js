// How things move here. Everything starts from where it was touched, settles like something with weight, and never makes you wait.
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches
/** A real spring, written down as a curve the browser can run by itself. `give` is how far it goes past the end. */
export function spring(give = .12) {
  const z = Math.max(.35, 1 - give * 2.6), w = 7.2 / z, d = w * Math.sqrt(Math.max(1e-6, 1 - z * z)), out = []
  for (let i = 0; i <= 40; i++) { const t = i / 40, e = Math.exp(-z * w * t); out.push(i === 40 ? 1 : +(1 - e * (Math.cos(d * t) + z * w / d * Math.sin(d * t))).toFixed(4)) } return `linear(${out.join(',')})`
}
const can = globalThis.CSS?.supports?.('transition-timing-function', 'linear(0,1)'), of = give => can ? spring(give) : 'cubic-bezier(.2,.9,.25,1)'
export const soft = of(.02), lively = of(.14), out = 'cubic-bezier(.2,.8,.25,1)'
let flowing = false
const run = (n, frames, o) => { if (flowing || !n?.animate || calm() && !o.plain) return null; const a = n.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : frames, { duration: 320, easing: soft, fill: 'backwards', ...o }); a.finished.catch(() => {}); return a }
/** Opens a panel out of the thing that was pressed. */
export function grow(n, at) {
  const r = n.getBoundingClientRect(), a = at?.getBoundingClientRect?.() || at, x = a ? (a.left ?? a.x) + (a.width || 0) / 2 - r.left : r.width / 2, y = a ? (a.top ?? a.y) + (a.height || 0) / 2 - r.top : 0
  n.style.transformOrigin = `${Math.max(0, Math.min(r.width, x))}px ${Math.max(-20, Math.min(r.height + 20, y))}px`; run(n, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, offset: .35 }, { opacity: 1, transform: 'none' }], { duration: 340, easing: lively })
}
/** Leaves a picture of the thing behind that fades away, so the real one can be gone at once. */
export function ghost(n, frames = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], o = {}) {
  if (flowing || calm() || !n?.isConnected) return; const r = n.getBoundingClientRect(); if (!r.width || !r.height) return; const g = n.cloneNode(true); g.setAttribute('aria-hidden', 'true'); g.inert = true; g.dataset.ghost = ''; for (const x of g.querySelectorAll('[name]')) x.removeAttribute('name')
  Object.assign(g.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, pointerEvents: 'none', zIndex: 90, translate: 'none', right: 'auto', bottom: 'auto', ...o.style }); document.body.append(g)
  const a = g.animate(frames, { duration: 150, easing: 'ease-out', fill: 'forwards', ...o.time }); const end = () => g.remove(); a.finished.then(end, end); setTimeout(end, 1600)
}
/** Things arrive one after the other, quickly, and only the ones you can see. */
export const arrive = (list, { step = 28, rise = 12, most = 14, wait = 0 } = {}) => { [...list].slice(0, most).forEach((n, i) => run(n, [{ opacity: 0, transform: `translateY(${rise}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, delay: wait + i * step })) }
/** Makes a change, and lets everything glide from where it was to where it is now. */
export function flip(list, change, { fresh = true, time = 420 } = {}) {
  if (calm()) return change(); const was = new Map([...list()].map(n => [n.dataset?.key || n, n.getBoundingClientRect()])), back = change()
  for (const n of list()) { const a = was.get(n.dataset?.key || n), b = n.getBoundingClientRect(); if (!a) { if (fresh) run(n, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 300 }); continue } const x = a.left - b.left, y = a.top - b.top; if (Math.abs(x) + Math.abs(y) > 1) run(n, [{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: time }) } return back
}
/** One thing that is at a new place, such as the message box: it travels there. */
export function travel(n, from, time = 520) { const to = n.getBoundingClientRect(); if (!from?.width || !to.width) return; run(n, [{ transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px,${from.top - to.top}px) scaleX(${from.width / to.width})` }, { transform: 'none' }], { duration: time }) }
export const pulse = n => run(n, [{ transform: 'none' }, { transform: 'scale(1.16)', offset: .35 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' })
export const rise = (n, y = 14, time = 420) => run(n, [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }], { duration: time })
export const roll = n => run(n, [{ opacity: 0, transform: 'translateY(.55em)' }, { opacity: 1, transform: 'none' }], { duration: 260 })
/** New words roll in where the old ones were. */
export function say(n, words) { if (n.textContent === words) return; n.textContent = words; roll(n) }
/** A box that got taller or shorter: it opens and closes instead of jumping. */
export const glide = (n, from) => { const to = n.offsetHeight; if (from && Math.abs(to - from) > 3) run(n, [{ height: from + 'px', overflow: 'hidden' }, { height: to + 'px', overflow: 'hidden' }], { duration: 300 }) }

/** What is on the screen twice, before and after a change, by the same name: an agent's window becomes its card, its card becomes its name tag, and back. */
export const agentsShown = pics => [...document.querySelectorAll('[data-flow]')].flatMap(n => { const pic = pics && n.querySelector('[data-flow-pic]'); return [['a-' + n.dataset.flow, n], pic && ['p-' + n.dataset.flow, pic]] }).filter(Boolean)
/** Goes from one screen to another as one movement: whatever `named` finds in both glides over, the rest fades. A picture that is not there yet gets no name: were it to hide itself on the way, the browser would drop the whole movement. */
let hurry = null, moving = false, later = null
/** News that comes while things glide waits that half second: redrawing what moves would end the movement. True when it waits. */
export const afterwards = f => { if (moving) later = f; return moving }
/** Whatever is still gliding is there at once. */
export const arrived = () => hurry?.()
export function flow(named, change) {
  hurry?.() // pressed again before the last one was through: that one is finished at once, in its order
  if (calm() || document.hidden || !document.startViewTransition) return change()
  const mark = () => { const had = new Set(), l = []; for (const [name, n] of named()) { const key = CSS.escape('e-' + name), r = n?.getBoundingClientRect(); if (!r?.width || !r.height || had.has(key) || (n.tagName === 'IMG' && !(n.complete && n.naturalWidth)) || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight || !n.checkVisibility?.({ visibilityProperty: true })) continue; had.add(key); n.style.viewTransitionName = key; n.style.viewTransitionClass = name.startsWith('a-') ? 'card' : name.startsWith('p-') || name === 'open' ? 'pic' : 'bar'; l.push(n) } return () => { for (const n of l) n.style.viewTransitionName = n.style.viewTransitionClass = '' } }
  for (const g of document.querySelectorAll('[data-ghost]')) g.remove()
  let off = mark(); flowing = true; let made, t, over = false; const make = () => made ??= Promise.resolve(change()), end = () => { if (over) return; over = true; flowing = moving = false; hurry = null; off(); const f = later; later = null; f?.() }; hurry = () => { off(); make(); t?.skipTransition(); end() }
  try { t = document.startViewTransition(async () => { if (over) return; off(); try { await Promise.race([make(), new Promise(ok => setTimeout(ok, 900))]) } finally { if (!over) { off = mark(); moving = true } } }); t.ready.catch(() => {}); t.finished.then(end, end); return t.updateCallbackDone } catch { end(); return make() }
}
