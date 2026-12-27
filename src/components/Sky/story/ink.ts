export type Pen = CanvasRenderingContext2D
type Color = string | CanvasGradient
export const tau = Math.PI * 2
export const navy = '#14243c'
export const frost = '#fff5db'
export const amber = '#ffab53'
export const detailFadeMs = 340

export function mix(a: number, b: number, t: number) {
  return a + (b - a) * t
}

export function ease(start: number, end: number, time: number) {
  const t = Math.max(0, Math.min(1, (time - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

export function between(t: number, a: number, b: number, c: number, d: number) {
  return ease(a, b, t) * (1 - ease(c, d, t))
}

export function at(p: Pen, x: number, y: number, angle = 0, scale = 1) {
  p.save()
  p.translate(x, y)
  p.rotate(angle)
  p.scale(scale, scale)
}

export function ramp(p: Pen, x: number, y: number, x1: number, y1: number, ...colors: string[]) {
  const g = p.createLinearGradient(x, y, x1, y1)
  colors.forEach((stop, i) => g.addColorStop(i / (colors.length - 1), stop))
  return g
}

// Only static vector outlines are cached. Moving joints use local transforms.
const outlines = new Map<string, Path2D>()
export function shape(p: Pen, path: string | Path2D, fill: Color | null, edge?: Color, width = 1.4) {
  let curve: Path2D
  if (typeof path === 'string') {
    if (!outlines.has(path))
      outlines.set(path, new Path2D(path))
    curve = outlines.get(path)!
  }
  else {
    curve = path
  }
  if (fill) {
    p.fillStyle = fill
    p.fill(curve)
  }
  if (edge) {
    p.strokeStyle = edge
    p.lineWidth = width
    p.stroke(curve)
  }
}

export function oval(p: Pen, x: number, y: number, rx: number, ry: number, fill: Color, edge?: Color, width = 1) {
  p.beginPath()
  p.ellipse(x, y, rx, ry, 0, 0, tau)
  p.fillStyle = fill
  p.fill()
  if (edge) {
    p.strokeStyle = edge
    p.lineWidth = width
    p.stroke()
  }
}

export function glow(p: Pen, x: number, y: number, radius: number, tint: string, alpha = 1) {
  const g = p.createRadialGradient(x, y, 0, x, y, radius)
  g.addColorStop(0, tint)
  g.addColorStop(0.18, `${tint}89`)
  g.addColorStop(0.51, `${tint}26`)
  g.addColorStop(1, `${tint}00`)
  p.save()
  p.globalAlpha *= alpha
  p.globalCompositeOperation = 'lighter'
  p.fillStyle = g
  p.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
  p.restore()
}

export function gleam(p: Pen, x: number, y: number, radius: number, tint = frost) {
  at(p, x, y, 0, radius / 10)
  shape(p, 'M0-13C1-2.2 1.8-1.4 10 0 1.8 1.3 1 2.2 0 13-1 2.2-1.8 1.3-10 0-1.8-1.4-1-2.2 0-13Z', tint)
  p.restore()
}
