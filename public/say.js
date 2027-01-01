// What someone says in Talk, turned into steps. Everything here happens at once, without any AI.
const tld = '(?:com|dev|org|net|io|app|ai|co|me|xyz|sh|so|gg|tv|uk|de|fr|nl|eu|us|ca|tech|design|site|page|studio|shop|store|blog|info|edu|gov|cloud|run|art|fm|to|in|jp)'
const nth = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ninth: 9, ten: 10, tenth: 10 }
const filler = /^(?:(?:ok(?:ay)?|so|um+|uh+|hey|hi|well|alright|right|now|yeah|yes|oh|please|just|like|basically|then|and|wait|whoa|actually|hmm+|i need you to|easelbot|hey easelbot|can you|could you|can we|let'?s|let us|i want you to|i want to|i'd like to|go ahead and)[\s,.!]+)+/i
const trail = /(?:[\s,.!?]+(?:please|thanks|thank you|for me|now|real quick|quickly))*[\s,.!?]*$/i
/** Sounds people make while they think. They are not a request. */
export const noise = t => /^[\s.,!?]*(?:(?:um+|uh+|hm+|m+(?:-?h+m+)?|mhm|ah+|oh|yeah|yep|ok(?:ay)?|right|so|and|the|a|you|thank you|thanks|bye|hello|hey|hi|cool|nice|great|perfect|awesome|wow|good|love it|looks good|sounds good|got it|testing|i see|never)[\s.,!?]*){0,3}$/i.test(t)
export const clean = t => String(t).trim().replace(filler, '').replace(trail, '').trim()
const flat = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** An address as people say it: "maplecafe dot dev", "maple cafe.dev", "github.com slash easelbot". */
export function address(t) {
  const s = t.toLowerCase().replace(/\s+dot\s+/g, '.').replace(/\s+slash\s+/g, '/').replace(/^(?:https?:\/\/)?(?:the\s+)?(?:(?:web)?site\s+|page\s+)?/, '').replace(/[.,!?]+$/, '')
  const m = s.match(new RegExp(`^((?:[a-z0-9-]+[ .])*[a-z0-9-]+)\\s*\\.\\s*(${tld})((?:/[\\w~.%-]*)*)$`)); if (!m || m[1].split(' ').length > 4) return null
  return 'https://' + m[1].replace(/ /g, '') + '.' + m[2] + m[3]
}
/** The canvas someone means: its number on the wall, or enough of its name. */
export function canvasIn(t, boards = []) {
  const s = flat(t).replace(/^(?:my|the|canvas|project|number)\s+/g, '').replace(/^(?:the|canvas|project|number)\s+/, '').replace(/\s+(?:one|canvas|project)$/, ''), n = nth[s] || (/^\d{1,3}$/.test(s) && +s)
  if (s === 'last') return boards.length; if (n) return n <= boards.length ? n : 0
  const words = s.split(' ').filter(w => w.length > 1); if (!words.length) return 0; let best = 0, top = 0, twice = false
  boards.forEach((b, i) => { const name = flat(b), its = name.split(' '), hit = words.filter(w => its.some(x => x === w || (w.length > 3 && x.startsWith(w)))).length / words.length, v = name === s ? 2 : hit; if (v > top) { top = v; best = i + 1; twice = false } else if (v === top) twice = true })
  return top >= .66 && !twice ? best : 0
}
const works = /^(?:make|change|add|build|redesign|re-design|fix|create|write|turn|remove|delete|center|centre|move|put|rename|replace|swap|update|use|give|clean|improve|design|try|do|work on|start|set|finish|test|check|explain|why|what|how|where|is|are|does|find|look into|research|convert|translate|increase|decrease|align|animate|hide|undo the|get rid)\b/i
/** One command, or null when it is not one. */
export function command(words, at = {}) {
  const raw = clean(words).replace(/^(?:make|let|have|get|tell|get)\s+(?:it|that|this|me|the (?:view|screen|page|canvas))\s+(?:to\s+)?(?=(?:go|scroll|zoom|show|stop|open|visit|undo|pan)\b)/i, ''), s = raw.toLowerCase().replace(/[.!?,]+$/, ''), is = r => r.test(s); let m
  if (!s) return null
  if (is(/^(?:never ?mind|forget (?:it|that)|cancel(?: that)?|no|nah|nope|no no|no wait)$/)) return { a: 'nevermind' }
  if (is(/^(?:stop listening|mute|(?:turn )?(?:the )?mic(?:rophone)? off|turn off the mic(?:rophone)?|go to sleep)$/)) return { a: 'mute' }
  if (is(/^(?:stop|halt|pause|stop (?:it|that|working|the agent|everything))$/)) return { a: 'stop' }
  if (is(/^(?:undo(?: (?:it|that|this|the last (?:one|change|thing)))?|take (?:it|that) back|put it back(?: how it was)?)$/)) return { a: 'undo' }
  if (is(/^(?:redo(?: (?:it|that))?|bring (?:it|that) back)$/)) return { a: 'redo' }
  if (!at.home) {
    if (is(/^(?:what (?:stage|step|part) (?:is it|are you|are we) (?:on|at)|how(?:'s| is) (?:it|that|this) (?:going|coming(?: along)?|looking)|what(?:'s| is| are)? (?:it|you|the agent) (?:doing|working on|up to)|(?:is it|are you|is that) (?:done|finished|ready|still (?:working|going))|how (?:far|long)(?: .{0,24})?|what'?s the (?:status|progress)|status|progress)(?: (?:yet|on right|right|at|there))*$/)) return { a: 'status' }
    if (m = s.match(/^(?:go|scroll|take me|jump|move|get)(?: back)?(?: all the way)?(?: back)? to the (?:very )?(top|bottom|end|start)(?: of (?:the|this|my) (?:page|site|website|design))?$/)) { const way = /top|start/.test(m[1]) ? 'top' : 'bottom'; return at.site ? { a: 'scroll', way } : { a: 'show', what: way } }
    if (is(/^close (?:the |this |that )?(?:menu|pop ?up|list|dialog)$/)) return { a: 'shut' }
    if (is(/^(?:what did (?:you|it|the agent) (?:just )?(?:do|change|say|make)|what(?:'s| has| is)? (?:just )?changed)$/)) return { a: 'said' }
    if (is(/^(?:help|what can (?:you do|i say|i do)|how does this work|what do i (?:say|do))$/)) return { a: 'help' }
    if (!at.site && is(/^(?:(?:go|take me|bring me|get|make it go) )?back to (?:the |my )?(?:web)?(?:site|page|design|app)$|^(?:go to|take me to|show me) (?:the |my )?(?:web)?(?:site|page|design|app)$/)) return { a: 'show', what: 'latest' }
    if (!at.site && (m = s.match(/^(?:keep |go |scroll |keep scrolling )(?:the (?:page|canvas) )?(?:back )?(?:to the |all the way )?(down|up|left|right)(?: (?:a )?(?:bit|little|more|some more|lot)(?: (?:bit|more))?)?$/))) return { a: 'show', what: m[1] }
    if (!at.site && is(/^(?:keep (?:going|scrolling))$/)) return { a: 'show', what: 'down' }
    if (m = s.match(/^(?:move|go|pan|slide|shift|scroll|take|bring|switch)(?: (?:it|me|us|that|over))? to the (left|right)(?:[- ]?hand)? (?:view|side of the canvas)$/)) return { a: 'show', what: m[1] }
    if (is(/^(?:(?:can|do|did|could) you |you )?(?:see|notice|get) (?:it|that|this|my (?:circle|cursor|mouse|drawing)|what i (?:circled|drew|marked|highlighted)|where (?:i'?m pointing|my (?:cursor|mouse) is))(?: there)?$|^(?:what am i pointing (?:at|to)|what did i (?:just )?(?:circle|mark|draw)|where(?:'s| is) my (?:cursor|mouse|circle))$/)) return { a: 'see' }
    if (is(/^(?:clear|remove|delete|erase|forget|drop) (?:my|the|that) (?:circle|drawing|mark|highlight|red (?:circle|line))$/)) return { a: 'unmark' }
    if (m = raw.match(/^(?:(?:no+|nope|sorry)[\s,.]+)*(?:wrong (?:spot|one|part|place|thing|button|text)|not (?:that|this)(?: one| part| spot| thing)?|that'?s (?:not (?:it|that|right|the one|what i meant)|wrong|the wrong (?:one|spot|part|thing))|(?:no[\s,.]+)?i meant?)\b[\s,.!]*(.*)$/i)) return { a: 'wrong', what: m[1].replace(/^(?:(?:wrong (?:spot|one|part|place|thing)|no|i meant?|like|the the)\b[\s,.!]*)+/i, '') }
    if (m = s.match(/^(?:make|get|set) (?:the |my |this )?(?:view|canvas|zoom|screen|picture)(?: (?:a )?(?:bit|little|lot|much|way))? (smaller|bigger|larger|wider|closer)$/)) return { a: 'show', what: /smaller|wider/.test(m[1]) ? 'away' : 'closer' }
    if (m = s.match(/^(?:move|go|pan|slide|look)(?: the (?:view|canvas))?(?: (?:a )?(?:bit|little))?(?: to the)? (left|right|up|down)(?: (?:a )?(?:bit|little|more)(?: more)?)?$/)) if (!at.site || /left|right/.test(m[1])) return { a: 'show', what: m[1] }
  }
  if (is(/^(?:go |take me |back )?(?:back )?(?:to )?(?:home|(?:all |the |my |all my |all the )canvases)$/) || is(/^(?:show|see)(?: me)? (?:all )?(?:my |the )?canvases$/)) return { a: 'home' }
  if (is(/^(?:make |start |open |create |begin )?(?:a |an )?(?:new|empty|blank|fresh)(?: empty| blank| new)? (?:canvas|project|one)$/)) return { a: 'new' }
  if (at.home && (m = s.match(/^(?:show )?(?:me )?(?:the )?(next|previous|left|right)(?: one)?$/))) return { a: 'turn', by: /next|right/.test(m[1]) ? 1 : -1 }
  if (m = raw.match(/^(?:visit|open(?: up)?|go(?: over)? to|navigate to|check out|pull up|bring up|load|show me|take me to|look at|head to)\s+(.+)$/i)) {
    const url = address(m[1]); if (url) return { a: 'visit', url }
    if (!at.site || at.home) { const n = canvasIn(m[1], at.boards); if (n && (at.home || /canvas|project/i.test(m[1]))) return { a: 'open', n } }
  }
  if (!at.home) {
    if (is(/^zoom (?:all the way )?out all the way$|^(?:zoom all the way out|show(?: me)? (?:everything|all of it|the whole (?:thing|canvas))|fit(?: everything)?|see everything)$/)) return { a: 'show', what: 'all' }
    if (m = s.match(/^(?:zoom |move |go |get )(in|closer|out|further out|back out)(?: (?:a )?(?:bit|little)(?: bit)?)?$/)) return { a: 'show', what: /in|closer/.test(m[1]) ? 'closer' : 'away' }
    if (is(/^(?:go to|show(?: me)?|back to|take me to|follow) (?:the )?(?:latest|newest|result|last one|agent|what it'?s doing|progress|work)$/)) return { a: 'show', what: 'latest' }
    if (at.site && is(/^(?:go to|show(?: me)?|back to|take me to|look at) (?:the |that )?(?:web)?(?:site|page|browser)$/)) return { a: 'show', what: 'site' }
    if (at.site && is(/^(?:close|hide|get rid of) (?:the |that |this )?(?:web)?(?:site|page|browser|window)$/)) return { a: 'close' }
    if (at.site && (m = s.match(/^(?:keep |go |scroll |keep scrolling |move |page )(?:scrolling )?(?:back )?(?:to the |all the way )?(down|up|top|bottom)(?: (?:a )?(?:bit|little|more|some more)(?: (?:bit|more))?)?$/))) return { a: 'scroll', way: m[1] === 'down' && /all the way/.test(s) ? 'bottom' : m[1] === 'up' && /all the way/.test(s) ? 'top' : m[1] }
    if (at.site && is(/^(?:keep (?:going|scrolling)|more|further)$/)) return { a: 'scroll', way: 'down' }
    if (at.site && is(/^(?:go |click )?back(?: a page)?$/)) return { a: 'back' }
    if (at.site && (m = raw.match(/^(?:click|press|tap|hit|push|select|choose)(?: on)?\s+(?:the\s+)?(.+?)(?:\s+(?:button|link|tab|menu|icon))?[.!?]*$/i))) return { a: 'click', name: m[1] }
    if (is(/^go back$/)) return { a: 'home' }
    if (m = raw.match(/^(?:circle|highlight|mark|outline|point (?:at|to|out)|find|where(?:'s| is| are)|show me|look at|zoom (?:in )?(?:on|to|into)|zoom in on|move (?:your (?:cursor|mouse) )?(?:to|over to)|put your (?:cursor|mouse) on)\s+((?:the|my|that|this|where|both)\b.+)$/i)) return { a: 'point', what: m[1].replace(/[.!?,]+$/, '') }
    if (!at.site && (m = raw.match(/^(?:go|take me|bring me|scroll|jump|move)(?: (?:up|down|over|back))? to\s+((?:the|my|that)\b.+)$/i))) return { a: 'point', what: m[1].replace(/[.!?,]+$/, '') }
  }
  return null
}
const surely = /^(?:make|change|add|build|redesign|re-design|fix|create|write|remove|delete|center|centre|rename|replace|swap|update|improve|design|convert|translate|increase|decrease|align|animate|explain|research|turn (?:the|this|that|it) .+ into)\b/i
/** Whether this asks for work beyond doubt. Everything else gets a second look before an agent starts. */
const complains = /\b(?:looks?|feels?|seems?) (?:so |really |very |kind of |kinda |a bit |too )?(?:ugly|bad|off|weird|wrong|cheap|boring|messy|awful|terrible|broken)\b|\bis (?:broken|ugly|wrong|off)\b/i
export const isSure = t => surely.test(clean(t)) || complains.test(t)
/** Whether this asks for work rather than for moving around. */
export const isWork = t => works.test(clean(t))
/** Everything in one breath: commands first, and whatever is left is a request for the agent, in their own words. Null when only an AI can tell. */
export function steps(words, at = {}) {
  const whole = command(words, at), cut_ = whole?.a === 'point' && /\s(?:and|then)\s/i.test(whole.what); if (whole && !cut_) return [whole]; if (!at.home && !cut_ && (atCursor(words) || atCircle(words))) return [{ a: 'ask', text: clean(words) }]
  const parts = [], cut = /[,.;]*\s+(?:and then|then|and also|and after that|and|after that)\s+|[.;!?]\s+/gi; let from = 0, m; while ((m = cut.exec(words))) { parts.push([from, words.slice(from, m.index)]); from = m.index + m[0].length } parts.push([from, words.slice(from)])
  const out = []
  for (const [start, part] of parts) {
    if (noise(part)) continue; const c = command(part, { ...at, ...(out.some(x => x.a === 'visit') && { site: true, home: false }), ...(out.some(x => ['open', 'new'].includes(x.a)) && { home: false }) }); if (c) { out.push(c); continue }
    const rest = clean(words.slice(start)), l = out.at(-1); if (l?.a === 'point' && !isWork(rest)) { l.what += ' and ' + rest; return out } return (at.home ? out.length || isWork(rest) : isSure(rest) || (out.length > 0 && isWork(rest))) ? [...out, { a: 'ask', text: rest }] : null
  }
  return out.length ? out : null
}

/** They mean what is under their mouse, or what they drew around. */
export const atCursor = t => /\b(?:my|the) (?:cursor|mouse|pointer)\b|\bi'?m (?:pointing|hovering)|\bwhere i(?:'m| am)? point/i.test(t)
export const atCircle = t => /\b(?:i|i've|i have)(?: just)? (?:circled|highlighted|marked|drew|outlined|selected)\b|\bmy (?:circle|drawing|highlight)\b|\b(?:in|inside) the circle\b/i.test(t)
/** The whole page or project, so no single part of it. */
export const isWhole = t => /\b(?:this|the|my|that|whole|entire|every)\s+(?:whole |entire |full )?(?:web ?)?(?:site|page|app|design|project|canvas|layout|theme|everything)\b|\b(?:whole|entire) thing\b|\b(?:everything|dark mode|light mode|redesign|new (?:page|section|canvas|app|site))\b/i.test(t) && !/\b(?:on|of|in|at|from) (?:this|the|my|that)(?: whole| entire)? (?:web ?)?(?:site|page|app|project|canvas)\b/i.test(t)
const besides = /\b(?:near|next to|beside|under|underneath|below|above|over|between|after|before|behind|around|left of|right of|not|except|other|both|all|every)\b/i
/** Which of several they pick: "two", "the first one", "the last one". 0 for none of them, null when it is something else. */
export function pickOf(t, n) { const s = flat(clean(t)).replace(/^(?:the|number|option)\s+/, '').replace(/^(?:the|number)\s+/, '').replace(/\s+one$/, ''); if (/^(?:neither|none|no|none of them|cancel)$/.test(s)) return 0; const v = s === 'last' ? n : s === 'left' ? 1 : s === 'right' ? n : nth[s] || (/^\d$/.test(s) ? +s : { to: 2, too: 2, won: 1, tree: 3 }[s]); return v && v <= n ? v : null }

const kinds = [[/\b(?:title|heading|headline|big text)\b/, ['h1', 'h2']], [/\b(?:button|buttons|cta)\b/, ['button', 'a', 'input']], [/\b(?:image|picture|photo|logo|icon)\b/, ['img', 'svg', 'video']], [/\b(?:link|links)\b/, ['a']], [/\b(?:nav|navigation|menu|header|top bar)\b/, ['nav', 'header']], [/\b(?:footer|bottom bar)\b/, ['footer']], [/\b(?:text|paragraph|sentence|subtitle)\b/, ['p', 'h2', 'h3']], [/\b(?:search|input|field|box|form)\b/, ['input', 'textarea', 'form']], [/\b(?:card|cards|section)\b/, ['section', 'article', 'li']]]
/** The kinds of things these words name, best first. */
export const wanted = t => { const s = ' ' + flat(t) + ' '; return kinds.filter(([r]) => r.test(s)).flatMap(([, l]) => l) }
/** Which part of a page the words are about. `sure` only when its own words were said and nothing else fits, so a guess never gets circled. */
export function partOf(words, parts) {
  const s = ' ' + flat(words).replace(/ (?:to|into|say|says|saying|with) .*$/, m => /^ (?:to|into) (?:the|be)\b/.test(m) ? m : ' ') + ' ', wants = wanted(words), all = []
  for (const p of parts) { const name = flat(p.text), many = name.split(' ').length > 1, k = wants.indexOf(p.tag), said = name.length > 2 && name.length <= 60 && s.includes(' ' + name + ' ') && (many || k >= 0) ? 4 + Math.min(3, name.length / 10) : 0, v = said + (k < 0 ? 0 : 2); if (v) all.push([v, p]) }
  all.sort((a, b) => b[0] - a[0]); const [best, next] = all; if (!best) return null; const same = next && next[0] > best[0] - .5
  return { part: best[1], sure: !same && !besides.test(words) && (best[0] >= 4 || (/^(?:h1|nav|header|footer)$/.test(best[1].tag) && wants.length > 0 && !all.some(([, p]) => p !== best[1] && p.tag === best[1].tag))) }
}
/** One of the app's own buttons, when its name was said. */
export function buttonIn(words, names = []) {
  const tidy = t => flat(t).replace(/^(?:.* )?(?:menu|options|more options)$/, 'more').replace(/^(?:click|press|tap|hit|push|select|choose|open|show|turn on|go to)(?: on)? /, '').replace(/^(?:me )?(?:the |on )?/, '').replace(/^(?:i m |im |we re |all |it s |ok )(?=done$)/, '').replace(/^(?:finish|finished|exit)$/, 'done').replace(/ (?:button|menu|thing|icon)$/, ''), all = names.map(flat), s = flat(clean(words)), i = all.indexOf(s); return i >= 0 ? i : all.findIndex(n => n && tidy(n) === tidy(s))
}
/** Do the words point at something on the page at all? */
/** Could the words be about one thing on the screen? “The date”, “my logo”, but not “add a page”. */
export const names = t => /\b(?:the|my|your|its|that|this|these|those|both|all)\s+\p{L}/iu.test(t) && t.split(/\s+/).length <= 45
export const pointsAt = t => kinds.some(([r]) => r.test(' ' + flat(t) + ' '))
export const thisOne = t => /\b(?:this|that|these|those|here|there)\b(?! (?:is|was|makes?|looks?|feels?|should be) )/i.test(t)
export const saysIt = t => /\b(?:it|its|that|this|them)\b/i.test(t)
