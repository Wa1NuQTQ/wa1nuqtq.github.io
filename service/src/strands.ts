export interface HairStyle {
  hairColor?: string
  lightHair?: boolean
}

// The two vertices of each ribbon sample sit on opposite sides of a strand.
// Index jumps separate the strands, which may have different lengths.
export function simplifyStrands(source: ArrayLike<number>, vertices: number) {
  const strands = vertices / 2 - source.length / 6
  if (strands < 1 || !Number.isInteger(strands) || strands > source.length / 6)
    return
  const low = new Uint32Array(Math.ceil(source.length / 4) + strands * 6)
  let count = 0
  let next = 0
  for (let i = 0; i < source.length;) {
    const root = source[i]
    if (root !== next)
      return
    do {
      const v = source[i]
      if (source[i + 1] !== v + 1 || source[i + 2] !== v + 2 || source[i + 3] !== v + 1
        || source[i + 4] !== v + 3 || source[i + 5] !== v + 2) {
        return
      }
      i += 6
    } while (i < source.length && source[i] === source[i - 6] + 2)
    const tip = source[i - 6] + 2
    next = tip + 2
    if (next > vertices)
      return
    for (let j = root; j < tip; j += 8) {
      const end = Math.min(j + 8, tip)
      low.set([j, j + 1, end, j + 1, end + 1, end], count)
      count += 6
    }
  }
  if (next === vertices && count < source.length)
    return { indices: low.subarray(0, count), vertices: 2 * (strands + count / 6) }
}

// Keep every root and tip. The viewer can index the original buffers directly.
// For a download, omit unused samples and renumber the remaining vertices.
export function compactStrands({ indices, vertices }: NonNullable<ReturnType<typeof simplifyStrands>>) {
  const order = new Uint32Array(vertices)
  let n = 0
  for (let i = 0; i < indices.length; i++) {
    const index = indices[i]
    if (!n || index > order[n - 1])
      order[n++] = index
    indices[i] = index === order[n - 1] ? n - 1 : n - 2
  }
  return order
}

// Reuse local light and dark variation when replacing the base colour.
// Both the renderer and the GLB writer use these linear vertex colours.
export function strandLight(rgba: Uint8Array) {
  const luminance = (i: number) => 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]
  let total = 0
  for (let i = 0; i < rgba.length; i += 4)
    total += luminance(i)
  const scale = 190 / Math.max(1, total * 4 / rgba.length)
  const result = new Uint8Array(rgba.length)
  for (let i = 0; i < rgba.length; i += 4) {
    const value = Math.min(255, Math.round(luminance(i) * scale))
    result[i] = result[i + 1] = result[i + 2] = value
    result[i + 3] = rgba[i + 3]
  }
  return result
}
