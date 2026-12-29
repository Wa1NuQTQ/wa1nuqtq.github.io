import type { Head } from './assemble'
import type { Pose, Take } from './pose'
import type { faceRig } from './rig'
import { Matrix4, Quaternion } from 'three'
import { bytes } from './assemble.ts'
import { eyeAngles, headAngles, pivot } from './rig.ts'

type Path = 'weights' | 'rotation' | 'translation'

// The face has two influences. The neck stays at the collar while the head
// rotates around its pivot. Hair and teeth follow the head rigidly.
export function animateHead(doc: Head, views: Blob[], rig: ReturnType<typeof faceRig>, take: Take, weights: (name: string, pose: Pose) => number) {
  const { nodes, meshes } = doc
  const scene = doc.scenes[doc.scene]
  const node = (name: string) => nodes.findIndex(n => n.name === name)
  const skin = node('Skin')
  const parent = nodes.find(n => n.children?.includes(skin))
  if (parent)
    parent.children = parent.children!.filter(i => i !== skin)
  const roots = scene.nodes.filter(i => i !== skin && nodes[i].name !== 'Body')
  const neck = node('Head') === -1 ? nodes.push({ children: roots }) - 1 : node('Head')
  const parts = nodes.push({ name: 'FaceParts', translation: pivot.clone().negate().toArray(), children: nodes[neck].children }) - 1
  const head = nodes.push({ name: 'Head', children: [parts], translation: pivot.toArray() }) - 1
  nodes[neck].name = 'Neck'
  nodes[neck].children = [head]
  scene.nodes = [neck, skin, ...scene.nodes.filter(i => nodes[i].name === 'Body')]

  function store(data: Float32Array | Uint8Array, width: number, type = `VEC${width}`) {
    const bufferView = views.push(bytes(data)) - 1
    doc.bufferViews.push({ buffer: 0, byteLength: data.byteLength })
    return doc.accessors.push({ bufferView, type, count: data.length / width, componentType: data instanceof Uint8Array ? 5121 : 5126 }) - 1
  }
  const joints = new Uint8Array(rig.neckWeights.length * 4)
  const factors = new Float32Array(joints.length)
  rig.neckWeights.forEach((amount, i) => {
    if (amount === 1) {
      factors[i * 4] = 1
    }
    else {
      joints[i * 4] = 1
      factors[i * 4] = 1 - amount
      factors[i * 4 + 1] = amount
    }
  })
  const surface = meshes[nodes[skin].mesh!].primitives[0]
  surface.attributes.JOINTS_0 = store(joints, 4)
  surface.attributes.WEIGHTS_0 = store(factors, 4)
  const inverse = new Matrix4().makeTranslation(pivot.clone().negate())
  const inverseBindMatrices = store(new Float32Array([...new Matrix4().elements, ...inverse.elements]), 16, 'MAT4')
  nodes[skin].skin = 0

  const time = Float32Array.from(take, frame => frame.time)
  const input = store(time, 1, 'SCALAR')
  Object.assign(doc.accessors[input], { min: [0], max: [time[time.length - 1]] })
  const channels: { sampler: number, target: { node: number, path: Path } }[] = []
  const samplers: { input: number, output: number }[] = []
  function track(node: number, path: Path, data: number[]) {
    const output = path === 'weights'
      ? store(Float32Array.from(data), 1, 'SCALAR')
      : store(Float32Array.from(data), path === 'rotation' ? 4 : 3)
    const sampler = samplers.push({ input, output }) - 1
    channels.push({ sampler, target: { node, path } })
  }
  track(head, 'rotation', take.flatMap(({ pose }) => new Quaternion().setFromEuler(headAngles(pose)).toArray()))
  const gaze = take.map(({ pose }) => new Quaternion().setFromEuler(eyeAngles(pose)))
  for (const [name, center] of rig.eyeCenters) {
    track(node(name), 'rotation', gaze.flatMap(rotation => rotation.toArray()))
    track(node(name), 'translation', gaze.flatMap(rotation => center.clone().applyQuaternion(rotation).negate().add(center).toArray()))
  }
  nodes.forEach(({ mesh }, i) => {
    const targets = mesh == null ? undefined : meshes[mesh].extras?.targetNames
    if (targets?.length)
      track(i, 'weights', take.flatMap(({ pose }) => targets.map(name => weights(name, pose))))
  })
  Object.assign(doc, {
    skins: [{ name: 'OneCap', joints: [neck, head], skeleton: neck, inverseBindMatrices }],
    animations: [{ name: 'OneCap', channels, samplers }],
  })
}
