import type { Pen } from './ink'
import { at, between, detailFadeMs, ease, frost, gleam, glow, mix, oval, ramp, tau } from './ink'

export interface World {
  x: number
  top: number
  r: number
}

export interface Layer {
  first: HTMLImageElement
  detail?: { image: HTMLImageElement, since: number }
  panorama?: HTMLCanvasElement
}
export type Texture = Record<'night' | 'luna' | 'dawn', Layer>

// Fade in the fine surface detail without changing the position or phase of the shot.
function surface(p: Pen, layer: Layer, x: number, y: number, w: number, h: number) {
  const { first, detail } = layer
  const amount = detail ? ease(0, detailFadeMs, performance.now() - detail.since) : 0
  if (amount < 1)
    p.drawImage(first, x, y, w, h)
  if (detail) {
    const alpha = p.globalAlpha
    p.globalAlpha *= amount
    p.drawImage(detail.image, x, y, w, h)
    p.globalAlpha = alpha
  }
}

// On a slow display the Milky Way only needs scaling once. The much smaller
// stars in front still move and shimmer independently at subpixel positions.
function backdrop(p: Pen, layer: Layer, x: number, y: number, w: number, h: number) {
  const strip = layer.panorama
  if (!strip || layer.detail)
    return surface(p, layer, x, y, w, h)

  const { a, d } = p.getTransform()
  const width = Math.ceil(w * a)
  const height = Math.ceil(h * d)
  // Trim the part to the left of the camera's travel. Cap the buffer at 20 MB.
  const inset = Math.floor((width - p.canvas.width) / 4)
  if ((width - inset) * height > 5_000_000 || -x * a < inset)
    return surface(p, layer, x, y, w, h)
  if (strip.width !== width - inset || strip.height !== height) {
    strip.width = width - inset
    strip.height = height
    strip.getContext('2d', { alpha: false })!.drawImage(layer.first, -inset, 0, width, height)
  }
  p.save()
  p.resetTransform()
  p.drawImage(strip, Math.round(x * a) + inset, Math.round(y * d))
  p.restore()
}

// Stable star positions make seeking and resizing deterministic.
let seed = 2718
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
const stars = Array.from({ length: 440 }, (_, i) => ({
  x: random() * 1.3 - 0.12,
  y: random() * 1.2 - 0.1,
  size: i < 18 ? 2 + random() * 3.5 : random() ** 3 * 1.05 + 0.21,
  phase: random() * tau,
}))

const clouds = Array.from({ length: 28 }, () => ({
  x: random() * 1.45 - 0.12,
  y: random() ** 0.72 * 0.33 + 0.19,
  length: 62 + random() * 170,
  depth: random(),
}))

// The two days share the same sunrise direction. Reset the sun below the horizon.
export function daylight(t: number) {
  const angle = Math.PI * (t < 11 ? ease(5.4, 10.1, t) : ease(11.7, 18.6, t))
  return {
    x: 0.54 + 0.24 * Math.cos(angle),
    y: 0.79 - 0.545 * Math.sin(angle),
    light: between(t, 5.3, 7.6, 8.2, 10.1) + between(t, 11.7, 14.65, 15.6, 18.6),
  }
}

export function nightSky(p: Pen, texture: Texture, t: number, w: number, h: number, unit: number, pan: number) {
  const width = Math.max(w * 1.24, h * 1.75)
  const height = width * 0.625
  const days = ease(5, 16.3, t)
  const dx = (0.56 + pan * 0.28 - t * 0.005) * (w - width)
  const dy = (0.5 + days * 0.31) * (h - height)
  backdrop(p, texture.night, dx, dy, width, height)

  const { light: dusk, x: sx, y: sy } = daylight(t)
  if (dusk) {
    p.save()
    const x = w * sx
    const y = h * sy
    p.globalAlpha = dusk
    const peach = ['#14265527', '#4a5c9958', '#ba7283b0', '#f4865ced', '#ffcf90', '#d87564', '#293353']
    const duskRose = ['#1628592a', '#435b9b60', '#ad6e9eb5', '#ea8276f5', '#ffbf7f', '#9e5673', '#193458']
    p.fillStyle = ramp(p, 0, 0, 0, h * 0.92, ...(t < 11 ? peach : duskRose))
    p.fillRect(0, 0, w, h)
    glow(p, x, y, 295 * unit, '#ff9259', 0.72)
    p.globalAlpha = ease(0.07, 0.53, dusk)
    glow(p, x, y, 81 * unit, '#ffc172', 0.56)
    oval(p, x, y, 26 * unit, 26 * unit, '#fff8dc')
    p.globalAlpha = dusk
    for (const cloud of clouds) {
      const shift = (0.015 + 0.009 * cloud.depth) * (t - 5) + pan * 0.03
      const size = Math.min(cloud.length * unit, w * 0.27)
      at(p, (cloud.x - shift) * w, cloud.y * h, -0.026)
      p.globalAlpha *= 0.026 + cloud.depth * 0.095
      oval(p, 0, 0, size, (3.2 + cloud.depth * 4.6) * unit, '#ffd6aa')
      oval(p, size * 0.25, -3 * unit, size * 0.68, 3.1 * unit, '#ffbf94')
      oval(p, -size * 0.25, 4 * unit, size * 0.55, 1.1 * unit, '#ffedc5')
      p.restore()
    }
    p.restore()
  }

  p.save()
  for (const star of stars) {
    const { x, y, phase, size } = star
    const z = Math.min(size, 2)
    const sx = w * (x - (pan * 0.05 + t * 0.0015) * z)
    const sy = h * (y - Math.sin(phase + t * 0.12) * 0.011 + days * 0.052)
    if (sx < 0 || sx > w || sy < 0 || sy > h)
      continue
    p.globalAlpha = (0.67 + Math.sin(phase + t * 1.95) * 0.29) * (1 - dusk * 0.57)
    const color = phase > 5 ? '#ffbc78' : phase > 3.6 ? '#9dbfff' : frost
    if (size >= 2) {
      const r = size * Math.min(1.35, unit)
      glow(p, sx, sy, r * 3.9, color, 0.26)
      gleam(p, sx, sy, r, color)
    }
    else {
      p.fillStyle = color
      const r = size * unit
      p.fillRect(sx, sy, r + 0.3, r + 0.3)
    }
  }
  p.restore()

  for (const [start, left, top] of [[3.53, 0.57, 0.12], [8.9, 0.89, 0.2], [16.64, 0.42, 0.14], [25.83, 0.54, 0.19]]) {
    const progress = (t - start) / 1.65
    if (progress < 0 || progress > 1)
      continue
    at(p, w * left - progress * unit * 209, h * top + progress * unit * 103, -0.45, unit)
    p.globalAlpha *= 0.9 * Math.sin(progress * Math.PI)
    p.fillStyle = ramp(p, 0, 0, 107, 0, '#fdfaff', '#f7e5d000')
    p.fillRect(0, 0, 107, 1.1)
    glow(p, 0, 0, 6, '#ffe7d0')
    p.restore()
  }
}

function ring(p: Pen, planet: World, front: boolean, gold: boolean, alpha: number) {
  const { x, top, r } = planet
  at(p, x, top + r, -(gold ? 17 : 20) * Math.PI / 180)
  p.globalAlpha *= alpha
  const bands = gold
    ? [[1.51, 0.04, 0.38], [1.64, 0.16, 0.42], [1.77, 0.035, 0.86], [1.84, 0.044, 0.33], [1.96, 0.008, 0.8]]
    : [[208 / 111, 0.005, 0.87], [224 / 111, 0.004, 0.46]]
  for (const [radius, weight, opacity] of bands) {
    p.beginPath()
    p.ellipse(0, 0, r * radius, r * radius * 0.179, 0, front ? 0 : Math.PI, front ? Math.PI : tau)
    p.strokeStyle = gold
      ? ramp(p, -r, 0, r, 0, '#ffdc9a', '#e6ac78', '#c78065')
      : '#b2cfec'
    p.lineWidth = Math.max(weight * r, 0.85)
    p.globalAlpha = alpha * opacity
    p.stroke()
  }
  p.restore()
}

export function planetFace(p: Pen, image: Layer, body: World, front: boolean, gold: boolean, alpha: number, t: number) {
  const { x, top, r } = body
  if (front) {
    if (alpha > 0)
      ring(p, body, true, gold, alpha)
    return
  }
  if (alpha > 0)
    ring(p, body, false, gold, alpha)
  const shine = gold ? '#ff9757' : '#659ce7'
  glow(p, x + r * (gold ? -0.27 : 0.28), top + r * 0.145, r, shine, 0.24)
  surface(p, image, x - r, top, r * 2, r * 2)
  const day = daylight(t)
  if (day.light && !gold) {
    const shift = (day.x - 0.5) * r * 1.8
    const reflected = p.createRadialGradient(x + shift, top, 0, x + shift, top, r * 0.91)
    reflected.addColorStop(0, '#ffd182b0')
    reflected.addColorStop(0.44, '#f58e6440')
    reflected.addColorStop(1, '#c9535200')
    p.save()
    p.globalAlpha = day.light
    p.fillStyle = reflected
    p.beginPath()
    p.arc(x, top + r, r, 0, tau)
    p.fill()
    p.restore()
  }
  const shineLine = ramp(p, x - r, 0, x + r, 0, ...gold ? ['#ffd192', '#ffd3a5', '#ffac7d00'] : ['#ccdfff00', '#fff7d4', '#c8deff'])
  p.beginPath()
  p.arc(x, top + r, r - 0.45, Math.PI, tau)
  p.strokeStyle = shineLine
  p.lineWidth = Math.max(0.85, r * 0.004)
  p.stroke()
}

export function lens(p: Pen, t: number, w: number, h: number, unit: number, plate: World | undefined, end: number) {
  // When replaying from About, ease back into the actual eyepiece on that page.
  const target = end > 0 ? plate : undefined
  const amount = target ? end : between(t, 19.3, 20.4, 22.95, 24.05)
  if (!amount)
    return
  const short = 1 - ease(390, 640, h)
  const r = target ? mix(Math.hypot(w, h) * 0.55, target.r, end) : Math.min(w * 0.457, h * (0.365 - short * 0.041)) / amount
  const cx = target ? mix(w / 2, target.x, end) : w / 2
  const cy = target ? mix(h / 2, target.top + target.r, end) : h * (0.438 - short * 0.027)
  if (target)
    unit = Math.min(unit, r / 355)
  at(p, cx, cy)
  p.globalAlpha = amount
  const shade = p.createRadialGradient(0, 0, r * 0.61, 0, 0, r * 1.05)
  shade.addColorStop(0, '#07102200')
  shade.addColorStop(0.67, '#21417227')
  shade.addColorStop(0.8, '#7fb5db34')
  shade.addColorStop(0.84, '#2f476485')
  shade.addColorStop(0.96, '#081021e2')
  shade.addColorStop(1, '#040815f5')
  p.fillStyle = shade
  p.fillRect(-cx, -cy, w, h)
  p.strokeStyle = '#f6dbaf86'
  p.lineWidth = 1
  p.beginPath()
  p.arc(0, 0, r, 0, tau)
  p.moveTo(r + 5, 0)
  p.arc(0, 0, r + 5, 0, tau)
  p.stroke()
  // A sliver of reflected sky and the moving edge of the focus ring.
  const focus = ease(19.48, 20.74, t) - ease(23, 24.09, t)
  p.rotate(-0.35 * (1 - focus))
  p.beginPath()
  p.arc(0, 0, r * 0.972, 3.52, 4.66)
  p.strokeStyle = ramp(p, -r, 0, 0, -r, '#bdedff00', '#c9edff59', '#b7dfff00')
  p.lineWidth = Math.max(2, r * 0.015)
  p.stroke()
  p.beginPath()
  p.arc(0, 0, r * 0.947, 3.87, 4.39)
  p.strokeStyle = '#bee9ff5e'
  p.lineWidth = 1.45 * unit
  p.stroke()
  p.lineWidth = 1
  p.strokeStyle = '#ffe1b283'
  p.beginPath()
  for (let k = 0; k < 120; k++) {
    const a = k / 120 * tau
    const d = r - (k % 30 === 0 ? 38 : k % 5 === 0 ? 16 : 8) * unit
    p.moveTo(r * Math.cos(a), r * Math.sin(a))
    p.lineTo(d * Math.cos(a), d * Math.sin(a))
  }
  p.stroke()
  for (const side of [-1, 1]) {
    p.beginPath()
    p.moveTo(0, side * (r - unit * 14))
    p.lineTo(unit * 5, side * (r - unit * 4))
    p.lineTo(-unit * 5, side * (r - unit * 4))
    p.fillStyle = '#ffbe70ce'
    p.fill()
  }
  p.restore()
}

// All the light along a path comes from a single moving pulse.
export function message(p: Pen, t: number, a: World, b: World, unit: number, farHand: number) {
  if (t < 1.64 || t > 28.8)
    return

  const alpha = between(t, 1.64, 1.87, 27.07, 27.68) * (1 - between(t, 5.72, 6.98, 18.33, 19.65))
  if (!alpha)
    return
  const returning = t >= 21.35
  const f = returning ? ease(21.35, 26.85, t) : ease(1.64, 21.32, t)
  const time = returning ? 1 - f : f
  const startX = a.x + a.r * 0.19
  const startY = a.top - a.r * 0.257
  const endX = b.x - b.r * 0.188 * farHand
  const endY = b.top - b.r * 0.26 * farHand
  const arc = Math.max(40 * unit, Math.min(120 * unit, Math.abs(endX - startX) * 0.18))
  // In portrait the two planets nearly line up. Bend the far end of the trail
  // around the rings, leaving the tangent at the near traveller's hand intact.
  const sweep = 216 * unit * ease(0.9, 0.41, p.canvas.width / p.canvas.height)
  const x = (u: number) => mix(startX, endX, u) - 3 * sweep * u * u * (1 - u)
  const y = (u: number) => mix(startY, endY, u) - 4 * arc * u * (1 - u)
  const tint = returning ? '#7ce5ff' : '#ffac63'
  p.save()
  p.globalAlpha = alpha
  const dash = 4 * unit
  p.setLineDash([dash * 0.4, dash * 1.7])
  p.strokeStyle = `${tint}70`
  p.lineWidth = 1.25 * unit
  p.beginPath()
  p.moveTo(startX, startY)
  p.bezierCurveTo(
    mix(startX, endX, 1 / 3),
    mix(startY, endY, 1 / 3) - 4 * arc / 3,
    mix(startX, endX, 2 / 3) - sweep,
    mix(startY, endY, 2 / 3) - 4 * arc / 3,
    endX,
    endY,
  )
  p.stroke()
  p.setLineDash([])
  for (let i = 1; i < 26; i++) {
    const u = time + (returning ? 1 : -1) * i * 0.003
    if (u < 0 || u > 1)
      break
    p.globalAlpha = alpha * (1 - i / 26) ** 2
    oval(p, x(u), y(u), unit * 1.5, unit * 1.22, tint)
  }
  p.globalAlpha = alpha
  const arrival = (t - (t < 24 ? 21.22 : 26.61)) / 0.98
  if (arrival > 0 && arrival < 1) {
    const ax = t < 24 ? endX : startX
    const ay = t < 24 ? endY : startY
    p.save()
    p.globalAlpha *= (1 - arrival) ** 2
    glow(p, ax, ay, 85 * unit, tint, 0.39)
    p.beginPath()
    p.arc(ax, ay, 69 * unit * Math.sqrt(arrival), 0, tau)
    p.strokeStyle = '#fff3caad'
    p.lineWidth = unit * 1.3
    p.stroke()
    p.restore()
  }
  const size = unit * (1 + 0.14 * Math.sin(t * 5))
  const cx = x(time)
  const cy = y(time)
  glow(p, cx, cy, 38 * size, tint, 0.64)
  glow(p, cx, cy, 8 * size, tint)
  gleam(p, cx, cy, 10 * size, frost)
  p.restore()
}
