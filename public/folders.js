// Picking the folder to work in. The downloaded app opens the computer's own window for it, a browser gets this list.
import { el, icon } from './kit.js'
export function makeFolders({ call, pop, closePop, toast, how, now, set }) {
  let open = false
  const take = (path, from) => { if (!from || from.isConnected) closePop(true); set(path) } // another menu that was opened meanwhile stays
  /** The computer's own window. Closing it changes nothing. */
  async function own(b) {
    if (open) return; open = true; b?.setAttribute('aria-busy', 'true')
    try { const { path } = await call({ native: true, at: now() }); if (path) take(path) } catch (e) { toast(e.message) } finally { open = false; b?.removeAttribute('aria-busy') }
  }
  /** A box for the path, and below it every folder to click through. */
  function box(at) {
    const mine = how() === 'native', inp = el('input', { type: 'text', value: now(), placeholder: 'Path of a folder', 'aria-label': 'Project folder', spellcheck: false, autocapitalize: 'off' }), places = el('div', { class: 'fo-p' }), list = el('div', { class: 'fo-l', role: 'group', 'aria-label': 'Folders' }), wrong = el('p', { class: 'fo-w', role: 'alert', hidden: true }), use = el('button', { type: 'button', class: 'btn main', onclick: () => typed(true) }, 'Use this folder')
    let here = null, run = 0, keys = 0
    const say = m => { wrong.hidden = !m; wrong.textContent = m || '' }
    async function go(path, quiet) {
      const n = ++run, was = keys; try {
        const d = await call({ at: path }); if (n !== run) return null; here = d; say(''); if (mine) return d; if (keys === was) { inp.value = d.path; if (document.activeElement === inp) inp.select(); inp.scrollLeft = inp.scrollWidth; use.disabled = !d.ok } // never over what someone types
        places.replaceChildren(...d.places.map(p => el('button', { type: 'button', class: 'btn slim', 'aria-pressed': String(p.path === d.path), onclick: () => go(p.path) }, p.name)))
        list.replaceChildren(...[d.up && el('button', { type: 'button', class: 'mi', onclick: () => go(d.up) }, icon('back'), el('span', {}, 'Up one folder')), ...d.folders.map(f => el('button', { type: 'button', class: 'mi', onclick: () => go(f.path) }, icon('folder'), el('span', { title: f.name }, f.name))), !d.folders.length && el('p', {}, 'No folders in here.'), d.more && el('p', {}, `And ${d.more} more. Type the path to open one of those.`)].filter(Boolean)); list.scrollTop = 0; return d
      } catch (e) { if (n === run && !quiet) say(e.message); return null }
    }
    /** What is typed counts, also when the list shows another folder. */
    async function typed(done) {
      const v = inp.value.trim(); if (!v) return done ? take('') : null; const d = here?.path === v ? here : await go(v); if (!d) return void (box.isConnected || toast('That folder does not exist.'))
      if (!done) return; if (!d.ok) return say('Pick a project folder, not your whole home folder.'); take(d.path, box)
    }
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); typed(true) } }); inp.addEventListener('input', () => { keys++; use.disabled = false; say('') })
    const box = el('div', { class: 'body fo' }, el('b', {}, 'Project folder'), mine && el('button', { type: 'button', class: 'btn main fo-n', onclick: e => own(e.currentTarget) }, icon('folder'), 'Choose a folder…'), mine && el('p', {}, 'Or paste its path:'), inp, wrong, !mine && places, !mine && list, el('div', { class: 'acts' }, mine ? el('button', { type: 'button', class: 'btn', onclick: () => typed(true) }, 'Use this path') : use))
    pop(at, [box], { label: 'Project folder', cls: mine ? '' : 'fo-b' }); if (!mine) go(now()).then(d => d || (now() && go(''))); else inp.select(); if (!mine && matchMedia('(pointer:coarse)').matches) inp.blur() // a keyboard would cover the list
  }
  return { box, pick: at => how() === 'native' ? own(at) : box(at) }
}
