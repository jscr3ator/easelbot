// The first minute: which AI will do the work, then something to ask it. Gone once there is a first canvas.
import { el, icon } from './kit.js'
import { logo } from './cards.js'
const needs = { git: ['Git is missing', 'Easelbot needs it for undo and going back. Install it and open Easelbot again.'] }
export function makeFirst({ box, call, pick, more, now, done, name = m => m.id, missing = () => [], browser = () => null, retry, changed = () => {} }) {
  let list = null, all = [], asked = false, off = false
  const ready = p => p.installed && p.signedIn && p.models?.length
  async function look() { asked = true; try { const a = await call('accounts'); all = a.programs; list = all.filter(p => p.installed && !p.own); draw(); for (const p of list.filter(p => p.signedIn === null)) check(p) } catch { list = []; draw() } }
  const put = x => { list = list.map(y => y.id === x.id ? x : y); draw() }
  const check = p => { put({ ...p, signedIn: null }); call('checkProgram', { id: p.id }).then(x => { put(x); changed() }, e => put({ ...p, signedIn: false, why: e.message })) }
  const row = p => { const on = now()?.providerID === p.id, m = p.models?.[0]; return el('button', { type: 'button', class: 'pickai' + (on ? ' on' : ''), disabled: p.signedIn === null, 'aria-pressed': String(on), onclick: () => { if (!ready(p)) return check(p); pick({ id: m.id, providerID: p.id }); draw() } }, logo(p), el('span', {}, el('b', {}, p.name), el('small', {}, p.signedIn === null ? 'Checking…' : !ready(p) ? `${p.signedIn ? 'Signed in, but it did not name its models.' : p.why || `Not signed in. Type ${p.program} in a terminal once.`} Press here to check again.` : p.with ? `Ready, with ${p.with}` : p.plan && p.plan !== 'Unknown' ? `Ready, on your ${p.plan} plan` : 'Ready')), on && icon('check')) }
  /** The small browser Easelbot takes its pictures with, only on a computer that has none. */
  const fetching = () => { const b = browser(); return b && el('div', { class: 'need' + (b.failed ? '' : ' calm') }, icon(b.failed ? 'alert' : 'down'), el('span', {}, el('b', {}, b.failed ? 'No browser yet' : `Getting a small browser${b.percent ? `, ${b.percent}%` : ''}`), el('small', {}, b.failed || 'Easelbot takes its pictures with it. This happens once, and you can start already.')), b.failed && el('button', { type: 'button', class: 'btn slim', onclick: e => { e.currentTarget.disabled = true; retry() } }, 'Try again')) }
  function draw() {
    if (off || box.hidden || !list) return; const good = list.filter(ready), rest = list.filter(p => !ready(p)), m = now(), other = m && !list.some(p => p.id === m.providerID) && { id: m.providerID, name: all.find(p => p.id === m.providerID)?.name || 'OpenCode', installed: true, signedIn: true, models: [m], with: name(m) }, shown = [other, ...good, ...rest].filter(Boolean).slice(0, 4) // what would do the work right now is always one of them
    box.replaceChildren(el('h2', {}, shown.length ? 'Which AI should do the work?' : 'First, connect an AI'), el('p', {}, shown.length ? 'These are already on your computer. You can change this for every request.' : 'Easelbot is the canvas. An AI does the work, with a plan you already pay for, a key, or a free model.'),
      ...missing().map(k => el('div', { class: 'need' }, icon('alert'), el('span', {}, el('b', {}, needs[k][0]), el('small', {}, needs[k][1])))), fetching() || '', el('div', { class: 'pickais' }, shown.map(row)), el('div', { class: 'first-f' }, el('button', { type: 'button', class: 'btn', onclick: more }, shown.length ? 'Another AI' : 'Connect an AI'), el('button', { type: 'button', class: 'btn', onclick: () => { off = true; box.hidden = true; done() } }, shown.length ? 'Got it' : 'Later')))
  }
  return { show(on) { box.hidden = off || !on; if (!box.hidden) asked ? draw() : look() }, again() { asked = false; list = null }, redraw: () => { if (asked) draw() } }
}
