import test from 'node:test'
import assert from 'node:assert/strict'
import { part, label, layout, connections, groupsOf } from '../public/views/map.js'
import { filesOf } from '../public/now.js'
import { main, boards } from './sample.mjs'

test('names and parts', () => {
  assert.deepEqual(filesOf(main, boards).slice(0, 2).map(f => label(f.path)), ['Home page','Look and colours'])
  assert.equal(label('site/about.html'), 'About page')
  assert.deepEqual(['a.html','a.css','a.png','a.json','a.js','a.md','a.test.js','package.json'].map(part),
    ['Pages','Looks','Pictures','Data','Behaviour','Texts','Tests','Settings'])
})
test('only page references with a certain target', () => {
  const files = ['index.html','a/app.js','b/app.js','look.css','other.js'].map(path =>
    ({path, name:path.split('/').pop(), steps:[{card:{text:'"app.js" "a/app.js" "look.css" "another.js" "https://example.org/other.js"'}}]}))
  assert.deepEqual(connections(files), [['index.html','a/app.js'],['index.html','look.css']])
})
test('120 files stay separate and keep their places', () => {
  for (const extensions of [['js'], ['html','css','png','json','js','md','test.js','ini']]) {
    let previous = new Map()
    const files = []
    for (let i = 0; i < 120; i++) {
      files.unshift({path:i + '.' + extensions[i % extensions.length]})
      const nodes = layout(files, previous)
      for (const [key, n] of previous) assert.deepEqual(nodes.get(key), n)
      const width = { file:222, part:116, project:188 }
      const values = [...nodes.values()]
      for (const [j, a] of values.entries()) for (const b of values.slice(j+1))
        assert.ok(Math.abs(a.y-b.y) >= 66 || Math.abs(a.x-b.x) >= (width[a.kind]+width[b.kind])/2)
      previous = nodes
    }
  }
})

test('upright groups keep the first appearance of each heading and file order', () => {
  const files = ['index.html','today.js','chart.html','data.js','css/site.css'].map(path => ({ path }))
  assert.deepEqual([...groupsOf(files)], [
    ['Pages', ['index.html','chart.html']],
    ['Behaviour', ['today.js','data.js']],
    ['Looks', ['css/site.css']]
  ])
  assert.equal(groupsOf([]).size, 0)
})
