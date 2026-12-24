// Who does the work: the small menu in the message box, and the page where you change the agents.
import { el, icon } from './kit.js'
import { face, lookOf, many, most, number, parts, shapes, tones } from './face.js'
import { crewDefaults, pick } from './roster.js'
import { arrive, calm, flip, pulse, say } from './motion.js'
const quoted = w => w === 'your question' ? w : `“${w}”` // a word they typed, or a reason in plain words
export { face, many } from './face.js'
export function makeCrew({ store, act, toast, models, nameOf, levelsOf, levelName, chooseModel }) {
  let list = []; const on = () => list.filter(a => !a.off), get = id => list.find(a => a.id === id)
  /** What is chosen: auto, team, or one agent that is still there. */
  const who = () => { const w = store.who || (store.team === '1' ? 'team' : 'auto'); return w === 'team' || w === 'auto' ? w : get(w) && !get(w).off ? w : 'auto' }
  const guess = (text, last) => pick(text, list, last)
  const one = (id, lead, name, sub, now, fn) => el('button', { type: 'button', class: 'mi who-i', role: 'menuitemradio', 'data-who': id, 'aria-checked': String(now), onclick: fn }, lead, el('span', {}, name, el('small', {}, sub)), icon('check'))
  /** The rows of the menu. `set` gets the choice. */
  function rows({ text, last, team, set }) {
    const w = who(), g = guess(text, last), a = g?.agent
    return [one('auto', many(on(), 30), 'Auto', a && text.trim() ? `Now ${a.name}${g.why ? `, because of ${quoted(g.why)}` : ''}` : 'Picks whoever fits your words', w === 'auto', () => set('auto')), ...on().map(a => one(a.id, face(a, 30), a.name, [a.job, a.model && nameOf(a.model)].filter(Boolean).join(' · ') || 'Your agent', w === a.id, () => set(a.id))), team && one('team', el('span', { class: 'faces-t' }, icon('people')), 'Team', 'Splits something big, all at the same time', w === 'team', () => set('team'))].filter(Boolean)
  }

  /* ---------- the page where you change them ---------- */
  let open = null, trying = '', refresh
  const pending = new Map()
  const cancel = id => { clearTimeout(pending.get(id)?.timer); pending.delete(id) }
  // Only send the fields touched here. Other tabs can edit the same agent.
  async function flush(id) {
    const edit = pending.get(id); if (!edit) return
    cancel(id)
    try { await act('POST', '/crew', { id, ...edit.fields }); if (!pending.has(id)) edit.mark('Saved') }
    catch { edit.mark('Could not save') }
  }
  addEventListener('pagehide', () => { for (const id of pending.keys()) flush(id) })
  const line = (label, ...kids) => el('div', { class: 'cw-f' }, el('span', { class: 'cw-l' }, label), ...kids)
  function page(show) {
    const grid = el('div', { class: 'cw-g' }), stage = el('div', { class: 'cw-s', 'aria-live': 'polite' }), said = el('p', { class: 'cw-w' }), input = el('input', { type: 'text', value: trying, placeholder: 'Type any request', 'aria-label': 'Try who would get a request', autocomplete: 'off', oninput: () => { trying = input.value; tryIt() } })
    const people = () => { stage.replaceChildren(...on().map(a => el('span', { class: 'cw-p', 'data-id': a.id }, face(a, 44), el('small', {}, a.name)))); tryIt(true) }
    function tryIt(first) {
      const g = trying.trim() ? guess(trying) : null; for (const n of stage.children) { const yes = n.dataset.id === g?.agent.id; if (yes && !n.classList.contains('on') && !first) pulse(n.firstChild); n.classList.toggle('on', yes); n.classList.toggle('off', !!g && !yes) }
      say(said, !trying.trim() ? 'On Auto, your words decide. Type something and see who steps forward.' : g.why ? `${g.agent.name} gets this, because of ${quoted(g.why)}.` : `No clear hint, so ${g.agent.name} takes it.`)
    }
    let mark = () => {}, sync
    const save = (a, change, now) => {
      const fields = { ...pending.get(a.id)?.fields, ...change }
      cancel(a.id); Object.assign(a, change); mark('Saving…')
      pending.set(a.id, { fields, mark, timer: setTimeout(() => flush(a.id), now ? 0 : 500) })
      people()
    }
    const sw = a => el('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(!a.off), 'aria-label': `${a.name} may be picked`, title: a.off ? 'Off' : 'On', onclick: async e => { e.stopPropagation(); const b = e.currentTarget, off = !a.off; if (off && on().length === 1) return toast('Keep at least one agent on.'); b.disabled = true; try { await act('POST', '/crew', { id: a.id, off }) } catch {} finally { b.disabled = false } } }, el('i'))
    const card = a => { const n = el('article', { class: 'cw' + (a.off ? ' off' : ''), 'data-key': a.id }, el('button', { type: 'button', class: 'cw-o', 'aria-label': `Change ${a.name}`, onclick: () => turn(a.id) }, face(a, 56), el('b', {}, a.name), el('small', {}, a.job || 'Your own agent')), el('footer', {}, el('span', {}, a.model ? nameOf(a.model) : ''), sw(a))); return n }
    function editor(a) {
      const p = parts(lookOf(a)), big = el('div', { class: 'cw-face' }, face(a, 96)), redo = () => { a.look = number(p); big.replaceChildren(face(a, 96)); pulse(big.firstChild); save(a, { look: a.look }); marks() }
      const colours = tones.map((t, i) => el('button', { type: 'button', class: 'cw-t', style: { background: t }, 'aria-label': `Colour ${i + 1}`, onclick: () => { p.tone = i; redo() } })), forms = shapes.map((d, i) => { const b = el('button', { type: 'button', class: 'cw-h', 'aria-label': `Shape ${i + 1}`, onclick: () => { p.shape = i; redo() } }), s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), q = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 40 40'); q.setAttribute('d', d); s.append(q); b.append(s); return b })
      const marks = () => { colours.forEach((b, i) => b.setAttribute('aria-pressed', String(i === p.tone))); forms.forEach((b, i) => b.setAttribute('aria-pressed', String(i === p.shape))) }; marks()
      const text = (k, o = {}) => el(o.rows ? 'textarea' : 'input', { ...(o.rows ? {} : { type: 'text' }), value: a[k], autocomplete: 'off', 'aria-label': o.label, ...o, oninput: e => { const v = e.target.value, name = v.trim().replace(/\s+/g, ' '), error = k !== 'name' ? '' : !name ? 'Enter a name' : list.some(x => x.id !== a.id && x.name.toLowerCase() === name.toLowerCase()) ? 'Name already in use' : ''
        e.target.setAttribute('aria-invalid', String(!!error)); if (error) return mark(error)
        save(a, { [k]: v }) } })
      const words = el('div', { class: 'cw-c' }), split = () => a.good.split(/[,;\n]/).map(x => x.trim()).filter(Boolean), chips = () => { const l = split(), add = el('input', { type: 'text', placeholder: l.length ? 'Add a word' : 'Words that call this agent', 'aria-label': 'Add a word', onkeydown: e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); put() } else if (e.key === 'Backspace' && !add.value && l.length) { e.preventDefault(); set(l.slice(0, -1)); words.querySelector('input').focus() } }, onblur: () => add.value.trim() && put(true) }), put = quiet => { const v = add.value.split(',').map(x => x.trim().toLowerCase()).filter(x => x && !l.includes(x)); add.value = ''; if ([...l, ...v].join(', ').length > 1200) { toast('Use fewer words. The limit is 1200 characters.'); return } if (v.length) set([...l, ...v]); if (!quiet) words.querySelector('input').focus() }, set = next => { flip(() => words.children, () => { save(a, { good: next.join(', ') }); chips() }, { time: 280 }) }
        words.replaceChildren(...l.map(w => el('span', { class: 'cw-x', 'data-key': 'w-' + w }, w, el('button', { type: 'button', 'aria-label': `Remove ${w}`, onclick: () => set(l.filter(x => x !== w)) }, icon('x')))), add) }; chips()
      const ai = el('div', { class: 'cw-ai' }), fillAI = () => { const own = a.model ? levelsOf(a.model) : []; ai.replaceChildren(el('button', { type: 'button', class: 'btn', 'aria-haspopup': 'dialog', onclick: e => chooseModel(e.currentTarget, { now: a.model, none: 'The AI picked in the message box', set: m => { save(a, { model: m, think: m ? a.think : null }, true); fillAI() } }) }, icon('model'), el('span', {}, a.model ? nameOf(a.model) : 'The AI picked in the message box'), icon('chev')), own.length > 1 && el('div', { class: 'seg', role: 'group', 'aria-label': 'How long it thinks' }, own.map(l => el('button', { type: 'button', 'aria-pressed': String((a.think || own[0]) === l), onclick: () => { save(a, { think: l }, true); fillAI() } }, levelName(l)))) || '') }; fillAI()
      const choices = () => JSON.stringify([a.model, a.think])
      let aiWas = choices(), good = a.good
      sync = () => {
        if (number(p) !== lookOf(a)) { Object.assign(p, parts(lookOf(a))); big.replaceChildren(face(a, 96)); marks() }
        if (choices() !== aiWas) { aiWas = choices(); fillAI() }
        if (good !== a.good) {
          good = a.good
          const add = words.querySelector('input'), focused = add === document.activeElement, value = add.value
          chips()
          if (focused) { const next = words.querySelector('input'); next.value = value; next.focus() }
        }
      }
      const kept = el('small', { class: 'cw-k', 'aria-live': 'polite' }); mark = s => { if (s !== 'Saved' || !grid.querySelector('[aria-invalid=true]')) say(kept, s) }; const first = crewDefaults.find(d => d.id === a.id)
      const rules = text('rules', { rows: 9, maxLength: 8000, label: 'How it works', placeholder: 'Tell it how you like the work done. For example: “Always ask me before adding a new page.”' })
      return el('section', { class: 'cw-e', 'data-key': a.id }, el('header', {}, el('button', { type: 'button', class: 'btn slim', onclick: () => turn(null) }, icon('back'), 'All agents'), kept, el('span', { class: 'grow' }), first && el('button', { type: 'button', class: 'btn slim', onclick: async () => { cancel(a.id); try { await act('POST', '/crew/reset', { id: a.id }); Object.assign(a, first, { model: null, think: null, look: null, off: false }); turn(a.id); toast(`${first.name} is as it was at the start.`) } catch {} } }, 'Start over'), el('button', { type: 'button', class: 'btn slim bad', onclick: async e => { const b = e.currentTarget; if (!a.off && on().length === 1) return toast('Keep at least one agent on.'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really remove?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = 'Remove' } }, 3500); return } cancel(a.id); try { await act('DELETE', '/crew/' + a.id); list = list.filter(x => x.id !== a.id); turn(null) } catch {} } }, 'Remove')),
        el('div', { class: 'cw-b' }, el('div', { class: 'cw-look' }, big, el('div', { class: 'cw-ts' }, colours), el('div', { class: 'cw-hs' }, forms)), el('div', { class: 'cw-fs' }, el('div', { class: 'cw-2' }, line('Name', text('name', { maxLength: 24, label: 'Name' })), line('What it does', text('job', { maxLength: 60, label: 'What it does', placeholder: 'In a few words' }))), line('Which AI', ai), line('How it works', rules), line('Gets picked when you write', words))))
    }
    /** Opens one agent, or goes back to all of them. The face travels along. */
    function turn(id, first) {
      if (open && open !== id) flush(open)
      open = id; mark = () => {}; const a = id && get(id), old = !first && grid.querySelector(id ? `[data-key="${id}"] .af` : '.cw-face .af')?.getBoundingClientRect(), was = grid.querySelector('.cw-e')?.dataset.key
      grid.classList.toggle('one', !!a); top.hidden = !!a; grid.replaceChildren(...(a ? [editor(a)] : [...list.map(card), el('button', { type: 'button', class: 'cw new', 'data-key': 'new', onclick: async e => { if (list.length >= 12) return toast('Remove an agent first. There is room for 12.'); e.currentTarget.disabled = true; const look = Math.floor(Math.random() * most), used = new Set(list.map(x => x.name.toLowerCase())); let n = 1, name = 'Helper'; while (used.has(name.toLowerCase())) name = `Helper ${++n}`; try { const { id } = await act('POST', '/crew', { name, job: '', rules: '', good: '', look }); if (!get(id)) list.push({ id, name, job: '', rules: '', good: '', model: null, think: null, look, off: false, own: true }); turn(id); grid.querySelector('input')?.select() } catch { turn(null) } } }, el('span', { class: 'cw-plus' }, icon('plus')), el('b', {}, 'New agent'), el('small', {}, 'Anything you do often'))]))
      if (!first) { grid.closest('.set-m')?.scrollTo({ top: 0 }); (a ? grid.querySelector('input') : grid.querySelector(`[data-key="${was}"] .cw-o`) || grid.querySelector('.cw-o'))?.focus() }
      if (first || calm()) { if (!a) arrive(grid.children); return } const to = grid.querySelector(a ? '.cw-face .af' : `[data-key="${was}"] .af`), r = to?.getBoundingClientRect(); if (old && r?.width) to.animate([{ transform: `translate(${old.left - r.left}px,${old.top - r.top}px) scale(${old.width / r.width})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 360, easing: 'cubic-bezier(.2,.85,.25,1)' }); arrive(a ? grid.querySelectorAll('.cw-fs>*,.cw-ts,.cw-hs') : [...grid.children].filter(n => n.dataset.key !== was), { step: 22, rise: 8 }); grid.closest('.set-w')?.scrollTo({ top: 0 })
    }
    refresh = () => {
      if (!grid.isConnected) return
      people()
      if (!open || !get(open)) { turn(null, true); return }
      const a = get(open); sync?.()
      for (const [k, label] of [['name', 'Name'], ['job', 'What it does'], ['rules', 'How it works']]) {
        const input = grid.querySelector(`[aria-label="${label}"]`)
        if (input && input !== document.activeElement && input.getAttribute('aria-invalid') !== 'true') input.value = a[k]
      }
    }
    const top = el('section', { class: 'cw-top' }, stage, said, input); people(); turn(open && get(open) ? open : null, true); if (open && !get(open)) open = null; return [top, grid]
  }
  return { page, rows, who, guess, get, on, edit: id => { open = id || null }, set: w => { store.who = w; delete store.team }, hear: l => {
    list = l.map(a => Object.assign(get(a.id) || {}, a, pending.get(a.id)?.fields))
    for (const id of pending.keys()) if (!get(id)) cancel(id)
    refresh?.()
  }, get list() { return list } }
}
