import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { Scene } from 'three'
import { checkFace } from '../algorithms.mjs'
import { readGLB } from '../src/assemble.ts'
import { faceOrbit } from '../src/face-fit.ts'
import { facePack } from '../src/face-pack.ts'
import { lights, sourceLight } from '../src/lighting.ts'

const asset = name => readFile(new URL(`../src/media/${name}`, import.meta.url))

test('SwiftCap 旋转视频在长焦、默认和广角下都给双耳和下巴留下边距', async () => {
  const sample = await facePack(new Blob([await asset('swift-face.zip')]))
  const obj = await sample.get('mesh.obj').text()
  const points = obj.split('\n').filter(line => line.startsWith('v ')).map(line => line.slice(2).split(' ').map(Number))
  const ranges = [0, 1, 2].map((i) => {
    const coords = points.map(v => v[i])
    return [Math.min(...coords), Math.max(...coords)]
  })
  const [x, y, z] = ranges.map(([min, max]) => (min + max) / 2)
  for (const fov of [12, 28, 65]) {
    const pivot = faceOrbit(points.flat(), { x, y, z }, ranges[2][1] - ranges[2][0], fov)
    let extent = 0
    for (let angle = -72; angle <= 72; angle += 2) {
      const s = Math.sin(angle * Math.PI / 180)
      const c = Math.cos(angle * Math.PI / 180)
      for (const [px, py, pz] of points) {
        const depth = pivot.distance - ((px - x) * s + (pz - pivot.z) * c)
        const u = (px - x) * c - (pz - pivot.z) * s
        extent = Math.max(extent, Math.abs(u) / depth, Math.abs(py - y) / depth)
      }
    }
    const coverage = extent / Math.tan(fov * Math.PI / 360)
    assert(coverage <= 0.901 && coverage >= 0.82)
  }
})

test('SwiftCap 的实际结果包可以在本机读取，拒绝删节、篡改和压缩的成员', async () => {
  const zip = await asset('swift-face.zip')
  const files = await facePack(new Blob([zip]))
  assert.deepEqual([...files.keys()].sort(), ['diffuse.mtl', 'diffuse.png', 'mesh.obj'])
  assert.match(await files.get('diffuse.mtl').text(), /diffuse\.png/)
  const mesh = await files.get('mesh.obj').text()
  assert.match(mesh, /^mtllib diffuse\.mtl/m)
  assert.match(mesh, /^vt /m)
  await assert.rejects(facePack(new Blob([zip.subarray(0, -1)])), /ZIP/)
  for (const index of [8, 30, 78]) {
    const bytes = Uint8Array.from(zip)
    bytes[index] ^= 1
    await assert.rejects(facePack(new Blob([bytes])), /ZIP/)
  }
})

test('SwiftCap 导出前拦截无效网格和还没训练出颜色的常量贴图', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'walnut-face-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  const files = await facePack(new Blob([await asset('swift-face.zip')]))
  for (const [name, content] of files)
    await writeFile(join(root, name), new Uint8Array(await content.arrayBuffer()))
  await checkFace(root)
  await sharp({ create: { width: 256, height: 256, channels: 3, background: '#808080' } }).png().toFile(join(root, 'diffuse.png'))
  await assert.rejects(checkFace(root), /贴图/)
  await writeFile(join(root, 'mesh.obj'), 'v 0 0 NaN\nvt 0 0\nf 1 1 1\n')
  await assert.rejects(checkFace(root), /网格/)
})

test('OneCap 轻量样品保留皮肤、双眼和逐通道的材质引用', async () => {
  const { json } = await readGLB(new Blob([await asset('trial-juniper.glb')]))
  const material = name => json.materials.find(m => m.name === name)
  const skin = material('Skin')
  const pbr = skin.pbrMetallicRoughness
  const packed = pbr.metallicRoughnessTexture.index
  assert.equal(pbr.metallicFactor, 0)
  assert.equal(packed, skin.occlusionTexture.index)
  assert.equal(packed, skin.extensions.KHR_materials_specular.specularTexture.index)
  const eyes = ['left_eye', 'right_eye'].map(name => material(name).pbrMetallicRoughness.baseColorTexture.index)
  const maps = [pbr.baseColorTexture.index, skin.normalTexture.index, packed, ...eyes]
  assert.equal(new Set(maps).size, 5)
  for (const index of maps)
    assert(json.bufferViews[json.images[json.textures[index].source].bufferView].byteLength > 0)
})

test('OneCap 使用实际 HDR 环境光，支持旋转、柔光、无浮点渲染设备和释放资源', async () => {
  await assert.rejects(sourceLight(new Blob(['-Y 8192 +X 16384\n'])), /HDR/)
  const panorama = await sourceLight(new Blob([await asset('juniper-light.hdr')]))
  assert.deepEqual([panorama.image.width, panorama.image.height], [1024, 512])
  const scene = new Scene()
  const renderer = { shadowMap: {}, extensions: { has: () => true } }
  const lamp = lights(scene, renderer, panorama)
  const studio = scene.environment
  assert(studio?.image.data.some(value => value > 0))
  assert.notEqual(studio, panorama)
  lamp.apply(90, 0.9, true)
  assert.equal(scene.environment, panorama)
  assert.equal(scene.environmentRotation.y, Math.PI / 2)
  assert.equal(scene.environmentIntensity, 0.9)
  const key = scene.children.find(item => item.isDirectionalLight && item.castShadow)
  const start = lamp.apply().clone().normalize()
  const direction = lamp.apply(62, 1, false, 24)
  assert(direction.y > start.y * direction.length())
  assert(direction.clone().normalize().distanceTo(start.applyEuler(scene.environmentRotation)) < 1e-6)
  assert(key.position.clone().sub(key.target.position).normalize().distanceTo(start) < 1e-6)
  lamp.apply(35, 0.8, true, -45)
  assert.equal(scene.environment, panorama)
  assert.equal(scene.environmentRotation.x, Math.PI / 4)
  assert.equal(key.intensity, 0)
  lamp.apply()
  assert.equal(Math.abs(scene.environmentRotation.x), 0)
  assert.equal(scene.environment, studio)
  lamp.dispose()
  assert.equal(scene.environment, null)
  renderer.extensions.has = () => false
  const fallback = new Scene()
  const other = lights(fallback, renderer)
  assert.equal(other.hasSource, false)
  assert.equal(fallback.environment, null)
  assert(fallback.children.some(item => item.isHemisphereLight && item.intensity > 0))
  other.dispose()
})
