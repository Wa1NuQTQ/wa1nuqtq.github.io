import type { Point } from './alignment'

// Image landmark index and corresponding UV coordinates on SwiftCap's OBJ.
// UVs survive vertex reordering and merging at the material seams.
export const faceMarks = [
  [33, 0.3174, 0.6260],
  [133, 0.4050, 0.6301],
  [362, 0.5906, 0.6301],
  [263, 0.6782, 0.6263],
  [4, 0.4983, 0.5080],
  [61, 0.3878, 0.2881],
  [291, 0.6057, 0.2883],
] as const

export interface FacePhoto {
  eyes: Point[]
  anchors: Point[]
  matrix?: number[]
  aspect: number
}

// In a square turntable frame, each vertex traces a horizontal circle
// about the pivot. Its tangent fixes the horizontal clearance, its nearest
// point the vertical clearance. Fit the entire arc once, without zooming
// in and out between frames. The exported OBJ has world-space XYZ triples.
export function faceOrbit(xyz: ArrayLike<number>, center: { x: number, y: number, z: number }, depth: number, fov: number) {
  const slope = 0.9 * Math.tan(fov * Math.PI / 360)
  const tangent = Math.hypot(1, 1 / slope)
  function distance(z: number) {
    let required = 0
    for (let i = 0; i < xyz.length; i += 3) {
      const radius = Math.hypot(xyz[i] - center.x, xyz[i + 2] - z)
      required = Math.max(required, radius * tangent, radius + Math.abs(xyz[i + 1] - center.y) / slope)
    }
    return required
  }
  // This maximum of convex functions is convex along the viewing axis.
  let back = center.z - depth / 2
  let front = center.z + depth / 2
  for (let step = 0; step < 14; step++) {
    const third = (front - back) / 3
    if (distance(back + third) < distance(front - third))
      front -= third
    else
      back += third
  }
  const z = (front + back) / 2
  return { z, distance: distance(z) }
}

function mean(points: Point[]) {
  return {
    x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
    y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
  }
}

// Least-squares similarity. Eliminate translation, roll and uniform scale
// before comparing poses, so a tighter crop does not change the angle.
export function similarity(src: Point[], dst: Point[]) {
  const p = mean(src)
  const q = mean(dst)
  let dot = 0
  let cross = 0
  let input = 0
  let output = 0
  for (let i = 0; i < src.length; i++) {
    const x = src[i].x - p.x
    const y = src[i].y - p.y
    const u = dst[i].x - q.x
    const v = dst[i].y - q.y
    dot += x * u + y * v
    cross += x * v - y * u
    input += x * x + y * y
    output += u * u + v * v
  }
  if (!input || !output)
    return
  const a = dot / input
  const b = cross / input
  return {
    matrix: [a, b, -b, a, q.x - p.x * a + p.y * b, q.y - p.x * b - p.y * a],
    error: 1 - (dot * a + cross * b) / output,
  }
}

export function closestView(photo: FacePhoto, project: (yaw: number, pitch: number) => Point[]) {
  const m = photo.matrix
  if (!m)
    return
  const yaw = Math.atan2(m[2], m[10]) * 180 / Math.PI
  const pitch = Math.atan2(m[6], Math.hypot(m[2], m[10])) * 180 / Math.PI
  const pixels = photo.anchors.map(p => ({ x: p.x * photo.aspect, y: p.y }))
  let best = { yaw, pitch, error: Infinity }
  // Refine the detector's orientation on this specific mesh with a small
  // coarse-to-fine search. No rendering, GPU readback or model mutation.
  for (const step of [5, 1, 0.25]) {
    const start = best
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        const a = start.yaw + step * i
        const b = start.pitch + step * j
        if (Math.abs(a) > 85 || Math.abs(b) > 60)
          continue
        const fit = similarity(pixels, project(a, b))
        if (fit && fit.error < best.error)
          best = { yaw: a, pitch: b, error: fit.error }
      }
    }
  }
  // A poor detection is more useful as a plain side-by-side reference.
  return best.error < 0.04 ? best : undefined
}
