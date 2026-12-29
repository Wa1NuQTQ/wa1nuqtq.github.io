import { crc32 } from './texture-maps.ts'

// SwiftCap bundles are produced by zip -0 -X. Only slice the three stored
// entries we generate. Never inflate user data, follow paths or load an MTL URL.
export async function facePack(zip: Blob) {
  const bad = () => new Error('请选择 SwiftCap 下载的原始 ZIP。')
  if (zip.size < 100 || zip.size > 64 * 1024 * 1024)
    throw bad()
  const entries = new Map<string, Blob>()
  const formats = new Map([['mesh.obj', 'text/plain'], ['diffuse.png', 'image/png'], ['diffuse.mtl', 'text/plain']])
  const tail = new DataView(await zip.slice(-22).arrayBuffer())
  if (tail.getUint32(0, true) !== 0x06054B50 || tail.getUint16(10, true) !== formats.size)
    throw bad()
  const directory = tail.getUint32(16, true)
  if (directory + tail.getUint32(12, true) !== zip.size - 22)
    throw bad()
  let offset = 0
  for (let i = 0; i < formats.size; i++) {
    const header = new DataView(await zip.slice(offset, offset + 64).arrayBuffer())
    if (header.byteLength < 40 || header.getUint32(0, true) !== 0x04034B50 || header.getUint32(6, true) !== 0)
      throw bad()
    const size = header.getUint32(18, true)
    const length = header.getUint16(26, true)
    if (length > 32 || !size || size !== header.getUint32(22, true))
      throw bad()
    const name = new TextDecoder().decode(header.buffer.slice(30, 30 + length))
    offset += 30 + length + header.getUint16(28, true)
    if (!formats.has(name) || entries.has(name) || offset + size > directory)
      throw bad()
    const part = zip.slice(offset, offset + size, formats.get(name))
    if (header.getUint32(14, true) !== crc32(new Uint8Array(await part.arrayBuffer())))
      throw bad()
    entries.set(name, part)
    offset += size
  }
  if (offset !== directory)
    throw bad()
  const image = new DataView(await entries.get('diffuse.png')!.slice(0, 24).arrayBuffer())
  if (image.byteLength < 24 || image.getUint32(0) !== 0x89504E47 || image.getUint32(16) > 8192 || image.getUint32(20) > 8192)
    throw bad()
  return entries
}
