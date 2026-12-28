import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import test from 'node:test'
import { strFromU8, unzipSync } from 'three/addons/libs/fflate.module.js'
import { exportModel } from '../src/exports.ts'
import { convert, surfaceOBJ } from '../src/exports.worker.ts'

// The two parts deliberately have different attributes. OBJ position, UV and
// normal indices must each advance by their own count, starting at 1.
function fixture(name = 'Cornea') {
  const data = [
    new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]),
    new Float32Array([0, 0.25, 1, 0.25, 0.5, 1]),
    new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    new Uint32Array([0, 1, 2]),
    new Uint8Array([137, 80, 78, 71]),
  ]
  let size = 0
  const bufferViews = data.map(({ byteLength }) => {
    const byteOffset = size
    size += byteLength
    return { byteLength, byteOffset, buffer: 0 }
  })
  const text = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ translation: [0, 2, 0], children: [1, 2] }, { mesh: 0, scale: [-1, 1, 1] }, { mesh: 1 }],
    meshes: [
      { name: 'Hair', primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 4, material: 0 }] },
      { name, primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 2, NORMAL: 3 }, material: 1 }] },
    ],
    materials: [
      { name: 'Hair', pbrMetallicRoughness: { baseColorFactor: [0.5, 1, 1, 1] } },
      { name: 'Cornea', normalTexture: { index: 0 }, extensions: { KHR_materials_transmission: { transmissionFactor: 1 } } },
    ],
    textures: [{ source: 0 }],
    images: [{ bufferView: 5, mimeType: 'image/png' }],
    accessors: ['VEC3', 'VEC4', 'VEC2', 'VEC3', 'SCALAR'].map((type, bufferView) => ({
      type,
      count: 3,
      bufferView,
      componentType: [5126, 5121, 5126, 5126, 5125][bufferView],
      normalized: bufferView === 1,
    })),
    bufferViews,
    buffers: [{ byteLength: size }],
  })
  const length = Math.ceil(text.length / 4) * 4
  return new Blob([
    new Uint32Array([0x46546C67, 2, 28 + length + size, length, 0x4E4F534A]),
    text.padEnd(length),
    new Uint32Array([size, 0x004E4942]),
    ...data,
  ])
}

test('OBJ 使用独立索引，翻转 UV，压缩包与贴图包均保留原图', async () => {
  const model = { glb: fixture(), stem: 'OneCap' }
  const files = unzipSync(await (await convert({ ...model, formats: ['obj'] })).bytes())
  const obj = strFromU8(files['OneCap.obj'])
  assert.match(obj, /mtllib OneCap\.mtl\n/)
  assert.match(obj, /f 1 3 2\n/)
  assert.match(obj, /vt 0\.00000000 0\.75000000\n/)
  assert.match(obj, /f 4\/1\/1 5\/2\/2 6\/3\/3\n/)
  const path = 'textures/Cornea_Normal_1.png'
  assert.ok(strFromU8(files['OneCap.mtl']).includes(`norm ${path}`))
  const maps = unzipSync(await (await convert({ ...model, formats: ['textures'] })).bytes())
  assert.deepEqual([...files[path]], [137, 80, 78, 71])
  assert.deepEqual(files[path], maps[path])
  assert.equal(maps['OneCap.obj'], undefined)
})

test('PLY 排除透射层，保留父级变换、镜像面序和材质乘顶点色', async () => {
  const ply = await convert({ glb: fixture(), formats: ['ply'], stem: 'OneCap' })
  const data = Buffer.from(await ply.arrayBuffer())
  const start = data.indexOf('end_header\n') + 'end_header\n'.length
  assert.match(data.toString('ascii', 0, start), /element vertex 3[\s\S]*element face 1/)
  assert.equal(data.length, start + 3 * 15 + 13)
  assert.equal(data.readFloatLE(start + 4), 2)
  assert.equal(data.readFloatLE(start + 15), -1)
  assert.deepEqual([...data.subarray(start + 12, start + 15)], [188, 0, 0])
  assert.deepEqual([0, 1, 2].map(i => data.readInt32LE(start + 46 + 4 * i)), [0, 2, 1])
})

test('多选只生成一份 ZIP，模型、表面、贴图、截图均可直接取用', async () => {
  const options = { glb: fixture('Skin'), png: new Blob(['snapshot']), stem: 'OneCap' }
  const formats = ['obj', 'glb', 'surface', 'ply', 'png', 'textures']
  const zip = await convert({ ...options, formats })
  assert.equal(zip.type, 'application/zip')
  const names = []
  const files = unzipSync(await zip.bytes(), {
    filter(entry) {
      names.push(entry.name)
      return true
    },
  })
  const texture = 'textures/Cornea_Normal_1.png'
  assert.deepEqual(names.sort(), [
    'OneCap.glb',
    'OneCap.obj',
    'OneCap.mtl',
    'OneCap-surface.obj',
    'OneCap.ply',
    'OneCap.png',
    texture,
    'README.txt',
  ].sort())
  assert.ok(strFromU8(files['OneCap.mtl']).includes(`norm ${texture}`))
  assert.deepEqual([...files[texture]], [137, 80, 78, 71])
  for (const [format, suffix] of [['glb', '.glb'], ['surface', '-surface.obj'], ['ply', '.ply'], ['png', '.png']]) {
    const single = await convert({ ...options, formats: [format] })
    assert.deepEqual(files[`OneCap${suffix}`], await single.bytes())
  }
})

test('只打包 GLB 和 PNG 时不解析网格，跨多段读取仍保持原文件', async () => {
  const bytes = Uint8Array.from({ length: 512 * 1024 + 12 }, (_, i) => i % 177)
  const glb = new Blob([bytes])
  const png = new Blob(['sample'])
  const options = { glb, png, stem: 'OneCap' }
  const zip = await convert({ ...options, formats: ['glb', 'png'] })
  const files = unzipSync(await zip.bytes())
  assert.deepEqual(Object.keys(files).sort(), ['OneCap.glb', 'OneCap.png'])
  assert.deepEqual(files['OneCap.glb'], bytes)
  assert.deepEqual(files['OneCap.png'], await png.bytes())
  assert.equal(await convert({ ...options, formats: ['glb'] }), glb)
  assert.equal(await convert({ ...options, formats: ['png'] }), png)
})

test('取消或缺少必要内容时不输出空包或残缺的文件', async () => {
  const glb = fixture()
  await assert.rejects(exportModel(glb, ['obj', 'ply'], 'OneCap', AbortSignal.abort()), { name: 'AbortError' })
  await assert.rejects(convert({ glb, formats: [], stem: 'OneCap' }), /选择/)
  await assert.rejects(convert({ glb, formats: ['glb', 'png'], stem: 'OneCap' }), /预览图/)
})

test('只提取皮肤，精确合并重合的空间点，UV 接缝仍有独立索引', async () => {
  const points = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 0], [0, 0, 0.0000001]]
  const mesh = {
    name: 'Skin',
    vertices: points.length,
    point: i => ({ x: points[i][0], y: points[i][1], z: points[i][2] }),
    uv: (i, channel) => channel ? 0 : i / 4,
    indexAt: i => [0, 1, 2, 3, 2, 4][i],
    count: 6,
  }
  const obj = await surfaceOBJ({ parts: [{ name: 'Hair' }, mesh] }).text()
  assert.equal(obj.match(/^v /gm).length, 4)
  assert.equal(obj.match(/^vt /gm).length, 5)
  assert.match(obj, /f 1\/1 2\/2 3\/3\nf 1\/4 3\/3 4\/5/)
})
