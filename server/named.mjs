// Finds the AI someone means by the words they use for it: “Claude Opus 5.6”, “codex”, “DeepSeek Flash”.
// A version that was said is never swapped for another one. If it is not here, the closest ones are named instead.
const filler = new Set(['the', 'a', 'an', 'model', 'ai', 'cli', 'agent', 'please', 'latest', 'newest', 'by', 'from', 'via', 'using', 'with', 'my', 'v'])
/** How fast or how hard to think is not part of a name, unless a model is really called that. */
const manner = new Set(['fast', 'low', 'medium', 'high', 'max', 'thinking', 'reasoning', 'effort', 'mode', 'plan'])
/** Words and versions. “5-6” in an id and “5.6” in a sentence are the same version, a date is none. */
export const wordsOf = text => String(text ?? '').toLowerCase().replace(/['’]s\b/g, '').replace(/[-_.@]?\b20\d{6}\b/g, ' ').replace(/(?<![\d.])(\d{1,2})[-_](\d{1,2})(?![\d.a-z])/g, '$1.$2').match(/[a-z]+|\d+(?:\.\d+)*/g) || []
const isNumber = w => /^\d/.test(w), hits = (want, have) => want.every(w => have.some(h => isNumber(w) ? h === w : h === w || (w.length > 2 && h.includes(w))))
/** An account of its own comes first, a program that passes requests on to others comes last. */
const rank = m => /^(claude-code|codex-cli)$/.test(m.providerID) ? 0 : m.providerID.startsWith('acp-') ? 2 : 1
/** { hit, near }: the model that was meant, or the closest ones when that exact one is not there. */
export function findModel(name, models) {
  const want = wordsOf(name).filter(w => !filler.has(w)), all = models.map((m, i) => ({ m, i, have: [...new Set(wordsOf(`${m.providerID} ${m.id} ${m.name || ''}`))] })), order = l => l.sort((a, b) => rank(a.m) - rank(b.m) || a.have.length - b.have.length || a.i - b.i).map(x => x.m)
  if (!want.length) return { hit: null, near: [] }
  for (const w of [want, want.filter(x => !manner.has(x))]) { const l = w.length ? order(all.filter(x => hits(w, x.have))) : []; if (l.length) return { hit: l[0], near: [], direct: rank(l[0]) < 2 } }
  const plain = want.filter(w => !isNumber(w) && !manner.has(w)), near = plain.length ? all.filter(x => hits(plain, x.have)) : []
  return { hit: null, near: [...new Map(order(near.length ? near : all.filter(x => plain.some(w => hits([w], x.have)))).map(m => [m.name || m.id, m])).values()].slice(0, 4) }
}
/** The exact Claude someone named, when Claude Code itself does not list it: { family, id, name }. */
export function claudeNamed(name) {
  const w = wordsOf(name), family = w.find(x => ['opus', 'sonnet', 'haiku', 'fable'].includes(x)), v = w.find(x => /^\d{1,2}(\.\d{1,2})?$/.test(x)); if (!family || !v) return null
  if (w.some(x => !['claude', 'code', 'anthropic', family, v].includes(x) && !filler.has(x) && !manner.has(x))) return null // another way in was named too, such as Hermes
  return { family, id: `claude-${family}-${v.replace('.', '-')}`, name: `Claude ${family[0].toUpperCase() + family.slice(1)} ${v}` }
}
/** Did they ask to hand work to someone else? People type fast, so “delegeate” counts. */
export const delegates = text => /\bdel[ei]g\w*|\bsub-?agents?\b|\bhand (it|this|that|them)( off| over)? to\b/i.test(String(text || ''))
export const delegateRequest = '\n\n(To delegate, call easelbot_team, one part is fine. If they named an AI, pass it in ai. Not your own sub-agents.)'
