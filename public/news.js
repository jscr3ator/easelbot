// What a large new version brings, told once and never again. The server remembers it, so another window or browser does not tell it a second time.
import { el, icon } from './kit.js'
const still = matchMedia('(prefers-reduced-motion:reduce)')
/** `open` starts the new part once the card is gone. */
export function tellNews({ version, open }) {
  const film = el('video', { src: '/news.mp4', poster: '/news.webp', muted: true, loop: true, playsInline: true, width: 1280, height: 720, 'aria-hidden': 'true' }); film.muted = true
  film.addEventListener('error', () => { if (film.hasAttribute('src')) { film.removeAttribute('src'); film.load() } }) // a clip that cannot be played leaves its picture
  let after; const box = el('dialog', { id: 'news', tabindex: -1, autofocus: true, 'aria-labelledby': 'news-t', onclose: () => { box.remove(); after?.() } },
    el('div', { class: 'nw-film' }, film),
    el('div', { class: 'nw-b' }, el('small', {}, `New in Easelbot ${version.replace(/\.0$/, '')}`), el('h2', { id: 'news-t' }, 'Meet Askbot'), el('p', {}, 'The other side of Easelbot. Ask about anything, and it shows you the answer.'),
      el('ul', {}, ...[['Answers you can use', 'Moving drawings, maps, charts and sliders.'], ['Whole books', 'Add a PDF of any size. It tells you the page.'], ['Help with studying', 'Turn an answer into flashcards or a quiz.']].map(([a, b]) => el('li', {}, el('b', {}, a), el('span', {}, b)))),
      el('div', { class: 'acts' }, el('button', { type: 'button', class: 'btn main', onclick: () => { after = open; box.close() } }, 'Try Askbot'), el('a', { href: `https://easelbot.com/updates#${version}`, target: '_blank', rel: 'noopener' }, 'Everything that’s new'))),
    el('button', { type: 'button', class: 'ic', 'aria-label': 'Close', title: 'Close', onclick: () => box.close() }, icon('x')))
  let down; box.addEventListener('pointerdown', e => { down = e.target === box }); box.addEventListener('click', e => { if (down && e.target === box) box.close() })
  document.body.append(box); box.showModal(); box.focus(); if (!still.matches) film.play().catch(() => {}) // without motion the picture says the same
}
