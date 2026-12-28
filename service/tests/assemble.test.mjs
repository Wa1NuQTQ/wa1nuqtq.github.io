import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { assemble, readGLB } from '../src/assemble.ts'
import { collar, inspectHead } from '../src/model.ts'

// Keep Hair in the middle, with a shared triangle index and a texture after
// it. A test that only removes the final mesh would miss broken references.
function fixture() {
  const names = ['Skin', 'Hair', 'Eye']
  const triangle = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
  const payload = [new Uint32Array([0, 1, 2]), triangle, new Float32Array(900), triangle, new Uint8Array([15, 16, 17, 18])]
  let size = 0
  const bufferViews = payload.map(({ byteLength }) => {
    const view = { buffer: 0, byteOffset: size, byteLength }
    size += byteLength
    return view
  })
  const text = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0, 4] }],
    nodes: [
      { name: 'world', children: [1, 2, 3] },
      ...names.map((name, mesh) => ({ name, mesh })),
      { extensions: { KHR_lights_punctual: { light: 0 } } },
    ],
    extensionsUsed: ['KHR_lights_punctual', 'KHR_materials_ior'],
    extensions: { KHR_lights_punctual: { lights: [{ type: 'directional', name: 'Key' }] } },
    meshes: names.map((name, i) => ({
      name,
      primitives: [{ attributes: { POSITION: i + 1 }, indices: 0, material: i }],
    })),
    materials: names.map(name => ({ name, extensions: { KHR_materials_ior: { ior: 1.336 } } })),
    images: [{ bufferView: 4, mimeType: 'image/png' }],
    accessors: [
      { componentType: 5125, type: 'SCALAR', bufferView: 0, count: 3 },
      ...names.map((name, i) => ({
        componentType: 5126,
        type: 'VEC3',
        count: name === 'Hair' ? 300 : 3,
        bufferView: i + 1,
        min: [0, 0, 0],
        max: [1, 1, 0],
      })),
    ],
    buffers: [{ byteLength: size }],
    bufferViews,
  })
  const length = Math.ceil(text.length / 4) * 4
  return new Blob([
    new Uint32Array([0x46546C67, 2, 28 + length + size, length, 0x4E4F534A]),
    text.padEnd(length),
    new Uint32Array([size, 0x004E4942]),
    ...payload,
  ])
}

test('头模直接交付原文件，去发移除网格数据并保留其后的材质、贴图和灯光', async () => {
  const input = fixture()
  assert.equal(await assemble(input, null, [0, 0, 0], 1, true), input)
  const result = await assemble(input, null, [0, 0, 0], 1, false)
  const { json, binary } = await readGLB(result)
  assert.equal(binary.size, 12 + 36 * 2 + 4)
  assert.deepEqual(json.meshes.map(m => m.name), ['Skin', 'Eye'])
  assert.deepEqual(json.nodes[0].children, [1, 2])
  assert.deepEqual(json.scenes[0].nodes, [0, 3])
  assert.equal(json.nodes[3].extensions.KHR_lights_punctual.light, 0)
  const eye = json.meshes[json.nodes[2].mesh].primitives[0]
  assert.equal(eye.indices, 0)
  assert.equal(eye.attributes.POSITION, 2)
  assert.equal(json.materials[eye.material].name, 'Eye')
  assert.equal(json.materials[eye.material].extensions.KHR_materials_ior.ior, 1.336)
  const texture = json.bufferViews[json.images[0].bufferView]
  assert.deepEqual([...await binary.slice(texture.byteOffset).bytes()], [15, 16, 17, 18])
})

test('全身交付可重新载入，头部变换与衣领坐标只生效一次', async () => {
  const body = new Group()
  const shirt = new Mesh(new BoxGeometry(0.5, 0.7, 0.25), new MeshStandardMaterial({ color: '#355877' }))
  shirt.name = 'Shirt'
  shirt.position.y = 1.05
  body.add(shirt)
  const skin = new Float32Array([0, -1, 0, 1, 0, 0, 0, 1, 0])
  const result = await assemble(fixture(), body, [0, 1.5, 0], 0.25, false, skin)
  const { json } = await readGLB(result)
  assert.deepEqual(json.accessors[1].min, [0, -1, 0])
  const { scene } = await new GLTFLoader().parseAsync(await result.arrayBuffer(), '')
  const head = scene.getObjectByName('Skin')
  assert.deepEqual([...head.geometry.attributes.position.array], [...skin])
  assert.equal(head.localToWorld(new Vector3(0, -1, 0)).y, 1.25)
  const top = scene.getObjectByName('Shirt')
  assert.deepEqual(top.getWorldPosition(new Vector3()), shirt.position)
  assert.equal(top.material.color.getHex(), shirt.material.color.getHex())
  assert.deepEqual(top.geometry.attributes.uv.array, shirt.geometry.attributes.uv.array)
  assert.deepEqual(top.geometry.index.array, shirt.geometry.index.array)
  assert.equal(scene.getObjectByName('Key').isDirectionalLight, true)
})

test('原始头模可重新打开，已拼接的全身不能二次装配', async () => {
  const source = fixture()
  const info = await inspectHead(source)
  assert.equal(info.hair, true)
  assert.equal(info.positions.length, 9)
  const variant = await assemble(source, new Group(), [0, 1, 0], 1, false)
  await assert.rejects(inspectHead(variant), /原始头模/)
  const truncated = new Blob([(await source.slice(0, 20).arrayBuffer()), '{}'])
  await assert.rejects(inspectHead(truncated))
})

test('身高以头顶为准，衣领上方保持原样且不改写头模', () => {
  const source = Float32Array.of(0, 0.415, 0, -0.08, 0.16, -0.03, 0.08, 0.16, 0.07, 0.12, 0.04, 0.09, -0.08, 0.148, -0.03, 0.08, 0.148, 0.07, -0.08, 0.172, -0.03, 0.08, 0.172, 0.07)
  const raw = source.slice()
  for (const cm of [150, 172, 195]) {
    const { skin, offset, scale } = collar(source, cm)
    assert.deepEqual(source, raw)
    assert.equal(skin[1], raw[1])
    assert.ok(Math.abs(skin[1] * scale + offset[1] - cm / 100) < 1e-6)
    assert.ok(Math.hypot(skin[9] * scale + offset[0], skin[11] * scale + offset[2]) < 0.076)
  }
})
