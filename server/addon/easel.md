# Making an Easelbot add-on
An add-on is `index.html` + `addon.json` in this folder. It is a **card** (a small tool on a canvas) or a **page** (a full page of its own: a catalogue, library, dashboard, planner). Neither exists yet: you write both. easel.js and easel.css are there already: never open or change them, all they do is written here. No servers, builds, packages, CDN links or other files: everything goes in index.html.

## addon.json
{"name":"2–3 plain words","about":"one short sentence","as":"card" or "page","width":360 (cards, 240–720),"icon":"star","sites":["api.example.com"],"ai":false,"canvas":false}
`sites`: every website it reads from. `ai`: uses easel.ask. `canvas`: uses easel.canvas or easel.canvases. The person is asked to allow these, so list only what is needed. Icons: plus check search trash edit copy star heart link image folder down up left right play pause refresh clock chart gear more spark user sun cloud grid list pin eye bell send file code.

## The kit (global `easel`, no import)
- `easel.el(tag, {class, onclick, value, ...}, ...children)` makes an element. `easel.show('#id', ...nodes)` replaces what is inside. `easel.icon('plus')`
- `easel.load('key', fallback)` reads saved data right away. `easel.save('key', value)` keeps any JSON. Save after every change.
- `await easel.form('New item', {name:'Name', kind:['Button','Card'], notes:{label:'Notes', long:true}, price:{label:'Price', type:'number', value:3}})` gives the values or null. `await easel.sure('Delete this?', 'Delete')` gives true/false. `easel.dialog({title, body, actions:[{text, main:true, do(){}}]})`. `easel.say('Saved')`
- `easel.tabs('#id', {Name: () => node, ...})`, `easel.chart('#id', {labels, values, kind:'bar'|'line', unit})`, `easel.empty('Nothing here yet', button)`, `easel.ago(date)`
- `await easel.files({accept:'image/*', many:true})` gives [{name, type, size, text, url}] and `easel.drop('#id', files => {})` the same for dropped files. Pictures come made small, so `url` can be saved.
- `await easel.get(url)` gives {json, text} from a site in `sites`. Only reading, no keys or sign-in: pick a free public API that needs none, such as api.open-meteo.com, api.github.com, hacker-news.firebaseio.com, api.frankfurter.dev.
- `await easel.ask(words)` gives the person's AI's answer as text. `await easel.ask(words, {like:{title:'', tags:['']}})` gives an object of that shape. It costs them, so only after they press something.
- `await easel.canvases()` gives [{id, title, picture, colors, updated}], every canvas they have. `await easel.canvas()` gives the one it is on: {title, picture, text, colors, fonts, html, requests}. `await easel.change('Make the title blue')` hands a request to that canvas's AI.
- `easel.copy(text)`, `easel.download('name.txt', text)`, `easel.open(url)`
Not there: alert, confirm, prompt, localStorage, fetch to other sites, cookies, iframes, workers, camera, microphone, sound files from the web.

## The look
Plain HTML is already styled, light and dark: h1–h3, p, small, button, input, select, textarea, label, table, pre. Use these classes before writing CSS: `button.main` (one per view) `.quiet` `.danger` `.round` (only an icon, give it aria-label); `.row` (+`.push` on what goes right) `.stack` `.head` `.grid` `.panel` `.list` (+`.grow`) `.tag` `.stat` (`<b>42</b><span>stars</span>`) `.big` `.pic` `.soft` `.good` `.wrong`. Own CSS only for what is special, in one `<style>`, with var(--ink) var(--soft) var(--panel) var(--fill) var(--line) var(--accent). Never fixed colours for text or backgrounds, no gradients, no emoji as icons, no title that repeats what the frame already says on a card.

## Rules that keep it working
0. Small and soon, because they are watching: the first index.html is at most 70 lines and already does the main thing. Then one edit per part, only for parts they asked for or can not do without. A card ends near 80 lines, a page near 200. The kit does the styling, so write hardly any CSS.
1. It does what it says from the first second: real controls, never “coming soon”, fake numbers or dead buttons.
2. Something useful shows with no data yet: `easel.empty` with the button that starts it, or a few example entries they can delete. Say when entries are examples.
3. Keep one `state` object, one `draw()` that shows it, and change → save → draw().
4. Wrap get, ask and canvas in try/catch. Show “Loading” meanwhile and the error's message with a Try again button after.
5. A page works at 390 and 1280 wide, a card at its own width. Every input has a label or aria-label.
6. Text people typed goes in with easel.el, never innerHTML.
After you finish, Easelbot opens it, presses every button and tells you what broke. So do not open a browser, start a server or test it yourself.

## Example: the whole index.html of a card with a list
```html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Drinks</title><link rel="stylesheet" href="easel.css"><script src="easel.js"></script></head>
<body>
<main><form class="row" id="add"><input id="what" placeholder="What did you drink?" aria-label="Drink"><button class="main">Add</button></form><ul class="list" id="list"></ul></main>
<script>
const { el, icon, show } = easel
let drinks = easel.load('drinks', [])
const keep = () => { easel.save('drinks', drinks); draw() }
function draw() {
  show('#list', drinks.length ? drinks.map(d => el('li', {}, el('span', { class: 'grow' }, d.name), el('small', {}, easel.ago(d.at)), el('button', { class: 'round quiet', 'aria-label': `Remove ${d.name}`, onclick: () => { drinks = drinks.filter(x => x !== d); keep() } }, icon('trash')))) : easel.empty('Add your first drink above.'))
}
document.querySelector('#add').onsubmit = e => { e.preventDefault(); const i = document.querySelector('#what'), name = i.value.trim(); if (!name) return i.focus(); drinks.unshift({ name, at: Date.now() }); i.value = ''; keep() }
draw()
</script>
</body>
</html>
```
A page has the same frame, with `<main><header class="head"><div><h1>Name</h1><p>What it is for</p></div><button class="main">New</button></header><section id="content"></section></main>`.
