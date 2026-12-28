import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Vector3 } from 'three'
import { body } from '../src/body.ts'

test('着装模板从地面起算，改变身高和体型时保留衣领连接点和每块面料的拓扑', () => {
  const base = body({ height: 172, build: 0, color: '#355877' })
  for (const height of [150, 195]) {
    let previous = 0
    for (const build of [-1, 0, 1]) {
      const form = body({ height, build, color: '#72836e' })
      const jacket = form.getObjectByName('Jacket')
      assert.equal(jacket.material.color.getHex(), 0x72836E)
      assert.equal(form.getObjectByName('Hands').material.name, 'Hands')
      const size = new Box3().setFromObject(form)
      assert.equal(size.min.y, 0)
      assert.ok(Math.abs(size.max.y - (height / 100 - 0.255)) < 0.001)
      const width = new Box3().setFromObject(jacket).getSize(new Vector3()).x
      assert.ok(width > previous)
      previous = width
      for (const { geometry, name } of form.children) {
        const source = base.getObjectByName(name).geometry
        assert.deepEqual(geometry.index.array, source.index.array)
        assert.deepEqual(geometry.attributes.uv.array, source.attributes.uv.array)
        const { position, normal, uv } = geometry.attributes
        assert.equal(position.count, normal.count)
        assert.equal(position.count, uv.count)
        assert.ok(position.array.every(Number.isFinite))
        assert.ok(uv.array.every(t => t >= 0 && t <= 1))
        const n = new Vector3()
        for (let i = 0; i < normal.count; ++i)
          assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 0.00001)
      }
    }
  }
})
