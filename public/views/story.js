import { castOf } from '../views.js'
import { face } from '../face.js'
import { tell, neat } from '../plain.js'
import { momentsOf, doings, sheetIn } from '../now.js'
import { el, icon } from '../kit.js'

export const duration = n => Math.max(20000, Math.min(60000, n * 2400))

const short = t => !t || t.length <= 150 ? t : t.slice(0, 150).replace(/\s+\S*$/, '') + '…'
export function storyOf({ b, boards }) {
  const cast = castOf(b, boards)
  let picture = null, paper = null, chapter = ''
  return momentsOf(b, boards).map(m => {
    if (m.kind === 'ask') chapter = m.title
    if (m.shot) picture = { shot: m.shot, page: m.kind === 'result' || m.card?.kind === 'page', name: m.title }
    const sheet = sheetIn(m.card, b.dir); if (m.shot) paper = null; else if (sheet) paper = sheet
    const words = m.card && tell(m.card, b.dir)
    if (words) m.title = neat(m.busy ? words.doing : words.say)
    const sentence = m.kind === 'ask' ? (m.by === 'You' ? 'You asked' : m.by + ' asked') + ' “' + m.title + '”'
      : short(m.title) || doings[m.kind] || 'Work continued'
    return { actor: m.by ? null : cast(m.who,m.turn), chapter, sentence, picture: paper ? null : picture, paper, shot: m.shot, ask: m.kind === 'ask' }
  })
}

// Sample across the whole story, giving each request its first picture.
export function chapters(steps) {
  const points = []
  let pending
  steps.forEach((s, i) => {
    if (s.ask) pending = i
    if (!s.shot) return
    points.push({ index: pending ?? i, shot: s.shot, name: s.chapter || s.sentence })
    pending = undefined
  })
  if (points.length <= 12) return points
  return Array.from({ length: 12 }, (_, i) => points[Math.round(i * (points.length - 1) / 11)])
}

const source = shot => '/shots/' + encodeURIComponent(shot) + '.png'
const button = (name, glyph, onclick) => el('button', { title: name, 'aria-label': name, onclick }, icon(glyph))

export default {
  id: 'story', name: 'Story', hint: 'Watch how it was made, like a film', icon: 'play', scope: 'one',
  open(root, x) {
    let steps = [], latest, signature, board, index, elapsed, started, timer, watching = false, playing = false
    const missing = el('span'), image = el('img', { hidden: true, onerror: () => {
      image.hidden = true
      missing.hidden = false
      missing.textContent = 'Picture unavailable'
    } })
    const frame = el('div', { class: 'screen' }, missing, image)
    const author = el('div', {class:'author'})
    const title = el('div', { class: 'chapter' }), sentence = el('div', { class: 'sentence' })
    const previous = button('Previous step', 'left', () => seek(index - 1))
    const next = button('Next step', 'right', () => seek(index + 1))
    const play = el('button', { class: 'play', onclick: toggle })
    const fresh = el('button', { onclick: load, hidden: true }, 'Show new steps')
    const position = el('span'), strip = el('div', { class: 'strip' })
    const slider = el('input', { type: 'range', min: 0, 'aria-label': 'Story step', oninput: e => seek(+e.target.value) })
    const controls = el('div', { class: 'controls' }, previous, play, next, position, fresh)
    const player = el('div', { class: 'film' }, frame, el('div', { class: 'caption' }, el('div',{class:'context'},author,title), sentence), controls, slider, strip)
    root.append(el('div', { class: 'theater' }, player))

    function show() {
      const s = steps[index]
      const name = playing ? 'Pause' : !watching || elapsed >= duration(steps.length) ? 'Play from the start' : 'Play'
      if (play.textContent !== name) play.replaceChildren(playing ? el('span', { class: 'pause', 'aria-hidden': 'true' }) : icon('play'), name)
      previous.disabled = index <= 0
      next.disabled = index >= steps.length - 1
      slider.value = index
      position.textContent = (index + 1) + ' / ' + steps.length
      title.textContent = s?.ask ? '' : s?.chapter || ''
      title.title = title.textContent
      author.hidden = !s?.actor
      if (s?.actor && author.identity !== JSON.stringify(s.actor)) {
        author.identity = JSON.stringify(s.actor)
        author.title = s.actor.name
        author.replaceChildren(face(s.actor,26,'done'), el('b',{},s.actor.name))
      }
      sentence.textContent = s?.sentence || ''
      sentence.scrollTop = 0
      if (image.getAttribute('src') !== (s?.picture ? source(s.picture.shot) : null)) {
        if (s?.picture) image.src = source(s.picture.shot)
        else image.removeAttribute('src')
        image.hidden = !s?.picture
        missing.hidden = !!s?.picture
      }
      image.alt = s?.picture?.name || ''
      image.classList.toggle('page', !!s?.picture?.page)
      missing.classList.toggle('sheet', !!s?.paper)
      if (s?.paper) missing.title = s.paper.name
      if (!s?.picture) missing.textContent = s?.paper ? s.paper.text : steps.length ? 'This is where it starts' : 'No steps yet'
      let current
      for (const item of strip.children) {
        item.removeAttribute('aria-current')
        if (+item.value <= index) current = item
      }
      if (current) {
        current.setAttribute('aria-current', 'step')
        if (current.offsetLeft < strip.scrollLeft || current.offsetLeft + current.offsetWidth > strip.scrollLeft + strip.clientWidth)
          strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2
      }
    }
    function pause() {
      clearTimeout(timer)
      if (playing) elapsed = performance.now() - started
      playing = false
    }
    function seek(i) {
      if (!steps[i]) return
      pause()
      watching = true
      index = i
      elapsed = i * duration(steps.length) / steps.length
      show()
    }
    // Schedule only the next boundary. Late callbacks catch up without adding drift.
    function tick() {
      const total = duration(steps.length), interval = total / steps.length
      elapsed = performance.now() - started
      index = Math.min(steps.length - 1, Math.floor(elapsed / interval))
      if (elapsed >= total) playing = false
      else timer = setTimeout(tick, Math.ceil((index + 1) * interval - elapsed))
      show()
    }
    function toggle() {
      if (!steps.length) return
      if (playing) { pause(); show(); return }
      if (!watching || elapsed >= duration(steps.length)) elapsed = 0
      watching = playing = true
      started = performance.now() - elapsed
      tick()
    }
    function load() {
      pause()
      steps = latest
      watching = false
      elapsed = 0
      if (document.activeElement === fresh) play.focus()
      fresh.hidden = true
      index = steps.findLastIndex(s => s.shot)
      if (index < 0) index = Math.max(0, steps.length - 1)
      slider.max = Math.max(0, steps.length - 1)
      player.classList.toggle('empty', !steps.length)
      controls.hidden = slider.hidden = !steps.length
      const points = chapters(steps)
      points.forEach((c,i) => {
        let node = strip.children[i]
        if (!node) {
          node = el('button', {onclick: () => seek(+node.value)})
          strip.append(node)
        }
        node.title = c.name
        node.setAttribute('aria-label',c.name)
        node.value = String(c.index)
        if (node.shot !== c.shot) {
          node.shot = c.shot
          node.replaceChildren(el('img', {src: source(c.shot),alt:'',onerror:e=>e.target.replaceWith(icon('image'))}))
        }
      })
      while (strip.children.length > points.length) strip.lastChild.remove()
      strip.hidden = !strip.children.length
      show()
    }
    function update(value) {
      x = value
      const candidate = storyOf(x), key = JSON.stringify(candidate)
      if (board === x.b.id && signature === key) return
      signature = key
      latest = candidate
      if (watching && candidate.length && board === x.b.id) fresh.hidden = JSON.stringify(steps) === key
      else load()
      board = x.b.id
    }
    function keys(e) {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || !steps.length) return
      if (!(e.target instanceof Element)) return
      if (!root.contains(e.target) && e.target !== root.parentNode && e.target !== document.body) return
      if (e.target.isContentEditable || e.target.matches('textarea, input:not([type=range]), select')) return
      if (e.key === 'Escape' && playing) { e.stopPropagation(); pause(); show() }
      else if (e.key === ' ') {
        if (e.target.closest('button') && !play.contains(e.target)) return
        if (!e.repeat) toggle()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') seek(index + (e.key === 'ArrowRight' ? 1 : -1))
      else return
      e.preventDefault()
    }
    function visibility() { if (document.hidden && playing) { pause(); show() } }
    update(x)
    document.addEventListener('keydown', keys, true)
    document.addEventListener('visibilitychange', visibility)
    return { update, close() {
      pause()
      document.removeEventListener('keydown', keys, true)
      document.removeEventListener('visibilitychange', visibility)
    } }
  }
}
