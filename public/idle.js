// Nobody is looking: a canvas that comes from another computer freezes, so it costs nothing and leaves room for someone else.
// Put away (another tab, the phone in a pocket) it comes back by itself. Left open and untouched, one press brings it back.
import { el } from './kit.js'
const MINUTE = 60000
/** How long until it freezes: `hidden` in a tab nobody sees, `still` when nothing is touched, `watching` when nothing is touched but an AI is at work, `told` in a hidden tab that has to tell you when something is done. */
export const waits = { hidden: MINUTE, still: 10 * MINUTE, watching: 30 * MINUTE, told: 60 * MINUTE }
export const tired = ({ now, hid, touched, heard, told }) => hid ? now - hid > (told ? waits.told : waits.hidden) : now - touched > (now - heard < MINUTE ? waits.watching : waits.still)
/** `stop` puts the line down, `busy` says that something is still on its way. Whoever wants the line back waits for `asleep`. */
export function makeIdle({ stop, busy = () => false, told = () => false }) {
  let asleep = null, touched = Date.now(), hid = document.hidden ? touched : 0, heard = 0, minutes = 0
  const freeze = ask => {
    if (asleep) return; let go; asleep = new Promise(ok => { go = ok }); let veil = null; const keys = e => { e.preventDefault(); e.stopPropagation(); wake() }
    const wake = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', wake); removeEventListener('keydown', keys, true); veil?.remove(); document.body.classList.remove('frozen'); touched = Date.now(); hid = 0; asleep = null; go() }
    if (ask) {
      veil = el('div', { class: 'veil', role: 'alertdialog', ariaLabel: 'Frozen while you were away', onclick: wake }, el('div', {}, el('span', { class: 'nap', ariaHidden: 'true' }, el('i', {}), el('i', {})), el('b', {}, 'Frozen while you were away'), el('p', {}, minutes ? `Nobody touched this page for ${minutes} minutes.` : 'Nobody touched this page for a while.', ' The AI keeps working on the computer.'), el('button', { type: 'button', class: 'btn main' }, 'Continue')))
      document.body.append(veil); document.body.classList.add('frozen'); veil.querySelector('button').focus(); addEventListener('keydown', keys, true)
    } else document.addEventListener('visibilitychange', wake)
    stop()
  }
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(e, () => { touched = Date.now() }, { passive: true, capture: true })
  document.addEventListener('visibilitychange', () => { hid = document.hidden ? Date.now() : 0; if (!hid) touched = Date.now() })
  setInterval(() => { const now = Date.now(); if (!asleep && !busy() && tired({ now, hid, touched, heard, told: told() })) { minutes = Math.floor((now - touched) / MINUTE); freeze(!hid) } }, 15000)
  return { get asleep() { return asleep }, heard() { heard = Date.now() }, freeze }
}
