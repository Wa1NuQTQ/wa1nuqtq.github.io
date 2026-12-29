import type { Group } from 'three'
import type { HairStyle } from './strands.ts'
import { readGLB } from './assemble.ts'

interface Document {
  scene?: number
  scenes?: { extras?: { environment?: string } }[]
  meshes: { name: string, primitives: { attributes: { POSITION: number, TEXCOORD_0?: number, COLOR_0?: number }, indices?: number, material: number, targets?: unknown[] }[] }[]
  accessors: { componentType: number, count: number, type: string, bufferView: number, byteOffset?: number }[]
  bufferViews: { byteOffset?: number, byteLength: number, byteStride?: number }[]
  buffers: { uri?: string }[]
  images: { uri?: string, bufferView: number }[]
  textures: { source: number }[]
  materials: { pbrMetallicRoughness?: { baseColorTexture?: { index: number } } }[]
  nodes: { name?: string, mesh?: number }[]
}

export type LoadLight = (reference: unknown) => Promise<Blob | undefined>

export class WebGLUnavailable extends Error {}

// Check once, before requesting a public model. Some browsers expose the
// WebGL2 constructor even when their GPU or browser policy blocks contexts.
let available: boolean | undefined
export function canPreview3D() {
  if (available === undefined) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
    available = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return available
}

export interface Outfit extends HairStyle {
  body: Group | null
  offset: [number, number, number]
  scale: number
  skin?: Float32Array
  hair: boolean
}

// Only accept original self-contained heads. Reattaching a second body to
// a previously composed scene would apply scale and translation twice.
export async function inspectHead(file: Blob) {
  const { json, binary } = await readGLB<Document>(file)
  const skin = json.meshes.find(m => m.name === 'Skin')
  if (!skin || !json.nodes.some(node => node.name === 'Skin' && json.meshes[node.mesh!] === skin)
    || json.buffers.length !== 1 || json.buffers[0].uri || !json.images.length
    || json.images.some(m => m.uri) || json.nodes.some(n => n.name === 'Body') || skin.primitives[0].targets?.length) {
    throw new Error('请选择 OneCap 原始头模。')
  }
  const attr = json.accessors[skin.primitives[0].attributes.POSITION]
  const view = json.bufferViews[attr.bufferView]
  const start = view.byteOffset ?? 0
  if (attr.type !== 'VEC3' || attr.componentType !== 5126 || attr.byteOffset || view.byteStride
    || attr.count * 12 !== view.byteLength || start + view.byteLength > binary.size) {
    throw new Error('头模顶点格式不支持。')
  }
  const positions = new Float32Array(await binary.slice(start, start + view.byteLength).arrayBuffer())
  const surface = skin.primitives[0]
  // Sample the lower face only when attaching a body. Using its albedo
  // avoids baking the illumination of a particular view into the hands.
  async function handColor() {
    const tex = json.materials[surface.material]?.pbrMetallicRoughness?.baseColorTexture
    const channel = surface.attributes.TEXCOORD_0
    if (channel == null || !tex)
      return
    const uv = json.accessors[channel]
    const uvs = json.bufferViews[uv.bufferView]
    const map = json.bufferViews[json.images[json.textures[tex.index].source].bufferView]
    const offset = (uvs.byteOffset ?? 0) + (uv.byteOffset ?? 0)
    const coords = new Float32Array(await binary.slice(offset, offset + uv.count * 8).arrayBuffer())
    const bitmap = await createImageBitmap(binary.slice(map.byteOffset ?? 0, (map.byteOffset ?? 0) + map.byteLength))
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bitmap, 0, 0, 128, 128)
    bitmap.close()
    const { data } = ctx.getImageData(0, 0, 128, 128)
    const rgb = [0, 0, 0]
    let count = 0
    for (let i = 0; i < uv.count; i++) {
      const x = Math.abs(positions[3 * i])
      const y = positions[3 * i + 1]
      if (x < 0.028 || x > 0.05 || y < 0.236 || y > 0.276 || positions[3 * i + 2] < 0.07)
        continue
      const j = 4 * (Math.floor(128 * coords[2 * i]) + 128 * Math.floor(128 * coords[2 * i + 1]))
      if (data[j + 3] > 0) {
        for (let k = 0; k < 3; k++)
          rgb[k] += data[j + k]
        count++
      }
    }
    if (count)
      return `#${rgb.map(c => Math.round(c / count).toString(16).padStart(2, '0')).join('')}`
  }
  const eyes = ['left_eye', 'right_eye'].every(name => json.meshes.some(m => m.name === name))
  const strands = json.meshes.find(m => m.name === 'Hair')?.primitives[0]
  const indices = strands && json.accessors[strands.indices!]
  const color = strands && json.accessors[strands.attributes.COLOR_0!]
  const lightHair = !!indices && indices.componentType === 5125 && indices.count > 500000 && color?.componentType === 5121
  const environment = json.scenes?.[json.scene ?? 0]?.extras?.environment
  return { positions, hair: !!strands, lightHair, eyes, handColor, environment }
}

// Work in metres, with the anatomical crown (not the hairstyle) at height.
// Only tuck the existing shoulder skirt under the jacket, without cutting
// triangles, changing UVs, or modifying the source used by head-only exports.
export function collar(positions: Float32Array, height: number) {
  const scale = (height / 172) ** 0.32
  let crown = -Infinity
  for (let i = 1; i < positions.length; i += 3)
    crown = Math.max(crown, positions[i])
  const neck = crown - 0.255 / scale
  let left = Infinity
  let right = -Infinity
  let front = -Infinity
  let back = Infinity
  for (let i = 0; i < positions.length; i += 3) {
    if (Math.abs(positions[i + 1] - neck) < 0.009) {
      left = Math.min(left, positions[i])
      right = Math.max(right, positions[i])
      front = Math.max(front, positions[i + 2])
      back = Math.min(back, positions[i + 2])
    }
  }
  const x = (right + left) / 2
  const z = (front + back) / 2
  if (!Number.isFinite(x + z))
    throw new Error('缺少可用于对齐衣领的颈部。')
  const offset: Outfit['offset'] = [-x * scale, height / 100 - crown * scale, -z * scale]
  const skin = positions.slice()
  const radius = 0.063 * (height / 172) ** 0.63 / scale
  for (let i = 0; i < skin.length; i += 3) {
    const t = Math.min(1, Math.max(0, (neck + 0.024 - skin[i + 1]) / 0.024))
    if (!t)
      continue
    const dx = skin[i] - x
    const dz = skin[i + 2] - z
    const ratio = Math.min(1, radius / Math.hypot(dx, dz))
    const k = 1 + (ratio - 1) * t * t * (3 - 2 * t)
    skin[i] = x + dx * k
    skin[i + 2] = z + dz * k
  }
  return { skin, scale, offset }
}
