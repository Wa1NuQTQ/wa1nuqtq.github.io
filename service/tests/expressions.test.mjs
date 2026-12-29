import assert from 'node:assert/strict'
import { openAsBlob } from 'node:fs'
import test from 'node:test'
import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three'
import { matchPhoto } from '../src/alignment.ts'
import { readGLB } from '../src/assemble.ts'
import { expressionFile } from '../src/expressions.ts'
import { closestView } from '../src/face-fit.ts'
import { inspectHead } from '../src/model.ts'
import { calibratedPose, expressions, faceGaps, neutral, trackedPose } from '../src/pose.ts'
import { greeting, poseAt } from '../src/recording.ts'
import { canPose, faceRig } from '../src/rig.ts'
import { compactStrands, simplifyStrands, strandLight } from '../src/strands.ts'

test('按两眼对齐时只做等比缩放、旋转和平移', () => {
  const src = [{ x: 0.25, y: 0.4 }, { x: 0.75, y: 0.4 }]
  const target = [{ x: 30, y: 60 }, { x: 70, y: 70 }]
  const [a, b, c, d, tx, ty] = matchPhoto(src, target, 200, 100, 512, 512)
  for (const [i, x] of [75, 125].entries()) {
    assert.equal(a * x + c * 40 + tx, target[i].x)
    assert.equal(b * x + d * 40 + ty, target[i].y)
  }
  assert.equal(matchPhoto([src[0], src[0]], target, 200, 100, 512, 512), undefined)
})

test('多视角对照不受照片裁切、长宽比和画面内旋转影响', () => {
  const landmarks = [[-46, 22, 32], [-16, 20, 33], [17, 19, 34], [44, 21, 31], [1, -8, 70], [-26, -45, 43], [27, -43, 42]]
  const rad = Math.PI / 180
  function project(yaw, pitch) {
    const a = yaw * rad
    const b = pitch * rad
    return landmarks.map(([x, y, z]) => {
      const vertical = x * Math.sin(a) + z * Math.cos(a)
      const scale = 2000 / (600 - vertical * Math.cos(b) - y * Math.sin(b))
      return {
        x: (x * Math.cos(a) - z * Math.sin(a)) * scale,
        y: (vertical * Math.sin(b) - y * Math.cos(b)) * scale,
      }
    })
  }
  for (const [yaw, pitch] of [[-48, 10], [0, -17], [32, 0]]) {
    const matrix = Array.from({ length: 16 }).fill(0)
    matrix[2] = Math.sin((yaw + 9) * rad)
    matrix[10] = Math.cos((yaw + 9) * rad)
    matrix[6] = Math.tan((pitch - 4) * rad)
    const target = project(yaw, pitch)
    const anchors = target.map(({ x, y }) => ({
      x: (400 + 1.2 * x - 0.1 * y) / 800,
      y: (540 + 0.1 * x + 1.2 * y) / 1280,
    }))
    const pose = closestView({ matrix, anchors, aspect: 800 / 1280 }, project)
    assert(Math.abs(pose.yaw - yaw) < 0.01)
    assert(Math.abs(pose.pitch - pitch) < 0.01)
    const [a, b, c, d, tx, ty] = matchPhoto(anchors, target, 800, 1280, 800, 1280)
    for (const [i, { x, y }] of anchors.entries()) {
      assert(Math.abs(a * x * 800 + c * y * 1280 + tx - target[i].x) < 0.01)
      assert(Math.abs(b * x * 800 + d * y * 1280 + ty - target[i].y) < 0.01)
    }
  }
})

test('跟随使用镜像方向，头部角度和表情幅度有界', () => {
  const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 4, 5, 1]
  const pose = trackedPose({ matrix, scores: { eyeBlinkLeft: 1, jawOpen: 1, mouthPucker: 0.01 } })
  assert.equal(pose.blinkR, 1)
  assert.equal(pose.blinkL, 0)
  assert.equal(pose.jaw, 1)
  assert.equal(pose.pucker, 0)
  matrix[8] = 1
  assert.equal(trackedPose({ matrix, scores: {} }).yaw, -38)
  const rest = { ...neutral, blinkL: 0.13, gazeX: -0.4, pitch: -8 }
  assert.deepEqual(calibratedPose(rest, rest, 1), neutral)
  const calibrated = calibratedPose({ ...rest, blinkL: 1, smile: 0.7, pitch: 3 }, rest, 1.5)
  assert.equal(calibrated.blinkL, 1)
  assert.equal(calibrated.smile, 1)
  assert.equal(calibrated.pitch, 11)
})

test('眼睑和嘴唇开度根据像素距离归一化，单眼闭合仍需检测分数支持', () => {
  function points(width, height) {
    const face = []
    for (const [i, x, y] of [[386, 95, 16], [374, 95, 19], [362, 85, 18], [263, 105, 18], [159, 55, 15], [145, 55, 22], [33, 45, 18], [133, 65, 18], [13, 75, 52], [14, 75, 59], [10, 75, 0], [152, 75, 100]])
      face[i] = { x: x / width, y: y / height }
    return faceGaps(face, width, height)
  }
  const gaps = points(512, 128)
  assert.deepEqual(gaps, points(128, 512))
  const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  const pose = trackedPose({ matrix, gaps, scores: { eyeBlinkLeft: 0.44 } })
  assert.equal(pose.blinkR, 1)
  assert.equal(pose.blinkL, 0)
  assert(pose.jaw > 0.45 && pose.jaw < 0.5)
  assert.equal(trackedPose({ matrix, gaps, scores: {} }).blinkR, 0)
})

test('示范能逐帧定位、首尾回到自然状态，插值不会修改源动作', () => {
  const example = greeting()
  assert.deepEqual(poseAt(example, 0), neutral)
  assert.deepEqual(poseAt(example, 6), neutral)
  assert.equal(poseAt(example, 2.95).blinkL, 1)
  assert(poseAt(example, 1.3).yaw > 18)
  const first = { ...neutral, gazeX: -0.5 }
  const last = { ...neutral, gazeX: 0.5, yaw: 30 }
  const take = [{ time: 0, pose: first }, { time: 0.6, pose: last }]
  assert.equal(poseAt(take, 0.15).yaw, 7.5)
  assert.equal(poseAt(take, 0.3).gazeX, 0)
  assert.equal(first.gazeX, -0.5)
  assert.equal(last.yaw, 30)
  assert.deepEqual(poseAt(take, 0.65), last)
})

test('精简发丝保留每一根的根和尖，不跨发丝连面，不改变透明度', () => {
  const source = [0, 2, 4, 6, 8, 12, 14].flatMap(i => [i, i + 1, i + 2, i + 1, i + 3, i + 2])
  const reduced = simplifyStrands(source, 18)
  const original = reduced.indices.slice()
  const order = compactStrands(reduced)
  assert.deepEqual([...order], [0, 1, 8, 9, 10, 11, 12, 13, 16, 17])
  assert.deepEqual(reduced.indices.map(i => order[i]), original)
  assert.equal(simplifyStrands([1, ...source.slice(1)], 18), undefined)
  const shades = strandLight(Uint8Array.of(10, 20, 30, 40, 80, 50, 20, 90))
  assert.equal(shades[0], shades[1])
  assert(shades[0] < shades[4])
  assert.deepEqual([shades[3], shades[7]], [40, 90])
})

// Load the actual trial geometry without a GPU or an image decoder.
async function readHead(name) {
  const source = await openAsBlob(new URL(`../src/media/trial-${name}.glb`, import.meta.url))
  const { json, binary } = await readGLB(source)
  const object = new Group()
  async function attribute(index) {
    const a = json.accessors[index]
    const view = json.bufferViews[a.bufferView]
    const offset = (view.byteOffset || 0) + (a.byteOffset || 0)
    const data = await binary.slice(offset, offset + view.byteLength).arrayBuffer()
    const ArrayType = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType]
    return new BufferAttribute(new ArrayType(data), a.type === 'SCALAR' ? 1 : 3)
  }
  for (const { name, primitives: [part] } of json.meshes) {
    if (name === 'Hair')
      continue
    const geometry = new BufferGeometry()
    geometry.setIndex(await attribute(part.indices))
    geometry.setAttribute('position', await attribute(part.attributes.POSITION))
    if (part.attributes.NORMAL != null)
      geometry.setAttribute('normal', await attribute(part.attributes.NORMAL))
    const mesh = new Mesh(geometry)
    mesh.name = name
    object.add(mesh)
  }
  return { object, source }
}

for (const name of ['juniper', 'reed', 'ash']) {
  test(`${name} 试用模型可导出表情和动画，退出后原始头模不变`, async () => {
    const { source, object } = await readHead(name)
    const outfit = { body: null, offset: [0, 0, 0], scale: 1, hair: true }
    assert(canPose(object))
    const rig = faceRig(object)
    const points = object.getObjectByName('Skin').geometry.getAttribute('position').array
    const original = points.slice()
    const pose = { ...neutral, ...expressions.眨眼, jaw: 0.4 }
    rig.apply(pose)
    const changed = points.slice()
    assert(changed.some((n, i) => Math.abs(n - original[i]) > 0.001))
    const save = take => expressionFile(async () => source, outfit, object, rig, pose, take)
    const file = await save()
    const { json: still } = await readGLB(file)
    const skin = still.meshes.find(m => m.name === 'Skin')
    assert.equal(skin.weights.length, 8)
    assert.equal(skin.weights[skin.extras.targetNames.indexOf('eyeBlinkLeft')], 1)
    assert.equal(skin.weights[skin.extras.targetNames.indexOf('jawOpen')], 0.4)
    assert.equal(still.animations, undefined)
    await assert.rejects(inspectHead(file), /原始头模/)
    const { json: movie, binary } = await readGLB(await save([{ pose: neutral, time: 0 }, { pose, time: 0.75 }]))
    const [anim] = movie.animations
    assert.deepEqual(movie.skins[0].joints.map(id => movie.nodes[id].name), ['Neck', 'Head'])
    const track = anim.channels.find(c => movie.nodes[c.target.node].name === 'Skin')
    assert.equal(track.target.path, 'weights')
    const { input, output } = anim.samplers[track.sampler]
    assert.deepEqual(movie.accessors[input].max, [0.75])
    const weights = movie.bufferViews[movie.accessors[output].bufferView]
    const values = new Float32Array(await binary.slice(weights.byteOffset, weights.byteOffset + weights.byteLength).arrayBuffer())
    assert.equal(values.length, 16)
    assert.equal(values[8 + skin.extras.targetNames.indexOf('eyeBlinkLeft')], 1)
    assert.deepEqual(points, changed)
    rig.reset()
    assert.deepEqual(points, original)
    assert.deepEqual(object.position.toArray(), [0, 0, 0])
    assert.equal(object.quaternion.w, 1)
  })
}
