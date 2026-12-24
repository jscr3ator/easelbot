// The people-like agents someone works with: what each is good at, how it works, and which AI it uses. Kept in crew.json, all of it can be changed.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crewDefaults, pick } from '../public/roster.js'
import { lookOf, lookWords } from '../public/looks.js'
const bad = (m, status = 400) => Object.assign(new Error(m), { status }), MOST = 12
const said = (v, max, what, must) => { v = String(v ?? '').replace(/\r/g, '').trim(); if (must && !v) throw bad(`${what} is empty.`); if (v.length > max) throw bad(`${what} is too long. Use at most ${max} characters.`); return v }, line = (...a) => said(...a).replace(/\s+/g, ' ')
/** Of an agent that came with Easelbot only what was changed is kept, so the rest gets better with every update. */
const changed = a => { const d = crewDefaults.find(d => d.id === a.id); return d ? Object.fromEntries(Object.entries(a).filter(([k, v]) => k === 'id' || (k in d ? v !== d[k] : v !== null && v !== false))) : a }
export class Crew {
  constructor(home, changed = () => {}) { this.file = join(home, 'crew.json'); this.changed = changed; this.list = this.read() }
  read() {
    try {
      const l = JSON.parse(readFileSync(this.file, 'utf8')).agents
      const agents = l.flatMap(a => { try { return [this.clean({ ...crewDefaults.find(d => d.id === a.id), ...a }, a.id)] } catch { return [] } }).slice(0, MOST)
      if (!agents.length) throw bad('No readable agents.')
      if (agents.every(a => a.off)) agents[0].off = false
      return agents
    } catch (e) {
      if (existsSync(this.file)) { try { renameSync(this.file, this.file + '.damaged') } catch {} console.error('The list of agents could not be read, so it starts new:', e.message) }
      return crewDefaults.map(a => this.clean(a, a.id))
    }
  }
  save() { const t = this.file + '.tmp'; writeFileSync(t, JSON.stringify({ agents: this.list.map(changed) }, null, 1), { mode: 0o600 }); renameSync(t, this.file); this.changed(this.list) }
  clean(a, id) {
    const m = a.model?.id && a.model?.providerID ? { id: String(a.model.id).slice(0, 200), providerID: String(a.model.providerID).slice(0, 200) } : null, given = crewDefaults.find(d => d.id === id)
    return { id: /^[\w-]{1,40}$/.test(id || '') ? id : randomBytes(6).toString('hex'), name: line(a.name, 24, 'The name', true), job: line(a.job, 60, 'What it does'), rules: said(a.rules, 8000, 'How it works'), good: said(a.good, 1200, 'The words'), model: m, think: m && typeof a.think === 'string' ? a.think.slice(0, 20) : null, look: Number.isInteger(a.look) && a.look >= 0 && a.look < 1e6 ? a.look : null, off: !!a.off, own: !given }
  }
  get(id) { return this.list.find(a => a.id === id) }
  named(n) { n = String(n || '').trim().toLowerCase(); return n ? this.list.find(a => !a.off && (a.id === n || a.name.toLowerCase() === n)) : undefined }
  put(a = {}) {
    const at = this.list.findIndex(x => x.id === a.id)
    if (a.id && at < 0) throw bad('That agent is already gone.', 404)
    const next = this.clean({ ...(at >= 0 ? this.list[at] : {}), ...a }, at >= 0 ? a.id : null); if (this.list.some((x, i) => i !== at && x.name.toLowerCase() === next.name.toLowerCase())) throw bad(`There is already an agent called ${next.name}.`)
    if (next.off && !this.list.some((x, i) => i !== at && !x.off)) throw bad('Keep at least one agent on.'); if (at >= 0) this.list[at] = next; else { if (this.list.length >= MOST) throw bad(`At most ${MOST} agents fit here. Remove one first.`); this.list.push(next) } this.save(); return next
  }
  drop(id) { if (!this.get(id)) throw bad('That agent is already gone.', 404); if (!this.list.some(a => a.id !== id && !a.off)) throw bad('Keep at least one agent on.'); this.list = this.list.filter(a => a.id !== id); this.save() }
  reset(id) { const d = crewDefaults.find(a => a.id === id); if (!id) this.list = [...crewDefaults.map(a => this.clean(a, a.id)), ...this.list.filter(a => a.own)].slice(0, MOST); else { if (!d) throw bad('This agent is your own, so there is no first version of it.'); const i = this.list.findIndex(a => a.id === id); if (i < 0) this.list.push(this.clean(d, id)); else this.list[i] = this.clean(d, id) } this.save() }
  /** `who` is an agent, or auto. Null means: nobody in particular. */
  choose(who, text, last) { if (!who || who === 'none') return null; if (who !== 'auto') { const a = this.get(who); if (!a || a.off) throw bad('That agent is not there any more. Pick another one.'); return { agent: a, why: null } } return pick(text, this.list, last) }
  words(a) { return `\n\n(You work as “${a.name}”${a.job ? `: ${a.job}` : ''}.${a.rules ? `\n${a.rules}` : ''})` }
  roster() { return this.list.filter(a => !a.off).map(a => `${a.name} (${a.job})`).join(', ') }
}
/** Looks someone made themself, next to the ones that come with Easelbot. */
export class Looks {
  constructor(home, changed = () => {}) { this.file = join(home, 'looks.json'); this.changed = changed; this.list = []; try { this.list = JSON.parse(readFileSync(this.file, 'utf8')).looks.map(l => this.clean(l, l.id)) } catch (e) { if (existsSync(this.file)) console.error('Your own looks could not be read:', e.message) } }
  save() { const t = this.file + '.tmp'; writeFileSync(t, JSON.stringify({ looks: this.list }, null, 1), { mode: 0o600 }); renameSync(t, this.file); this.changed(this.list) }
  clean(l, id) { const tones = (Array.isArray(l.tones) ? l.tones : []).filter(t => /^#[0-9a-f]{6}$/i.test(t)).slice(0, 5); if (tones.length < 2) throw bad('Pick at least two colours.'); return { id: /^own-[0-9a-f]{12}$/.test(id || '') ? id : 'own-' + randomBytes(6).toString('hex'), name: line(l.name, 30, 'The name', true), feel: line(l.feel, 80, 'How it feels'), type: line(l.type, 80, 'The fonts'), how: said(l.how, 3000, 'The rules'), tones, own: true } }
  put(l = {}) { const at = this.list.findIndex(x => x.id === l.id), next = this.clean(l, at >= 0 ? l.id : null); if (at >= 0) this.list[at] = next; else { if (this.list.length >= 40) throw bad('Remove a look first, there are already 40.'); this.list.unshift(next) } this.save(); return next }
  drop(id) { if (!this.list.some(l => l.id === id)) throw bad('That look is already gone.', 404); this.list = this.list.filter(l => l.id !== id); this.save() }
  /** The words for the agent, or nothing when no look was picked. */
  words(id) { if (!id) return ''; const l = this.list.find(l => l.id === id); if (!l) { const g = lookOf(id); if (!g) throw bad('That look is not there any more. Pick another one.'); return lookWords(g) } return lookWords({ ...l, feel: l.feel || 'their own', how: `Colours: ${l.tones.join(', ')}. ${l.type ? `Fonts: ${l.type}. ` : ''}${l.how}` }) }
}
