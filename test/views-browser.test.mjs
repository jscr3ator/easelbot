import test from 'node:test'
import assert from 'node:assert/strict'
import { getBrowser, closeBrowser } from '../server/shots.mjs'
import { every } from '../public/views/all.js'

const views = every.filter(v => !['canvas','grid','studio','chat'].includes(v.id))
async function setup(page) {
  // Fulfil even the stand-in screenshots locally. One missing picture exercises error handling.
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<link rel="stylesheet" href="/style.css">' +
      views.map(v => '<link rel="stylesheet" href="/views/' + v.id + '.css">').join('') + '<main><section id="pane" tabindex="-1"></section></main>' })
    if (path === '/font.woff2') return route.fulfill({ path: 'node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2' })
    if (path.startsWith('/shots/')) return path.startsWith('/shots/4') ? route.fulfill({status:404}) : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#eadbca"/><text x="70" y="150" font-size="76">Clay Days</text></svg>' })
    if (path === '/sample.mjs') return route.fulfill({ path: 'test/sample.mjs', contentType: 'text/javascript' })
    return route.fulfill({ path: 'public' + path })
  })
  await page.goto('http://localhost/')
  await page.evaluate(async views => {
    const {main, boards, all} = await import('/sample.mjs')
    const modules = {}
    for (const {id} of views) modules[id] = (await import('/views/' + id + '.js')).default
    const people = ['Maya','Finn','Robin','Lee','Sam'].map((name,i) => ({id:'a'+i, name, look: i*7+1}))
    main.team.push({...main.team[0], id:'h4', name:'The kiln', board:'kiln'})
    boards.set('kiln', structuredClone({...boards.get(main.team[0].board),id:'kiln'}))
    main.team.forEach((h,i) => {
      h.state = 'run'
      const b = boards.get(h.board)
      b.status = 'working'
      b.asks = []
      b.turns[0].who = people[i+1]
    })
    main.turns.forEach((t,i) => t.who = people[1-i])
    const empty = all.at(-1), short = {...all[1],turns:[main.turns[0]]}
    const long = {...main, team:[], status:'idle', live:null, turns:Array.from({length:60},(_,i) => {
      const at = main.created - (60-i)*3e5
      const trail = Array.from({length: i<40 ? 7 : 6},(_,j) => {
        const c = main.turns[0].trail[j%5]
        return {...c, id:i+'-'+j, at:at+j*2e4+1, path:c.path && 'section'+i+'/'+c.path}
      })
      return {...main.turns[0], id:'t'+i, at, trail, who:people[i%5]}
    })}
    const title = 'Watercolour'.repeat(25)
    const names = {...long,title,turns:long.turns.map(t=>({...t,text:title,who:{...t.who,name:title}}))}
    const samples = { empty, short, long, team:main, names, ask:{...main,asks:[{id:'where', title:'Where is the studio?'}]},
      failed:{...short,status:'failed'}, stopped:{...short,status:'stopped'} }
    let it, root, x
    const pane = document.querySelector('#pane')
    window.dismiss = () => { it?.close(); it = null; pane.replaceChildren() }
    window.show = (id, kind, many = false) => {
      dismiss()
      const scope = views.find(v=>v.id===id).scope
      const project = structuredClone(samples[kind])
      const b = scope==='all' || many ? null : project
      const list = b ? [b] : [project,...Array.from({length:many ? 39 : 0},(_,i)=>({...short,id:'p'+i,title:'Project '+i}))]
      window.destination = window.enlarged = null
      x = {b, list, boards:new Map([...boards,...list.map(p=>[p.id,p])]), dark:matchMedia('(prefers-color-scheme:dark)').matches,go(id){window.destination=id},see(){window.enlarged=true},tell(){}}
      pane.focus()
      root = document.createElement('div')
      root.className = 'vw vw-'+id
      pane.append(root)
      const start = performance.now()
      it = modules[id].open(root,x)
      void root.offsetHeight
      window.current = it
      window.data = x
      return Math.round(performance.now()-start)
    }
    window.news = n => {
      const p = x.list[0]
      p.updated += 250
      if (p.live) p.live.line = 'Adding class '+n
      const t = p.turns.at(-1)
      if (t) t.trail.push({id:'news'+n,kind:'file',op:'edit',path:'index.html',text:String(n),state:'ok',at:p.updated})
      it.update(x)
    }
    await document.fonts.load('15px "Instrument Sans"')
  },views)
}

test('all views handle live news, keyboard access and rapid switching without leaving work running', async t => {
  t.after(closeBrowser)
  const page = await (await getBrowser()).newPage({ viewport: {width:1024,height:768} })
  const errors = []
  page.on('pageerror', e=>errors.push(e.message))
  await setup(page)
  await page.evaluate(() => {
    const frames = new Set(), timers = new Set(), observers = new Set(), listeners = new Set()
    const raf = requestAnimationFrame, cancel = cancelAnimationFrame
    window.requestAnimationFrame = f => {
      const id = raf(t => { frames.delete(id); f(t) })
      frames.add(id)
      return id
    }
    window.cancelAnimationFrame = id => { frames.delete(id); cancel(id) }
    for (const kind of ['Interval','Timeout']) {
      const start = window['set'+kind], stop = window['clear'+kind]
      window['set'+kind] = (f,ms,...args) => {
        const id = start(()=>{ if (kind==='Timeout') timers.delete(id); f(...args) },ms)
        timers.add(id)
        return id
      }
      window['clear'+kind] = id => { timers.delete(id); stop(id) }
    }
    window.ResizeObserver = class extends ResizeObserver {
      observe(node) { observers.add(this); super.observe(node) }
      disconnect() { observers.delete(this); super.disconnect() }
    }
    for (const target of [document,window]) {
      const add = target.addEventListener, remove = target.removeEventListener
      target.addEventListener = function(type,f,opts) { listeners.add(f); add.call(this,type,f,opts) }
      target.removeEventListener = function(type,f,opts) { listeners.delete(f); remove.call(this,type,f,opts) }
    }
    window.pending = () => [frames.size,timers.size,observers.size,listeners.size]
  })
  const open = (id,kind='team',many=false) => page.evaluate(args=>show(...args),[id,kind,many])
  const close = async id => {
    const left = await page.evaluate(()=>{
      const gl = current.view?.stage?.g
      dismiss()
      return [...pending(), !!gl && !gl.isContextLost()]
    })
    assert.deepEqual(left,[0,0,0,0,false],id)
  }
  for (const {id,scope} of views) {
    for (const kind of ['empty','short','failed','stopped','ask','names','long']) {
      const ms = await open(id,kind)
      if (kind==='long') assert.ok(ms<(process.env.CI?2000:300),id+' took '+ms+' ms')
      await page.evaluate(()=>news(1))
      await close(id)
    }
    if (scope!=='one') {
      await open(id,'team',true)
      await close(id)
    }
  }
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'})
  await page.setViewportSize({width:390,height:780})
  for (const {id} of views) {
    await open(id)
    await page.keyboard.press('Tab')
    assert.ok(await page.evaluate(()=>!!document.activeElement.closest('.vw')),id)
    await page.evaluate(()=>{ for (let i=0;i<4;i++) news(i) })
    if (['office','wall','garden','board'].includes(id)) {
      if (id==='office' && await page.locator('canvas').count()) {
        await page.keyboard.press('ArrowRight')
        assert.ok(await page.locator('.of-back').isVisible())
        await page.keyboard.press('0')
        await page.keyboard.press('Tab')
      } else if (id==='board') await page.locator('.chosen .task').first().focus()
      else await page.locator('.vw button').first().focus()
      await page.keyboard.press('Enter')
      assert.ok(await page.evaluate(()=>!!destination),id)
    }
    if (id==='code') {
      await page.keyboard.type('css')
      assert.equal(await page.locator('.viewer header strong').textContent(),'css/site.css')
      await page.getByText('Side by side').focus()
      await page.keyboard.press('Enter')
      assert.ok(await page.locator('.pair').count())
    }
    if (!['office','garden'].includes(id)) {
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
      assert.deepEqual(await page.evaluate(()=>pending().slice(0,2)),[0,0],id)
      assert.equal(await page.evaluate(()=>document.getAnimations().filter(a=>a.effect.getTiming().iterations===Infinity).length),0,id)
    }
    if (['board','time','list','wall','story'].includes(id)) assert.ok(await page.locator('.af').count(),id)
    await close(id)
  }
  await open('list','long')
  await page.locator('.ls-r button.ls-i').first().focus()
  assert.ok(await page.evaluate(()=>{
    const before = document.activeElement
    news(1)
    return before === document.activeElement
  }))
  await page.getByRole('searchbox').focus()
  await page.keyboard.type('Finn')
  assert.equal(await page.locator('.ls-r small').first().innerText(),'Finn')
  await close('list')
  await open('wall','ask')
  assert.ok(await page.locator('.wl-t.is-ask').count())
  assert.equal(await page.locator('.wl-t.is-ask b').innerText(),'Maya')
  await close('wall')
  await open('story')
  await page.keyboard.press('Space')
  assert.equal(await page.locator('.play').innerText(),'Pause')
  await page.evaluate(()=>news(1))
  assert.ok(await page.getByText('Show new steps').isVisible())
  await close('story')
  await open('result')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await page.locator('.rs-s').innerText(),'1 of 2')
  await page.evaluate(()=>news(1))
  assert.equal(await page.locator('.rs-s').innerText(),'1 of 2')
  await close('result')
  await page.setViewportSize({width:1440,height:900})
  for (const [id,selector,label] of [['calendar','.dates .worked','Close day'],['map','.file','Close details'],['time','.block','Close steps']]) {
    await open(id)
    await page.locator(selector).first().focus()
    await page.keyboard.press('Enter')
    assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),label)
    await page.keyboard.press('Escape')
    assert.ok(await page.evaluate(s=>document.activeElement.matches(s),selector),id)
    await close(id)
  }
  for (const id of ['office','garden']) {
    await open(id)
    if (await page.locator('canvas').count()) {
      // Headless pages can stay visible even when another tab opens.
      const frames = await page.evaluate(()=>{
        Object.defineProperty(document,'hidden',{value:true,configurable:true})
        document.dispatchEvent(new Event('visibilitychange'))
        news(1)
        const hidden = pending()[0]
        delete document.hidden
        document.dispatchEvent(new Event('visibilitychange'))
        return [hidden,pending()[0]]
      })
      assert.deepEqual(frames,[0,1],id)
      for (let i=0; i<2; i++) {
        await page.evaluate(()=>new Promise((resolve,reject)=>{
          const timer = setTimeout(()=>reject(Error('Context did not close')),3000)
          current.view.canvas.addEventListener('webglcontextlost',()=>{
            clearTimeout(timer)
            resolve()
          },{once:true})
          current.view.stage.g.getExtension('WEBGL_lose_context').loseContext()
        }))
        assert.equal(await page.locator('canvas').count(),1-i)
      }
      assert.ok(await page.locator('.vw button').count())
    }
    await close(id)
  }
  assert.deepEqual(errors,[])
})

test('rapid switches mount only the last requested view and Escape returns to its menu', async t => {
  t.after(closeBrowser)
  const page = await (await getBrowser()).newPage()
  await setup(page)
  const result = await page.evaluate(async () => {
    const { makeViews } = await import('/views.js')
    const { main, boards } = await import('/sample.mjs')
    const $ = s => document.querySelector(s)
    $('#pane').remove()
    for (const id of ['look-one','look-all','pop','dock']) {
      const e = document.createElement('button')
      e.id = id
      e.hidden = id==='pop'
      document.body.append(e)
    }
    const store = {}
    const host = window.host = makeViews({$,store,cur:()=>main,boards,ways:()=>({chatting:()=>false}),
      draw:()=>host.sync(),closePop(){},toast(message){throw Error(message)}})
    await Promise.all(['board','office','canvas','story','board'].map(id=>{
      store.viewOne = id
      return host.sync()
    }))
    $('#pane').focus()
    return [$('.vw').className,document.querySelectorAll('link[data-view=board]').length]
  })
  assert.deepEqual(result,['vw vw-board',1])
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(()=>document.activeElement.id),'look-one')
  await page.waitForFunction(()=>!document.querySelector('.vw')) // it glides there, so it is gone a moment later
  // Pressed faster than it moves: the last one wins, and nothing keeps a name from the way there.
  // How long that takes depends on the computer, so this waits for the end instead of a fixed moment. A name that stays for good still fails.
  for (let i = 0; i < 3; i++) {
    const took = await page.evaluate(async () => {
      const names = () => [...document.querySelectorAll('*')].filter(n => n.style.viewTransitionName).length, from = performance.now()
      for (const id of ['office','story','board']) host.go(id)
      do await new Promise(ok => setTimeout(ok, 50)); while (performance.now() - from < 8000 && (names() || document.querySelector('.vw')?.className !== 'vw vw-board'))
      return { left: names(), views: [...document.querySelectorAll('.vw')].map(n => n.className), ms: Math.round(performance.now() - from) }
    })
    t.diagnostic(`the glide was over after ${took.ms} ms`)
    assert.deepEqual([took.left, took.views], [0, ['vw vw-board']])
  }
})
