import type { BufferAttribute, Object3D } from 'three'
import type { Pose } from './pose'
import { Euler, Mesh, Vector3 } from 'three'

const splitLashes = ['left_upper_lashes', 'left_lower_lashes', 'right_upper_lashes', 'right_lower_lashes']
const fibers = ['left_brow', 'right_brow', 'Mustache', 'Beard']
// OneCap's new brow / lash / beard fibres are tubes of 9 hexagonal rings.
const perFiber = 9 * 6

// This rig targets the split, UV-seamed Skin in a OneCap GLB. Never apply
// indexed landmarks to an arbitrary imported head or a different topology.
export function canPose(object: Object3D) {
  const count = (name: string) => (object.getObjectByName(name) as Mesh | undefined)?.geometry?.getAttribute('position')?.count
  const lids = count('Eyelashes') === 4032 || splitLashes.every((part) => {
    const n = count(part) ?? 0
    return n >= 2 * perFiber && n % perFiber === 0
  })
  return count('Skin') === 12608 && lids && count('Tearline') === 84
    && count('left_eye') === 385 && count('right_eye') === 385
}

function smooth(a: number, b: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const gaussian = (x: number, width: number) => Math.exp(-((x / width) ** 2))

// A Euclidean falloff would move both lips together when the mouth is
// closed. Follow edges from each lip instead, welding only duplicate UVs.
function lipWeights(skin: Mesh, base: Float32Array) {
  const links: number[][] = Array.from({ length: base.length / 3 }, () => [])
  const faces = skin.geometry.index!.array
  const ids = new Map<string, number>()
  const weld = links.map((_, i) => {
    const key = base.subarray(i * 3, i * 3 + 3).join()
    if (!ids.has(key))
      ids.set(key, i)
    return ids.get(key)!
  })
  for (let i = 0; i < faces.length; i += 3) {
    const a = weld[faces[i]]
    const b = weld[faces[i + 1]]
    const c = weld[faces[i + 2]]
    links[a].push(b, c)
    links[b].push(a, c)
    links[c].push(a, b)
  }
  function distance(mid: number, lip: number[]) {
    const queue = [mid, ...lip, ...lip.map(i => i + 6156)].map(i => weld[i])
    const result = new Float32Array(links.length).fill(22)
    for (const i of queue)
      result[i] = 0
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k]
      for (const j of links[i]) {
        if (result[j] > result[i] + 1) {
          result[j] = result[i] + 1
          queue.push(j)
        }
      }
    }
    return result
  }
  const top = distance(12331, [4582, 4643, 4641, 4651, 4655, 4660, 4666, 4635, 4631, 4625, 4621, 4615, 4564])
  const bottom = distance(12341, [4580, 4648, 4646, 4653, 4658, 4663, 4668, 4638, 4633, 4628, 4623, 4618, 4611, 4613])
  return weld.map(i => smooth(-4, 4, top[i] - bottom[i]))
}

// Old scenes have four sets of 84 ribbons. Current scenes have independent
// upper and lower lids with a person-specific number of roots.
function lidCurves(object: Object3D) {
  const combined = object.getObjectByName('Eyelashes') as Mesh | undefined
  const curves = splitLashes.map((part, k) => {
    const mesh = combined ?? object.getObjectByName(part) as Mesh
    const attr = mesh.geometry.getAttribute('position')
    const n = combined ? 84 : attr.count / perFiber
    const roots = Array.from({ length: n }, (_, i) => {
      const start = combined ? (k * n + i) * 12 : i * perFiber
      return { x: Math.abs(attr.getX(start)), y: attr.getY(start) }
    })
    return roots.sort((a, b) => a.x - b.x)
  })
  return (x: number, right: boolean, lower: boolean) => {
    const line = curves[(right ? 2 : 0) + Number(lower)]
    let a = 0
    let b = line.length - 1
    while (b - a > 1) {
      const mid = (a + b) >>> 1
      if (line[mid].x <= x)
        a = mid
      else
        b = mid
    }
    const t = Math.min(1, Math.max(0, (x - line[a].x) / Math.max(0.00001, line[b].x - line[a].x)))
    return line[a].y * (1 - t) + line[b].y * t
  }
}

const deg = Math.PI / 180
export const pivot = new Vector3(0, 0.24, 0.004)
export function headAngles(pose: Pose, result = new Euler()) {
  return result.set(-pose.pitch * deg, pose.yaw * deg, pose.tilt * deg, 'YXZ')
}
export function eyeAngles(pose: Pose, result = new Euler()) {
  return result.set(-pose.gazeY * 0.22, pose.gazeX * 0.31, 0)
}

export function faceRig(object: Object3D) {
  const rest = object.position.clone()
  const skin = object.getObjectByName('Skin') as Mesh
  const eyelid = lidCurves(object)
  const points = skin.geometry.getAttribute('position') as BufferAttribute
  const normal = skin.geometry.getAttribute('normal') as BufferAttribute
  const originalNormal = normal.array.slice()
  const weights = lipWeights(skin, points.array as Float32Array)
  const mouth = (points.getY(12331) + points.getY(12341)) * 0.5
  const width = (points.getX(4568) - points.getX(10724)) * 0.5
  const x0 = (points.getX(4568) + points.getX(10724)) * 0.5
  const rotation = new Euler()
  const eyeCenters = new Map<string, Vector3>()
  const neckWeights = new Float32Array(points.count)
  const v = new Vector3()
  const inverse = object.quaternion.clone()
  const changes: ((pose: Pose) => void)[] = []
  const restore: (() => void)[] = []
  // Deform small meshes only. Dense hair follows the rigid head transform.
  for (const name of ['Skin', 'Eyelashes', ...splitLashes, 'Tearline', 'teeth', 'gums', 'tongue']) {
    const mesh = object.getObjectByName(name)
    if (!(mesh instanceof Mesh))
      continue
    const attr = mesh.geometry.getAttribute('position')
    const pos = attr.array as Float32Array
    const base = pos.slice()
    const jaw = new Float32Array(attr.count)
    const smile = new Float32Array(pos.length)
    const pucker = new Float32Array(pos.length)
    const eyebrows = new Float32Array(attr.count)
    const blink = new Float32Array(attr.count)
    const lidDepth = new Float32Array(attr.count)
    const head = name === 'Skin'
    const lash = name === 'Eyelashes' || splitLashes.includes(name)
    for (let i = 0; i < attr.count; i++) {
      const j = i * 3
      const x = base[j]
      const y = base[j + 1]
      const z = base[j + 2]
      const a = Math.abs(x)
      if (!head && !lash && name !== 'Tearline') {
        jaw[i] = name === 'tongue' ? 0.82 : Number(i < attr.count / 2)
        continue
      }
      if (head) {
        neckWeights[i] = 1 - smooth(0.142, 0.226, y + 0.47 * Math.max(0, z - 0.02))
        const front = smooth(0.044, 0.105, z)
        const lip = 1 - smooth(0.006, 0.022, Math.abs(y - mouth))
        const face = smooth(0.0, 0.09, z) * smooth(0.14, 0.185, y)
        const center = 1 - smooth(width * 0.55, width * 1.8, Math.abs(x - x0))
        const lower = smooth(mouth + 0.012, mouth - 0.018, y)
        jaw[i] = face * (lower + (weights[i] - lower) * lip * center)
        const corner = (gaussian(x - width, 0.013) + gaussian(x + width, 0.013)) * gaussian(y - mouth, 0.018) * front
        const cheek = gaussian(a - 0.032, 0.021) * gaussian(y - mouth - 0.022, 0.024) * front
        smile[j] = Math.tanh(x / 0.014) * 0.005 * corner
        smile[j + 1] = 0.0052 * corner + 0.003 * cheek
        smile[j + 2] = -0.004 * corner
        const lips = gaussian(x - x0, width * 1.22) * gaussian(y - mouth, 0.015) * front
        pucker[j] = -0.38 * (x - x0) * lips
        pucker[j + 1] = (y - mouth) * 0.37 * lips
        pucker[j + 2] = 0.008 * lips
        eyebrows[i] = 0.008 * gaussian(a - 0.032, 0.025) * gaussian(y - 0.325, 0.014) * smooth(0.067, 0.102, z)
      }

      if (y < 0.269 || y > 0.326 || z < 0.088 || a > 0.055 || a < 0.01)
        continue
      const root = name === 'Eyelashes' ? j - j % 36 : lash ? j - j % (3 * perFiber) : j
      const xLid = Math.abs(base[root])
      const top = eyelid(xLid, x < 0, false)
      const bottom = eyelid(xLid, x < 0, true)
      const upper = name === 'Eyelashes'
        ? Math.floor(i / 1008) % 2 === 0
        : lash ? name.includes('_upper_') : name !== 'Tearline' && y > (top + bottom) / 2
      const edge = upper ? top : bottom
      const taper = smooth(0.014, 0.024, xLid) * smooth(0.052, 0.044, xLid)
      const falloff = head ? gaussian(y - edge, upper ? 0.010 : 0.007) * smooth(0.092, 0.106, z) : 1
      const gap = Math.max(0, top - bottom) * taper
      blink[i] = (upper ? -0.83 : 0.26) * gap * falloff
      lidDepth[i] = (upper ? 0.0017 : 0.0007) * taper * falloff
      if (lash && upper)
        blink[i] -= (y - base[root + 1]) * 1.22
    }
    changes.push((pose) => {
      const angle = pose.jaw * 0.178
      const sin = Math.sin(angle)
      const cos = Math.cos(angle) - 1
      for (let i = 0; i < attr.count; i++) {
        const j = i * 3
        const x = base[j]
        const y = base[j + 1]
        const z = base[j + 2]
        const close = x > 0 ? pose.blinkL : pose.blinkR
        const h = y - mouth - 0.037
        const d = z - 0.012
        pos[j] = x + smile[j] * pose.smile + pucker[j] * pose.pucker
        pos[j + 1] = y + jaw[i] * (cos * h - sin * d) + smile[j + 1] * pose.smile
          + pucker[j + 1] * pose.pucker + eyebrows[i] * pose.brows + blink[i] * close
        pos[j + 2] = z + jaw[i] * (sin * h + cos * d) + smile[j + 2] * pose.smile
          + pucker[j + 2] * pose.pucker + lidDepth[i] * close
        if (head && neckWeights[i]) {
          v.fromArray(base, j).sub(pivot).applyQuaternion(inverse).add(pivot)
          pos[j] += (v.x - x) * neckWeights[i]
          pos[j + 1] += (v.y - y) * neckWeights[i]
          pos[j + 2] += (v.z - z) * neckWeights[i]
        }
      }
      attr.needsUpdate = true
      if (head) {
        if (pose.jaw || pose.smile || pose.brows || pose.pucker || pose.blinkL || pose.blinkR || pose.tilt || pose.pitch || pose.yaw) {
          mesh.geometry.computeVertexNormals()
        }
        else {
          normal.array.set(originalNormal)
          normal.needsUpdate = true
        }
      }
    })
    restore.push(() => {
      pos.set(base)
      attr.needsUpdate = true
    })
  }

  // Carry each fibre with the nearest skin vertex at its root. Only the
  // displacement is inherited, so the tube never flattens during a smile.
  const restSkin = new Float32Array(points.array)
  for (const name of fibers) {
    const part = object.getObjectByName(name)
    if (!(part instanceof Mesh))
      continue
    const attr = part.geometry.getAttribute('position')
    if (attr.count % perFiber)
      continue
    const base = new Float32Array(attr.array)
    const roots = new Uint32Array(attr.count / perFiber)
    for (let k = 0; k < roots.length; k++) {
      const j = k * perFiber * 3
      let nearest = Infinity
      for (let i = 0; i < restSkin.length; i += 3) {
        const d = (base[j] - restSkin[i]) ** 2 + (base[j + 1] - restSkin[i + 1]) ** 2 + (base[j + 2] - restSkin[i + 2]) ** 2
        if (d < nearest) {
          nearest = d
          roots[k] = i
        }
      }
    }
    changes.push(() => {
      for (let k = 0; k < roots.length; k++) {
        const i = roots[k]
        const dx = points.array[i] - restSkin[i]
        const dy = points.array[i + 1] - restSkin[i + 1]
        const dz = points.array[i + 2] - restSkin[i + 2]
        for (let j = k * perFiber * 3; j < (k + 1) * perFiber * 3; j += 3) {
          attr.array[j] = base[j] + dx
          attr.array[j + 1] = base[j + 1] + dy
          attr.array[j + 2] = base[j + 2] + dz
        }
      }
      attr.needsUpdate = true
    })
    restore.push(() => {
      attr.array.set(base)
      attr.needsUpdate = true
    })
  }

  for (const name of ['left_eye', 'right_eye']) {
    const shell = object.getObjectByName(`${name}_cornea`)
    if (!(shell instanceof Mesh))
      continue
    shell.geometry.computeBoundingBox()
    const center = shell.geometry.boundingBox!.getCenter(new Vector3())
    for (const node of [shell, object.getObjectByName(name)!]) {
      eyeCenters.set(node.name, center)
      changes.push((pose) => {
        eyeAngles(pose, node.rotation)
        node.position.copy(center).applyQuaternion(node.quaternion).negate().add(center)
      })
      restore.push(() => {
        node.quaternion.identity()
        node.position.set(0, 0, 0)
      })
    }
  }
  return {
    eyeCenters,
    neckWeights,
    apply(pose: Pose) {
      object.quaternion.setFromEuler(headAngles(pose, rotation))
      inverse.copy(object.quaternion).invert()
      object.position.copy(pivot).applyQuaternion(object.quaternion).negate().add(pivot).multiplyScalar(object.scale.x).add(rest)
      for (const change of changes)
        change(pose)
    },
    reset() {
      for (const reset of restore)
        reset()
      normal.array.set(originalNormal)
      normal.needsUpdate = true
      object.quaternion.identity()
      object.position.copy(rest)
    },
  }
}
