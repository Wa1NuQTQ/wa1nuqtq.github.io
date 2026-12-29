// All linear controls are in [0, 1] or [-1, 1]. Head angles are degrees.
export const neutral = {
  smile: 0,
  jaw: 0,
  pucker: 0,
  brows: 0,
  blinkL: 0,
  blinkR: 0,
  gazeX: 0,
  gazeY: 0,
  yaw: 0,
  pitch: 0,
  tilt: 0,
}
export type Pose = typeof neutral
export type Take = { time: number, pose: Pose }[]
export type Channel = keyof Pose
export const channels = Object.keys(neutral) as Channel[]

export const expressions: Record<string, Partial<Pose>> = {
  自然: {},
  微笑: { smile: 0.78, brows: 0.12, blinkL: 0.12, blinkR: 0.12 },
  眨眼: { smile: 0.62, blinkL: 1, tilt: 7, yaw: -7 },
  惊讶: { jaw: 0.73, pucker: 0.4, brows: 1, pitch: 4 },
  嘟嘴: { pucker: 1, smile: -0.18, brows: 0.15, tilt: -6 },
  沉思: { smile: -0.35, brows: -0.58, gazeX: 0.65, gazeY: 0.44, yaw: -12, pitch: -6 },
}

export interface Detection {
  scores: Record<string, number>
  matrix: number[]
  gaps?: { left: number, right: number, mouth: number }
}

// Pixel distances, not normalized image coordinates. The ratios should stay
// the same when the camera aspect ratio or the face's distance changes.
export function faceGaps(points: { x: number, y: number }[], width: number, height: number) {
  const distance = (a: number, b: number) => Math.hypot(
    (points[a].x - points[b].x) * width,
    (points[a].y - points[b].y) * height,
  )
  return {
    left: distance(386, 374) / Math.max(1, distance(362, 263)),
    right: distance(159, 145) / Math.max(1, distance(33, 133)),
    mouth: distance(13, 14) / Math.max(1, distance(10, 152)),
  }
}

const limit = (n: number, max = 1) => Math.max(-max, Math.min(max, n))
const degrees = 180 / Math.PI

// Centre a relaxed face without losing the end of the range on a full
// blink. Expression strength should leave head angles and gaze alone.
export function calibratedPose(value: Pose, base: Pose, gain: number): Pose {
  const positive = (n: number, zero: number) => Math.max(0, limit((n - zero) * gain / Math.max(0.25, 1 - zero)))
  return {
    smile: limit((value.smile - base.smile) * gain),
    jaw: positive(value.jaw, base.jaw),
    pucker: positive(value.pucker, base.pucker),
    blinkL: positive(value.blinkL, base.blinkL),
    blinkR: positive(value.blinkR, base.blinkR),
    brows: limit((value.brows - base.brows) * gain),
    gazeX: limit(value.gazeX - base.gazeX),
    gazeY: limit(value.gazeY - base.gazeY),
    yaw: limit(value.yaw - base.yaw, 38),
    pitch: limit(value.pitch - base.pitch, 22),
    tilt: limit(value.tilt - base.tilt, 24),
  }
}

// Mirror the head and the gaze together. The task supplies a column-major
// transform; ignore its translation and scale to keep the avatar anchored.
export function trackedPose({ scores: s, matrix: m, gaps }: Detection): Pose {
  const pair = (key: string) => ((s[`${key}Left`] || 0) + (s[`${key}Right`] || 0)) / 2
  // A wink often has a weaker blendshape score than a two-eye blink.
  // Require both a narrow lid gap and a blink signal to boost closure.
  const blink = (side: string, gap = 1) => {
    const score = s[`eyeBlink${side}`] || 0
    const closure = Math.min((score - 0.18) / 0.22, (0.28 - gap) / 0.12)
    return Math.max(0, limit(Math.max(closure, (score - 0.11) * 1.65)))
  }
  const open = ((gaps?.mouth ?? 0) - 0.009) / 0.13
  return {
    smile: limit((pair('mouthSmile') - pair('mouthFrown')) * 1.45),
    jaw: Math.max(0, limit(Math.max(open, ((s.jawOpen || 0) - 0.04) * 1.58))),
    pucker: Math.max(0, limit(((s.mouthPucker || 0) + 0.4 * (s.mouthFunnel || 0) - 0.1) * 1.2)),
    brows: limit((s.browInnerUp || 0) + pair('browOuterUp') * 0.45 - pair('browDown') * 1.3),
    blinkL: blink('Right', gaps?.right),
    blinkR: blink('Left', gaps?.left),
    gazeX: limit(((s.eyeLookOutRight || 0) + (s.eyeLookInLeft || 0)
      - (s.eyeLookOutLeft || 0) - (s.eyeLookInRight || 0)) * 0.8),
    gazeY: limit((pair('eyeLookUp') - pair('eyeLookDown')) * 1.4),
    yaw: limit(-Math.atan2(m[8], m[10]) * degrees, 38),
    pitch: limit(Math.atan2(m[9], Math.hypot(m[8], m[10])) * degrees, 22),
    tilt: limit(-Math.atan2(m[1], m[5]) * degrees, 24),
  }
}
