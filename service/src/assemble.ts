import type { BufferGeometry, Mesh, MeshStandardMaterial, Object3D } from 'three'

// Only fields edited in the static OneCap scene. Keep the rest (including
// punctual lights, cornea extensions and packed textures) exactly as supplied.
interface Head {
  buffers: { byteLength: number }[]
  bufferViews: { buffer: number, byteOffset?: number, byteLength: number }[]
  accessors: { bufferView: number, componentType: number, count: number, type: string, min?: number[], max?: number[] }[]
  images?: { bufferView: number }[]
  materials: object[]
  meshes: { name: string, primitives: { attributes: Record<string, number>, indices: number, material: number }[] }[]
  nodes: { name?: string, mesh?: number, children?: number[], matrix?: number[], translation?: number[], scale?: number[] }[]
  scenes: { nodes: number[] }[]
  scene: number
}

const magic = 0x46546C67
const jsonChunk = 0x4E4F534A
const binChunk = 0x004E4942

// Read the metadata without allocating another copy of the hair buffers.
export async function readGLB<T>(source: Blob) {
  const header = new DataView(await source.slice(0, 20).arrayBuffer())
  const end = 20 + header.getUint32(12, true)
  if (header.getUint32(0, true) !== magic || header.getUint32(4, true) !== 2
    || header.getUint32(8, true) !== source.size || header.getUint32(16, true) !== jsonChunk
    || end + 8 > source.size) {
    throw new Error('无法读取 GLB 模型。')
  }
  const bin = new DataView(await source.slice(end, end + 8).arrayBuffer())
  if (bin.getUint32(4, true) !== binChunk || end + 8 + bin.getUint32(0, true) !== source.size)
    throw new Error('模型数据不完整。')
  const json: T = JSON.parse(await source.slice(20, end).text())
  return { json, binary: source.slice(end + 8) }
}

function retain<T>(items: T[], keep: (item: T, index: number) => boolean) {
  const indices: number[] = []
  let count = 0
  items.forEach((item, index) => {
    if (keep(item, index)) {
      indices[index] = count
      items[count++] = item
    }
  })
  items.length = count
  return (index: number) => indices[index]
}

function stripHair(doc: Head) {
  // A hair mesh can sit between eyes and teeth. Dropping only the node
  // would still ship millions of vertices. Preserve shared eye accessors.
  const nodeIndex = retain(doc.nodes, node => node.mesh == null || doc.meshes[node.mesh].name !== 'Hair')
  const children = (ids: number[]) => ids.map(nodeIndex).filter(i => i != null)
  const meshIndex = retain(doc.meshes, mesh => mesh.name !== 'Hair')
  for (const scene of doc.scenes)
    scene.nodes = children(scene.nodes)
  for (const node of doc.nodes) {
    if (node.children)
      node.children = children(node.children)
    if (node.mesh != null)
      node.mesh = meshIndex(node.mesh)
  }
  const parts = doc.meshes.flatMap(mesh => mesh.primitives)
  const materials = new Set(parts.map(p => p.material))
  const accessors = new Set(parts.flatMap(p => [p.indices, ...Object.values(p.attributes)]))
  const materialIndex = retain(doc.materials, (_, i) => materials.has(i))
  const accessorIndex = retain(doc.accessors, (_, i) => accessors.has(i))
  for (const p of parts) {
    p.material = materialIndex(p.material)
    p.indices = accessorIndex(p.indices)
    for (const key in p.attributes)
      p.attributes[key] = accessorIndex(p.attributes[key])
  }
  const references = [...doc.accessors, ...doc.images ?? []]
  const views = new Set(references.map(item => item.bufferView))
  const viewIndex = retain(doc.bufferViews, (_, i) => views.has(i))
  for (const item of references)
    item.bufferView = viewIndex(item.bufferView)
}

function bytes(array: ArrayBufferView) {
  return new Blob([new Uint8Array(array.buffer as ArrayBuffer, array.byteOffset, array.byteLength)])
}

function bounds(positions: ArrayLike<number>) {
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i++) {
    const axis = i % 3
    min[axis] = Math.min(min[axis], positions[i])
    max[axis] = Math.max(max[axis], positions[i])
  }
  return { min, max }
}

function addBody(doc: Head, views: Blob[], body: Object3D) {
  const children: number[] = []
  const materials = new Map<MeshStandardMaterial, number>()
  function attribute(array: Float32Array | Uint16Array | Uint32Array, size: number) {
    const bufferView = views.push(bytes(array)) - 1
    doc.bufferViews.push({ buffer: 0, byteLength: array.byteLength })
    return doc.accessors.push({
      bufferView,
      componentType: size > 1 ? 5126 : array.BYTES_PER_ELEMENT === 2 ? 5123 : 5125,
      type: size === 1 ? 'SCALAR' : `VEC${size}`,
      count: array.length / size,
      ...(size === 3 && bounds(array)),
    }) - 1
  }
  body.updateMatrixWorld(true)
  body.traverse((item) => {
    if (!('isMesh' in item))
      return
    const { name, geometry, material, matrixWorld } = item as Mesh<BufferGeometry, MeshStandardMaterial>
    if (!materials.has(material)) {
      materials.set(material, doc.materials.push({
        name: material.name || name,
        doubleSided: material.side === 2,
        pbrMetallicRoughness: {
          baseColorFactor: [...material.color.toArray(), material.opacity],
          metallicFactor: material.metalness,
          roughnessFactor: material.roughness,
        },
      }) - 1)
    }
    const { position, normal, uv } = geometry.attributes
    const attributes = {
      POSITION: attribute(position.array as Float32Array, 3),
      NORMAL: attribute(normal.array as Float32Array, 3),
      ...(uv && { TEXCOORD_0: attribute(uv.array as Float32Array, 2) }),
    }
    const indices = attribute(geometry.index!.array as Uint16Array | Uint32Array, 1)
    const mesh = doc.meshes.push({ name, primitives: [{ attributes, indices, material: materials.get(material)! }] }) - 1
    children.push(doc.nodes.push({ name, mesh, matrix: matrixWorld.toArray() }) - 1)
  })
  return doc.nodes.push({ name: 'Body', children }) - 1
}

function pack(doc: Head, views: Blob[]) {
  const parts: BlobPart[] = []
  let length = 0
  views.forEach((data, id) => {
    doc.bufferViews[id].byteOffset = length
    const padding = (4 - data.size % 4) % 4
    parts.push(data, new Uint8Array(padding))
    length += data.size + padding
  })
  doc.buffers[0].byteLength = length
  const text = new TextEncoder().encode(JSON.stringify(doc))
  const spaces = new Uint8Array((4 - text.length % 4) % 4).fill(0x20)
  const size = text.length + spaces.length
  return new Blob([
    new Uint32Array([magic, 2, 28 + size + length, size, jsonChunk]),
    text,
    spaces,
    new Uint32Array([length, binChunk]),
    ...parts,
  ], { type: 'model/gltf-binary' })
}

export async function assemble(source: Blob, body: Object3D | null, offset: [number, number, number], scale: number, hair: boolean, skin?: Float32Array) {
  const transform = scale !== 1 || offset.some(v => v !== 0)
  if (!body && !skin && !transform && hair)
    return source
  const { json: doc, binary } = await readGLB<Head>(source)
  if (!hair && doc.meshes.some(mesh => mesh.name === 'Hair'))
    stripHair(doc)
  const views = doc.bufferViews.map(({ byteOffset = 0, byteLength }) => binary.slice(byteOffset, byteOffset + byteLength))
  if (skin) {
    const surface = doc.meshes.find(mesh => mesh.name === 'Skin')!
    const positions = doc.accessors[surface.primitives[0].attributes.POSITION]
    if (positions.count * 3 !== skin.length || views[positions.bufferView].size !== skin.byteLength)
      throw new Error('衣领与头模尺寸不匹配。')
    views[positions.bufferView] = bytes(skin)
    Object.assign(positions, bounds(skin))
  }
  const scene = doc.scenes[doc.scene]
  if (transform) {
    const head = doc.nodes.push({ name: 'Head', children: scene.nodes, translation: offset, scale: [scale, scale, scale] }) - 1
    scene.nodes = [head]
  }
  if (body)
    scene.nodes.push(addBody(doc, views, body))
  return pack(doc, views)
}
