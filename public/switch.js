// The switch between Easelbot and Talk: one colour opens from where you pressed, its face wakes up in the middle, and the other side is there.
import { el } from './kit.js'
const face = {
  ask: '<svg viewBox="0 0 64 64"><path class="f" d="M18 9h28a10 10 0 0 1 10 10v17a10 10 0 0 1-10 10H34.500L23.500 56.500a1.500 1.500 0 0 1-2.500-1.100V46h-3A10 10 0 0 1 8 36V19A10 10 0 0 1 18 9Z"/><g class="e"><rect x="21.500" y="19.500" width="6.500" height="15" rx="3.250"/><rect x="36" y="19.500" width="6.500" height="15" rx="3.250"/></g></svg>',
  add: '<svg viewBox="0 0 64 64"><path class="f" d="M24.5 16a7.5 7.5 0 0 1 15 0v2.5H49a5 5 0 0 1 5 5v8h-2.5a7.5 7.5 0 0 0 0 15H54V52a5 5 0 0 1-5 5H15a5 5 0 0 1-5-5V23.5a5 5 0 0 1 5-5h9.5Z"/><g class="e"><rect x="21.5" y="30" width="6.5" height="15" rx="3.25"/><rect x="34.5" y="30" width="6.5" height="15" rx="3.25"/></g></svg>',
  talk: '<svg viewBox="0 0 64 64"><g class="w"><path d="M13 25a21 21 0 0 0 0 16M51 25a21 21 0 0 1 0 16"/><path d="M6.5 20a31 31 0 0 0 0 26M57.5 20a31 31 0 0 1 0 26"/></g><rect class="f" x="23.5" y="8" width="17" height="30" rx="8.5"/><path class="s" d="M17.5 30.5a14.5 14.5 0 0 0 29 0M32 45v8.5M24.5 54h15"/><g class="e"><rect x="27.400" y="18" width="3.400" height="8" rx="1.700"/><rect x="33.200" y="18" width="3.400" height="8" rx="1.700"/></g></svg>',
  ease: '<svg viewBox="0 0 64 64"><g transform="rotate(-8 32 32)"><rect class="f" x="8.5" y="13" width="47" height="38" rx="9.5"/><g class="e"><rect x="25.5" y="22" width="7" height="16" rx="3.5"/><rect x="40" y="22" width="7" height="16" rx="3.5"/></g></g></svg>',
}
let busy = false
const out = 'cubic-bezier(.16,1,.3,1)', rest = ms => new Promise(r => setTimeout(r, ms)), done = (a, ms) => Promise.race([a.finished, rest(ms)])
/** Covers the page from `from`, runs `then` while it is covered, and opens again. Without motion it only runs `then`. */
export async function change(to, from, then) {
  if (busy) return; if (document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) return then()
  busy = true; const b = from.getBoundingClientRect(), W = innerWidth, H = innerHeight, x = b.x + b.width / 2, y = b.y + b.height / 2, R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) + 4, i = el('i', { style: { left: x - R + 'px', top: y - R + 'px', width: R * 2 + 'px', height: R * 2 + 'px' } }), f = el('div', {}), cover = el('div', { id: 'tk-splash', class: to, 'aria-hidden': 'true' }, i, f)
  f.innerHTML = face[to]; document.body.append(cover); let ran = false
  try {
    const a = i.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 440, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'both' })
    f.animate([{ transform: `translate(${(x - W / 2) * .35}px,${(y - H / 2) * .35}px) scale(.5)`, opacity: 0 }, { opacity: 1, offset: .45 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: 220, easing: out, fill: 'both' })
    await done(a, 900); ran = true; await then(); await rest(120); f.querySelector('.e').animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.08)', offset: .45 }, { transform: 'scaleY(1)' }], { duration: 220, easing: 'ease-in-out' })
    f.querySelectorAll('.w path').forEach((p, n) => p.animate([{ opacity: 0, transform: 'scale(.86)' }, { opacity: 1, transform: 'none', offset: .5 }, { opacity: 0, transform: 'scale(1.06)' }], { duration: 560, delay: n * 110, easing: 'ease-out', fill: 'both' })); await rest(to === 'talk' ? 470 : 240)
    f.animate([{ transform: 'none' }, { transform: 'scale(1.12)' }], { duration: 300, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }); await done(cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'both' }), 700)
  } finally { if (!ran) await then(); cover.remove(); busy = false }
}
