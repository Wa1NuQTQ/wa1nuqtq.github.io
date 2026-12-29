interface MapFile {
  path: string
  blob: Blob
}

const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
const channels = ['AO', 'Roughness', 'Metallic', 'Specular']
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let bit = 0; bit < 8; bit++)
    i = (i >>> 1) ^ (i & 1 ? 0xEDB88320 : 0)
  return i
})

export function crc32(bytes: Uint8Array) {
  let crc = -1
  for (const value of bytes)
    crc = crcTable[(crc ^ value) & 255] ^ (crc >>> 8)
  return ~crc >>> 0
}

function chunk(tag: string, data = new Uint8Array()) {
  const block = new Uint8Array(data.length + 12)
  const view = new DataView(block.buffer)
  view.setUint32(0, data.length)
  block.set(new TextEncoder().encode(tag), 4)
  block.set(data, 8)
  view.setUint32(block.length - 4, crc32(block.subarray(4, -4)))
  return block
}

// Only decode OneCap's non-interlaced 8-bit RGBA layout. Local GLBs are
// untrusted, so bound both the input and the inflated scanlines.
async function scanlines(blob: Blob) {
  if (blob.size < 57 || blob.size > 68 * 1024 * 1024)
    return
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const view = new DataView(bytes.buffer)
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
  if (!signature.every((v, i) => v === bytes[i]) || !width || !height || width > 4096 || height > 4096
    || view.getUint32(8) !== 13 || tag(8) !== 'IHDR'
    || ![8, 6, 0, 0, 0].every((value, i) => value === bytes[24 + i])) {
    return
  }

  const data: BlobPart[] = []
  let ended = false
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const size = view.getUint32(offset)
    const end = offset + size + 8
    if (end + 4 > bytes.length || view.getUint32(end) !== crc32(bytes.subarray(offset + 4, end)))
      return
    const type = tag(offset)
    if (type === 'IDAT' && size > 0) {
      if (data.length >= 4096)
        return
      data.push(bytes.subarray(offset + 8, end))
    }
    if (type === 'IEND') {
      ended = size === 0
      break
    }
    offset = end + 4
  }
  if (!ended || !data.length)
    return

  const stride = 1 + width * 4
  const rows = new Uint8Array(stride * height)
  let offset = 0
  await new Blob(data).stream().pipeThrough(new DecompressionStream('deflate')).pipeTo(new WritableStream({
    write(bytes) {
      rows.set(bytes, offset)
      offset += bytes.length
    },
  }))
  if (offset !== rows.length)
    return
  for (let y = 0; y < height; y++) {
    if (rows[y * stride] > 4)
      return
  }
  return { header: bytes.slice(16, 29), width, height, rows }
}

export async function splitMaps(images: MapFile[]): Promise<MapFile[]> {
  const map = images.find(image => /^textures\/Skin_ORM_Specular_\d+\.png$/.test(image.path))
  if (!map)
    return []
  try {
    const decoded = await scanlines(map.blob)
    if (!decoded)
      return []
    const { header, width, height, rows } = decoded
    header[9] = 0 // PNG grayscale
    const gray = new Uint8Array((width + 1) * height)
    const maps = []
    // All five PNG filters predict from the same channel in adjacent pixels.
    // Retaining each row's filter byte lets us separate the filtered samples
    // directly, preserving RGB even when the specular (alpha) channel is zero.
    for (const [channel, name] of channels.entries()) {
      let output = 0
      for (let row = 0; row < rows.length; row += 4 * width + 1) {
        gray[output++] = rows[row]
        for (let x = 0; x < width; x++)
          gray[output++] = rows[row + 1 + 4 * x + channel]
      }
      const stream = new Blob([gray]).stream().pipeThrough(new CompressionStream('deflate'))
      const compressed = new Uint8Array(await new Response(stream).arrayBuffer())
      const blob = new Blob([signature, chunk('IHDR', header), chunk('IDAT', compressed), chunk('IEND')], { type: 'image/png' })
      maps.push({ path: `textures/channels/Skin_${name}.png`, blob })
    }
    return maps
  }
  catch {
    // Optional extracts must never prevent downloading the original images.
    return []
  }
}
