import test from 'node:test'
import assert from 'node:assert/strict'
import { feedOf, feedRange, rowRange, recentLanes, visible, lanesOf, groupSteps, layout } from '../public/views/time.js'
import { main, all, context } from './sample.mjs'

const step = (at, kind = 'write') => ({ at, kind, id: at, pics: [] })
test('merge only consecutive steps strictly under 45 seconds apart', () => {
  const groups = groupSteps([step(0), step(44999), step(89999), step(90000, 'read'), step(90001)])
  assert.deepEqual(groups.map(g => g.steps.length), [2, 1, 1, 1])
})
test('one lane per agent or project, including empty projects', () => {
  const lanes = lanesOf(context(main))
  assert.equal(lanes.length, 4)
  assert.equal(lanes[3].needs.length, 1)
  assert.ok(lanes[0].steps.some(s => s.title === 'Made the home page'))
  const projects = lanesOf(context(null))
  assert.equal(projects.length, all.length)
  assert.equal(projects[0].steps.length, lanes.flatMap(l => l.steps).length)
  assert.equal(projects.at(-1).steps.length, 0)
})
test('pauses are compact at every scale and work on another lane interrupts a pause', () => {
  const steps = [step(1), step(7200001)]
  for (const zoom of [.5, 1, 4]) {
    const plan = layout([{ steps }], zoom)
    assert.equal(plan.pauses[0].text, '2 h pause')
    assert.ok(plan.edge < 800)
  }
  assert.equal(layout([{ steps: [step(1), step(150001)] }, { steps: [step(80001)] }], 1).pauses.length, 0)
})
test('labels and pictures fit inside separate blocks', () => {
  for (const zoom of [.5, 1, 4]) {
    const { blocks } = layout(lanesOf(context(null)), zoom)
    const ends = new Map()
    for (const b of blocks) {
      assert.ok(b.left >= (ends.get(b.row) || 0))
      for (const p of b.pictures) assert.ok(p.offset + 64 <= b.width)
      ends.set(b.row, b.left + b.width)
    }
  }
})

test('sort by most recent work and keep the seven day boundary and live work', () => {
  const now = Date.now(), cutoff = now - 7*86400000
  const list = [cutoff-1,cutoff,now].map((at,i)=>({id:String(i),turns:[{id:'a',text:'Draw',at}]}))
  const lanes = lanesOf({list,boards:new Map()})
  assert.deepEqual(lanes.map(l=>l.id),['2','1','0'])
  assert.deepEqual(recentLanes(lanes,now).map(l=>l.id),['2','1'])
  lanes[2].live = true
  assert.equal(recentLanes(lanes,now).length,3)
})

test('window 160 lanes and a long series of blocks, including partial edges', () => {
  assert.deepEqual(rowRange(0,499,160),[0,4])
  assert.deepEqual(rowRange(122*156,499,160),[156,160])
  const steps = Array.from({length:500},(_,i)=>step(i*1000,'ask'))
  const plan = layout([{id:'main',steps}],1)
  for (const items of [plan.byRow[0],plan.requests,plan.ticks]) {
    const left=items[120].left+items[120].width
    const right=items[124].left
    assert.deepEqual(visible(items,left,right),items.slice(121,124))
    assert.deepEqual(visible(items,left-1,right+1),items.slice(120,125))
  }
})

test('only pictures in view are needed for one long block', () => {
  const steps = Array.from({length:160},(_,i)=>({...step(i*10),pics:[{shot:String(i)}]}))
  const {blocks} = layout([{id:'main',steps}],1)
  assert.equal(blocks.length,1)
  const pictures = blocks[0].pictures
  const left = pictures[90].left
  assert.deepEqual(visible(pictures,left,left+136).map(p=>p.shot),['90','91'])
})

test('upright timeline merges agents newest first and marks each local day once', () => {
  const at = new Date(2026, 11, 23, 0, 0).getTime()
  const lanes = [
    { id: 'a', steps: [step(at - 1), step(at + 1)] },
    { id: 'b', steps: [step(at), step(at + 2)] }
  ]
  const feed = feedOf(lanes)
  assert.deepEqual(feed.map(i => i.step.at - at), [2, 1, 0, -1])
  assert.deepEqual(feed.map(i => i.day), [true, false, false, true])
  assert.deepEqual(feed.map(i => i.lane.id), ['b', 'a', 'b', 'a'])
  assert.equal(feedOf(lanesOf(context(main))).find(i => i.step.kind === 'ask').step.by, 'You')
})

test('upright window handles different heights and includes only nearby projects', () => {
  let top = 0
  const items = Array.from({ length: 160 }, (_, i) => {
    const item = { top, height: i % 2 ? 156 : 80 }
    top += item.height
    return item
  })
  assert.deepEqual(feedRange(items, 0, 534), [0, 5])
  assert.deepEqual(feedRange(items, items[90].top, items[95].top), [90, 95])
  assert.deepEqual(feedRange(items, items[90].top - 1, items[95].top + 1), [89, 96])
  assert.deepEqual(feedRange(items, top - 1, top + 240), [159, 160])
  assert.deepEqual(feedRange([], 0, 534), [0, 0])
})

test('a handoff preserves the original face and starts a separate group', () => {
  const turns = main.turns.map((t,i)=>({...t,who:{id:'a'+i,name:'Agent '+i,look:7+i}}))
  const lanes = lanesOf(context({...main,turns,team:[]}))
  assert.equal(lanes.length,2)
  assert.equal(lanes.find(l=>l.actor.look===7).steps.find(s=>s.kind==='write').actor,turns[0].who)
  const groups = groupSteps(turns.map((t,i)=>({...step(i),actor:t.who})))
  assert.equal(groups.length,2)
})
