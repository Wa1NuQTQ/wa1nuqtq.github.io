import type { Mesh, Object3D } from 'three'
import type { Head } from './assemble'
import type { Outfit } from './model'
import type { Channel, Pose, Take } from './pose'
import type { faceRig } from './rig'
import { animateHead } from './animation.ts'
import { assemble, bounds, bytes, pack, readGLB } from './assemble.ts'
import { neutral } from './pose.ts'

// Keep the animated weights in the same order as the editable morphs.
const shapes: [string, Channel, number, string[]][] = [
  ['mouthSmile', 'smile', 1, ['Skin', 'Beard', 'Mustache']],
  ['mouthFrown', 'smile', -1, ['Skin', 'Beard', 'Mustache']],
  ['jawOpen', 'jaw', 1, ['Skin', 'teeth', 'gums', 'tongue', 'Beard', 'Mustache']],
  ['mouthPucker', 'pucker', 1, ['Skin', 'Beard', 'Mustache']],
  ['browInnerUp', 'brows', 1, ['Skin', 'left_brow', 'right_brow']],
  ['browDown', 'brows', -1, ['Skin', 'left_brow', 'right_brow']],
  ['eyeBlinkLeft', 'blinkL', 1, ['Skin', 'Eyelashes', 'Tearline', 'left_upper_lashes', 'left_lower_lashes']],
  ['eyeBlinkRight', 'blinkR', 1, ['Skin', 'Eyelashes', 'Tearline', 'right_upper_lashes', 'right_lower_lashes']],
]

function delta(values: ArrayLike<number>, base: Float32Array) {
  return base.map((v, i) => values[i] - v)
}

function snapshot(object: Object3D, rig: ReturnType<typeof faceRig>, pose: Pose, animated: boolean) {
  const { yaw, pitch, tilt, gazeX, gazeY } = pose
  const rest = animated ? neutral : { ...neutral, yaw, pitch, tilt, gazeX, gazeY }
  const mesh = (name: string) => object.getObjectByName(name) as Mesh | undefined
  const nodes = ['left_eye', 'right_eye', 'left_eye_cornea', 'right_eye_cornea']
    .map(name => mesh(name))
    .filter(n => !!n)
    .map(node => ({
      name: node.name,
      translation: node.position.toArray(),
      rotation: node.quaternion.toArray(),
    }))
  const offset = object.position.toArray()
  const rotation = object.quaternion.toArray()
  const targets: { name: string, part: string, weight: number, positions: Float32Array, normals?: Float32Array }[] = []
  try {
    rig.apply(rest)
    const original = new Map<string, Float32Array>()
    for (const part of new Set(shapes.flatMap(([, , , parts]) => parts))) {
      const attr = mesh(part)?.geometry.getAttribute('position')
      if (attr)
        original.set(part, new Float32Array(attr.array))
    }
    const surface = mesh('Skin')!.geometry
    const baseNormal = new Float32Array(surface.getAttribute('normal').array)
    for (const [name, control, amount, parts] of shapes) {
      rig.apply({ ...rest, [control]: amount })
      for (const part of parts) {
        const base = original.get(part)
        if (!base)
          continue
        const geometry = mesh(part)!.geometry
        targets.push({
          name,
          part,
          weight: animated ? 0 : Math.max(0, pose[control] * amount),
          positions: delta(geometry.getAttribute('position').array, base),
          normals: part === 'Skin' ? delta(geometry.getAttribute('normal').array, baseNormal) : undefined,
        })
      }
    }
    return { offset, rotation, nodes, targets, skin: original.get('Skin')! }
  }
  finally {
    rig.apply(pose)
  }
}

export async function expressionFile(load: () => Promise<Blob>, outfit: Outfit, object: Object3D, rig: ReturnType<typeof faceRig>, pose: Pose, take?: Take) {
  // Generate an animated rig from the neutral bind pose. Always restore
  // before the first await, including if the user leaves mid-download.
  const frame = snapshot(object, rig, pose, !!take)
  const source = await assemble(await load(), outfit.body, take ? outfit.offset : frame.offset, outfit.scale, outfit.hair, frame.skin, outfit)
  const { json: doc, binary } = await readGLB<Head>(source)
  const views = doc.bufferViews.map(({ byteOffset = 0, byteLength }) => binary.slice(byteOffset, byteOffset + byteLength))
  const root = doc.nodes.find(node => node.name === 'Head')
  if (root && !take)
    root.rotation = frame.rotation
  for (const { name, rotation, translation } of take ? [] : frame.nodes) {
    const node = doc.nodes.find(n => n.name === name)!
    node.translation = translation
    node.rotation = rotation
  }
  function attribute(data: Float32Array) {
    const bufferView = views.push(bytes(data)) - 1
    doc.bufferViews.push({ buffer: 0, byteLength: data.byteLength })
    return doc.accessors.push({
      bufferView,
      type: 'VEC3',
      componentType: 5126,
      count: data.length / 3,
      ...bounds(data),
    }) - 1
  }
  for (const { name, part, weight, positions, normals } of frame.targets) {
    const mesh = doc.meshes.find(m => m.name === part)!
    const primitive = mesh.primitives[0]
    const extra = mesh.extras ??= {}
    const names = extra.targetNames ??= []
    const weights = mesh.weights ??= []
    const targets = primitive.targets ??= []
    names.push(name)
    weights.push(weight)
    targets.push({ POSITION: attribute(positions), ...(normals && { NORMAL: attribute(normals) }) })
  }
  if (take) {
    animateHead(doc, views, rig, take, (key, p) => {
      const [, control, amount] = shapes.find(([name]) => name === key)!
      return Math.max(0, p[control] * amount)
    })
  }
  return pack(doc, views)
}
