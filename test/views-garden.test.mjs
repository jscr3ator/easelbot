import test from 'node:test'
import assert from 'node:assert/strict'
import { main, boards } from './sample.mjs'
import { growth, newestFirst } from '../public/views/garden.js'

test('growth counts pictures and visible turns and keeps the same variety',()=>{
  const g=growth(main,boards)
  const fewer=growth({...main,frames:[]},boards)
  const start=growth({...main,frames:[],turns:[{undone:true}]},boards)
  assert.ok(start.size<fewer.size && fewer.size<g.size)
  assert.equal(start.kind,g.kind)
  assert.equal(start.progress,0)
  assert.ok(g.working && g.needs)
})

test('old projects rest unless working or waiting for a person',()=>{
  const b={...main,status:'idle',team:[]}
  const later=b.updated+31*86400000
  assert.ok(growth(b,boards,later).resting)
  assert.ok(!growth(main,boards,later).resting)
  const waiting=growth({...b,asks:[{}]},boards,later)
  assert.ok(waiting.needs && !waiting.resting)
})

test('160 projects stay within the plot and have eight kinds of plants',()=>{
  const garden=Array.from({length:160},(_,i)=>growth({id:'plant'+i,frames:Array(i)},boards))
  assert.equal(new Set(garden.map(g=>g.kind)).size,8)
  assert.ok(garden.every(g=>g.size>0 && g.size<=1))
})

test('work still affects size when resting and only active plants are watered',()=>{
  const old={id:'old',updated:1,status:'idle',turns:[{trail:Array(20)}]}
  const small=growth({...old,turns:[]},boards)
  const large=growth(old,boards)
  assert.ok(large.resting && !large.working)
  assert.ok(large.size>small.size+.2)
  assert.ok(growth({...old,team:[{state:'join'}]},boards).working)
  assert.ok(!growth({...old,asks:[{}]},boards).working)
})

test('newest first without changing the shared list',()=>{
  const list=[{updated:1},{created:5},{updated:3}]
  assert.deepEqual(newestFirst(list),[list[1],list[2],list[0]])
})
