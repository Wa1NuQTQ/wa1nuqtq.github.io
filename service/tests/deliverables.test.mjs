import assert from 'node:assert/strict'
import test from 'node:test'
import { deliverables, picker } from '../src/deliverables.ts'

function options() {
  const boxes = Object.keys(deliverables).map(value => ({ value, parentElement: {} }))
  const group = { querySelectorAll: () => boxes }
  const all = {}
  const selection = picker(group, all, () => {})
  const visible = () => boxes.filter(box => !box.parentElement.hidden).map(box => box.value)
  return { ...selection, visible, all, group }
}

test('多选用途保留到预览，切换全身时排除头部专用选项，切回后恢复', () => {
  const { configure, selected, visible, all, group, destroy } = options()
  const head = { native: true, body: false, snapshot: false }
  const saved = ['blend', 'surface', 'fit', 'fbx']
  configure(head, saved)
  assert.deepEqual(selected(), saved)
  assert(!visible().includes('png'))
  configure({ ...head, snapshot: true })
  assert.deepEqual(selected(), saved)
  all.onclick()
  assert.deepEqual(selected(), Object.keys(deliverables))
  configure({ ...head, body: true, snapshot: true })
  assert(!visible().some(key => key === 'surface' || key === 'fit'))
  assert.deepEqual(selected(), visible())
  configure({ ...head, snapshot: true })
  assert.deepEqual(selected(), Object.keys(deliverables))
  assert.equal(all.textContent, '取消全选')
  all.onclick()
  assert.deepEqual(selected(), [])
  destroy()
  assert.equal(group.onchange, null)
  assert.equal(all.onclick, null)
})

test('本地头模或没有 Blender 的站点仅选可用项，没有双眼时不提供拟合包', () => {
  const { configure, selected, visible, all } = options()
  const head = { native: false, body: false, snapshot: false, eyes: false }
  configure(head, ['blend', 'obj', 'fit', 'fbx'])
  assert.deepEqual(selected(), ['obj'])
  configure(head, ['fbx'])
  assert.deepEqual(selected(), ['glb'])
  all.onclick()
  assert.deepEqual(selected(), ['glb', 'obj', 'surface', 'textures', 'ply'])
  assert.deepEqual(selected(), visible())
})
