const root = document.querySelector('main'), nav = document.querySelector('nav')
const project = document.querySelector('#project'), count = document.querySelector('#count')
const previous = document.querySelector('#previous'), next = document.querySelector('#next')
let port, garden, office, projects, scene, kind, selected, current, active = false
const send = message => port.postMessage(message)
const go = id => { if (active && /^[0-9a-f]{16}$/.test(id) && current.boards.has(id)) send('open:' + id) }
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const media = window.matchMedia.bind(window)
// Both desktop views consult this query before moving a character.
window.matchMedia = query => query === '(prefers-reduced-motion: reduce)'
  ? (current?.reduce ? { matches: true } : motion) : media(query)
motion.onchange = () => scene?.view.wake?.()
document.oncontextmenu = e => e.preventDefault()

// Preserve the desktop plot coordinates and virtualized rows. Only change the
// spacing and camera scale. Pinching changes how many plots fit across.
function gardenLayout(v) {
  let columns
  v.arrange = () => {
    const w = root.clientWidth, h = root.clientHeight, n = v.plots.size
    if (!w || !h || !n) return
    const cols = v.cols = Math.min(n, Math.max(1, Math.floor(w / 112)), columns || Math.max(2, Math.round(w / 170)))
    const rows = Math.ceil(n / cols), width = Math.min(w / cols, 350)
    const fit = Math.min(rows, Math.max(1, Math.round(h / width)))
    const tall = v.tall = Math.min(width * .97 + 20, (h - 8) / fit)
    const pad = Math.max(4, (h - tall * rows) / 2)
    // The desktop renderer puts the ground at 60% of a row. Reserve the
    // caption first, then center the projected crown and base above it.
    const space = Math.max(30, tall - v.field.querySelector('.gd-n').offsetHeight - 4)
    const scale = v.per = Math.min(width / 2.25, space / 2.22)
    v.pad = pad + space / 2 + .52 * scale - tall * .6
    Object.assign(v.stage.cam, { yaw: 0, pitch: .64, fov: .035, far: h / scale / (2 * Math.tan(.035 / 2)) })
    v.canvas.style.height = h + 'px'
    Object.assign(v.field.style, {width: cols * width + 'px', height: rows * tall + 'px',
      gridTemplateColumns: 'repeat(' + cols + ',minmax(0,1fr))', gridAutoRows: tall + 'px',
      marginTop: -h + 'px', paddingBlock: pad + 'px'})
    for (const p of v.plots.values()) {
      const last = n % cols && p.i >= n - n % cols
      const offset = last ? (cols - n % cols) * width / 2 : 0
      p.node.style.left = offset + 'px'
      p.x = ((p.i % cols - (cols - 1) / 2) * width + offset) / scale
      p.row = Math.floor(p.i / cols)
      // Hover previews obscure both the plant and the next row on touch.
      p.node.onpointerenter = null
      p.node.onfocus = () => {}
    }
  }
  const gap = ([a,b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  let distance, initial
  v.box.ontouchstart = e => {
    if (e.touches.length === 2) { distance = gap(e.touches); initial = v.cols }
  }
  v.box.addEventListener('touchmove', e => {
    if (e.touches.length !== 2) return
    if (e.cancelable) e.preventDefault()
    const cols = Math.min(v.plots.size, Math.max(1, Math.min(Math.floor(root.clientWidth / 112),
      Math.round(initial * distance / gap(e.touches)))))
    if (cols === v.cols) return
    const y = (e.touches[0].clientY + e.touches[1].clientY) / 2
    const index = Math.floor((v.box.scrollTop + y - v.pad) / v.tall) * v.cols
    columns = cols
    v.arrange()
    v.box.scrollTop = v.pad + (Math.floor(index / cols) + .5) * v.tall - y
    v.wake()
  }, { passive:false })
}

function officeLayout(v) {
  // Dock the actual agent buttons beside/below the model. A fixed layout
  // stays legible even when seven people cross paths or the camera rotates.
  v.tags = () => {}
  v.back.textContent = 'Reset'
  v.home = () => {
    const cam = v.stage.cam, tall = v.canvas.clientHeight > v.canvas.clientWidth
    Object.assign(cam, { fov: .32, yaw: tall ? .27 : .51, pitch: tall ? .91 : v.canvas.clientHeight < 300 ? .40 : .59, at: [0,0,0] })
    v.fitted = v.stage.fit(v.spots, { l:8, r:8, t:8, b:8 })
    v.back.hidden = true
  }
  v.eye.observe(v.canvas)
  // Start the hit test at the head too, especially on the shortest phones.
  const pick = v.pick.bind(v)
  v.pick = e => {
    const rect = v.canvas.getBoundingClientRect()
    let best, distance = 22
    for (const room of v.rooms.values()) for (const p of room.people.values()) {
      if (!p.head) continue
      const [x,y] = v.stage.spot([p.head[0],p.head[1] - .34,p.head[2]])
      const d = Math.hypot(e.clientX - rect.left - x, e.clientY - rect.top - y)
      if (d < distance) { best = p; distance = d }
    }
    if (best) go(best.agent.board || best.agent.main)
    else pick(e)
  }
}

function adapt(v) {
  if (!v.stage || v.mobile) return // simple fallback, or already installed
  v.mobile = true
  // Keep stills sharp on high-density screens. Let the renderer economize
  // on software drawing when it has to animate.
  if (v.stage.software && (motion.matches || current.reduce)) v.stage.sharp = 2
  if (kind === 'garden') gardenLayout(v)
  else officeLayout(v)
  const frame = v.frame.bind(v)
  v.stage.rest = Math.max(v.stage.rest, 1000 / 30)
  v.frame = t => {
    if (!active || document.hidden) { v.going = false; return }
    v.until = 0
    v.hurry = 0
    frame(t)
  }
  v.arrange()
  v.wake()
}
// safely() replaces its view on GPU context loss.
new MutationObserver(() => { if (scene) adapt(scene.view) }).observe(root, { childList:true })

function show() {
  const { boards, list, dark } = current
  const b = kind === 'office' && list.find(item => item.id === selected) || null
  nav.hidden = !b || list.length === 1
  if (b) {
    project.textContent = b.title || 'New project'
    count.textContent = (list.indexOf(b) + 1) + ' / ' + list.length
  }
  const x = { b, list: b ? [b] : list, boards, dark, go, see: () => go(b?.id), tell() {} }
  if (scene) scene.update(x)
  else {
    root.className = kind
    scene = (kind === 'garden' ? garden : office).open(root, x)
    adapt(scene.view)
  }
}
function switchRoom(step) {
  const list = current.list, i = list.findIndex(b => b.id === selected)
  selected = list[(i + step + list.length) % list.length].id
  if (scene.view.back) scene.view.back.hidden = true
  show()
}
previous.onclick = () => switchRoom(-1)
next.onclick = () => switchRoom(1)
project.onclick = () => go(selected)

function receive(event) {
  try {
    const data = JSON.parse(event.data)
    active = data.active
    if (!active) {
      const v = scene?.view
      if (v?.stage) { cancelAnimationFrame(v.ask); v.going = false }
      return
    }
    if (kind !== data.kind) {
      scene?.close()
      scene = selected = null
      kind = data.kind
    }
    document.documentElement.classList.toggle('dark', data.dark)
    document.body.className = 'active'
    const boards = new Map(data.boards.map(b => [b.id,b]))
    const list = data.boards.filter(b => !b.helps && !b.archived)
    current = { boards, dark:data.dark, reduce:data.reduce,
      list: kind === 'office' ? projects(list, boards, list.length) : list }
    if (!list.some(b => b.id === selected)) selected = current.list[0]?.id
    show()
  } catch { send('failed') }
}

window.addEventListener('message', async e => {
  if (e.source && (e.source !== window || e.origin !== location.origin)) return
  if (port || e.data !== 'scene' || e.ports.length !== 1) return
  port = e.ports[0]
  try {
    garden = (await import('./views/garden.js')).default
    const module = await import('./views/office.js')
    office = module.default
    projects = module.projects
    port.onmessage = receive
    send('ready')
  } catch { send('failed') }
})
