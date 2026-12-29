// Keep Hair in the middle, with a shared triangle index and a texture after
// it. A test that only removes the final mesh would miss broken references.
export function fixture(image = new Uint8Array([15, 16, 17, 18]), height = 1) {
  const names = ['Skin', 'Hair', 'Eye']
  const triangle = new Float32Array([0, 0, 0, 1, 0, 0, 0, height, 0])
  const payload = [new Uint32Array([0, 1, 2]), triangle, new Float32Array(900), triangle, image]
  let size = 0
  const bufferViews = payload.map(({ byteLength }) => {
    const view = { buffer: 0, byteOffset: size, byteLength }
    size += byteLength
    return view
  })
  const pad = new Uint8Array((4 - size % 4) % 4)
  size += pad.byteLength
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
        max: [1, height, 0],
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
    pad,
  ])
}
