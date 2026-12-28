import { Color, Matrix3, Matrix4, Quaternion, Vector3 } from 'three'
import { readGLB } from './assemble.ts'

interface Texture { index: number }
interface Material {
  name?: string
  pbrMetallicRoughness?: {
    baseColorFactor?: number[]
    baseColorTexture?: Texture
    metallicRoughnessTexture?: Texture
    roughnessFactor?: number
    metallicFactor?: number
  }
  normalTexture?: Texture
  extensions?: {
    KHR_materials_transmission?: { transmissionFactor?: number }
    KHR_materials_specular?: { specularTexture?: Texture }
  }
}

interface GLB {
  scene: number
  scenes: { nodes: number[] }[]
  nodes: { mesh?: number, children?: number[], matrix?: number[], translation?: number[], rotation?: number[], scale?: number[] }[]
  meshes: { name?: string, primitives: { attributes: Record<string, number>, indices?: number, material?: number, mode?: number }[] }[]
  materials: Material[]
  textures: { source: number }[]
  images?: { bufferView: number, mimeType: string }[]
  bufferViews: { byteLength: number, byteOffset?: number, byteStride?: number }[]
  accessors: { bufferView: number, count: number, type: 'SCALAR' | 'VEC2' | 'VEC3' | 'VEC4', componentType: number, normalized?: boolean, byteOffset?: number }[]
}

const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const arrays = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const divisor: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }

export function filename(name: string) {
  return name.replace(/[^\w-]/g, '_') || 'OneCap'
}

// Read the static, self-contained assets produced by OneCap and the body
// assembler. Keep the original embedded images and never follow external URIs.
export async function surfaces(glb: Blob, mapsOnly: boolean) {
  const { json, binary } = await readGLB<GLB>(glb)
  const images = (json.images ?? []).map(({ bufferView, mimeType }, i) => {
    const { byteOffset = 0, byteLength } = json.bufferViews[bufferView]
    const blob = binary.slice(byteOffset, byteOffset + byteLength, mimeType)
    const suffix = mimeType === 'image/jpeg' ? 'jpg' : /^image\/(png|webp|avif)$/.exec(mimeType)?.[1]
    if (!suffix)
      throw new Error('无法读取内嵌贴图。')
    return { blob, suffix, path: `textures/${i + 1}.${suffix}` }
  })
  const materials = (json.materials ?? []).map((mat, index) => {
    const name = filename(mat.name ?? 'Material')
    const pbr = mat.pbrMetallicRoughness ?? {}
    function image(texture: Texture | undefined, role: string) {
      if (!texture)
        return
      const i = json.textures[texture.index].source
      const entry = images[i]
      entry.path = `textures/${name}_${role}_${i + 1}.${entry.suffix}`
      return entry
    }
    const map = image(pbr.baseColorTexture, 'BaseColor')
    const normalMap = image(mat.normalTexture, 'Normal')
    const specular = mat.extensions?.KHR_materials_specular?.specularTexture
    image(pbr.metallicRoughnessTexture, specular && specular.index === pbr.metallicRoughnessTexture?.index ? 'ORM_Specular' : 'MetallicRoughness')
    const transmission = mat.extensions?.KHR_materials_transmission?.transmissionFactor ?? 0
    return {
      name: `${name}_${index + 1}`,
      map,
      normalMap,
      color: new Color().fromArray(pbr.baseColorFactor ?? [1, 1, 1]),
      opacity: (1 - transmission) * (pbr.baseColorFactor?.[3] ?? 1),
      roughness: pbr.roughnessFactor ?? 1,
      metallic: pbr.metallicFactor ?? 1,
    }
  })

  const bytes = mapsOnly ? new ArrayBuffer(0) : await binary.arrayBuffer()
  function attribute(index: number) {
    const accessor = json.accessors[index]
    const view = json.bufferViews[accessor.bufferView]
    const Type = arrays[accessor.componentType as keyof typeof arrays]
    const width = components[accessor.type]
    const stride = view.byteStride ? view.byteStride / Type.BYTES_PER_ELEMENT : width
    const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
    const raw = new Type(bytes, offset, (accessor.count - 1) * stride + width)
    const scale = accessor.normalized ? divisor[accessor.componentType] : 1
    return (i: number, channel = 0) => raw[i * stride + channel] / scale
  }

  function partsAt(index: number, matrix: Matrix4) {
    const mesh = json.meshes[index]
    return mesh.primitives.map(({ attributes, indices, material, mode }) => {
      if (mode != null && mode !== 4)
        throw new Error('只能导出三角网格。')
      const vertices = json.accessors[attributes.POSITION].count
      const count = indices == null ? vertices : json.accessors[indices].count
      const indexAt = indices == null ? (i: number) => i : attribute(indices)
      const reversed = matrix.determinant() < 0
      const normalMatrix = new Matrix3().getNormalMatrix(matrix)
      const position = attribute(attributes.POSITION)
      const normal = attributes.NORMAL == null ? null : attribute(attributes.NORMAL)
      const color = attributes.COLOR_0 == null ? null : attribute(attributes.COLOR_0)
      const v = new Vector3()
      const c = new Color()
      return {
        name: filename(mesh.name ?? `Part_${index}`),
        material: material == null ? undefined : materials[material],
        vertices,
        count,
        point: (i: number) => v.set(position(i), position(i, 1), position(i, 2)).applyMatrix4(matrix),
        normal: normal && ((i: number) => v.set(normal(i), normal(i, 1), normal(i, 2)).applyNormalMatrix(normalMatrix)),
        uv: attributes.TEXCOORD_0 == null ? null : attribute(attributes.TEXCOORD_0),
        color: color && ((i: number) => c.setRGB(color(i), color(i, 1), color(i, 2))),
        indexAt: reversed ? (i: number) => indexAt(i + [0, 1, -1][i % 3]) : indexAt,
      }
    })
  }
  const parts: ReturnType<typeof partsAt> = []

  // Apply parent transforms as well: the head and clothing have independent
  // local coordinate frames in the assembled GLB.
  function visit(index: number, parent: Matrix4) {
    const node = json.nodes[index]
    const matrix = node.matrix
      ? new Matrix4().fromArray(node.matrix)
      : new Matrix4().compose(
          new Vector3().fromArray(node.translation ?? [0, 0, 0]),
          new Quaternion().fromArray(node.rotation ?? [0, 0, 0, 1]),
          new Vector3().fromArray(node.scale ?? [1, 1, 1]),
        )
    matrix.premultiply(parent)
    if (node.mesh != null)
      parts.push(...partsAt(node.mesh, matrix))
    for (const child of node.children ?? [])
      visit(child, matrix)
  }
  if (!mapsOnly) {
    for (const index of json.scenes[json.scene ?? 0].nodes)
      visit(index, new Matrix4())
  }
  return { images, materials, parts }
}
export type Model = Awaited<ReturnType<typeof surfaces>>
