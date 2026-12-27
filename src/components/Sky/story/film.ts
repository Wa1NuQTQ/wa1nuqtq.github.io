import type { Pen } from './ink'
import type { Texture, World } from './sky'
import { contact, house, moonRadius, restingGuitar, telescope, tree } from './home'
import { at, between, ease, mix, ramp, shape, tau } from './ink'
import { daylight, lens, message, nightSky, planetFace } from './sky'
import { traveller } from './traveller'

export const duration = 30
export const dissolveAt = duration - 0.75
export const cues: [number, number, string][] = [
  [0.32, 3.92, '你朝另一颗星球上的人挥了挥手。'],
  [4.06, 6.66, '等了好一会儿，也没等到回应。'],
  [6.91, 9.66, '后来，你修好了房子。'],
  [10.06, 13.12, '种下了一棵树。'],
  [13.48, 16.93, '还学会了一首新的吉他曲。'],
  [17.24, 19.93, '直到某天傍晚，你又拿起了望远镜。'],
  [20.72, 22.68, '他正使劲朝你挥手。'],
  [22.76, 25.13, '原来，他一看见你就挥手了。'],
  [25.22, 27.02, '一秒钟也没有耽搁。'],
  [27.12, 29.28, '只是光走了很久，很久。'],
]

function dissolve(a: World, b: World, k: number): World {
  return { x: mix(a.x, b.x, k), top: mix(a.top, b.top, k), r: mix(a.r, b.r, k) }
}

// Coordinates on the curved ground, measured along the surface from its summit.
function ground(p: Pen, planet: World, distance: number, scale = 1, footprint = 0) {
  const angle = distance / moonRadius
  const { x, top, r } = planet
  at(p, x + r * Math.sin(angle), top + r * (1 - Math.cos(angle)), angle, scale * r / moonRadius)
  if (footprint)
    contact(p, footprint, moonRadius / scale)
}

const silhouettes = {
  cottage: 'M-41 0V-41L-50-44-5-81 19-64V-85H33V-54L47-44 41-43V0Z',
  traveller: 'M-20 0L-15-24-27-33-29-49-20-58C-46-72-38-118 0-120 38-118 47-72 21-58L33-27 37-20 26-16 19-27 15-24 21 0H5L0-19-5 0Z',
  tree: 'M-7 0L-4-36Q-58-38-36-75Q-30-92-16-87Q-15-124 13-110L23-96Q46-89 36-66Q52-34 5-38L9 0Z',
}

// Project the silhouettes along the sunlight onto the curved ground.
function shadow(p: Pen, a: World, name: keyof typeof silhouettes, distance: number, scale: number, light: number, sunX: number) {
  if (!scale)
    return
  ground(p, a, distance, scale)
  const dx = (distance / moonRadius - (sunX - 0.5) * 3.2) * 0.51
  const dy = 0.21 + dx * dx * 0.18
  p.globalAlpha *= light
  p.transform(1, 0, -dx, -dy, 0, 0)
  shape(p, silhouettes[name], ramp(p, 0, 0, 0, -122, '#192340a6', '#202d4b62', '#20284629'))
  p.restore()
}

function life(p: Pen, a: World, b: World, t: number, end: number, phone: number) {
  const walk1 = ease(5.88, 7, t)
  const walk2 = ease(9.47, 10.86, t)
  const walk3 = ease(12.9, 13.89, t)
  const position = -60 * walk1 + 115 * walk2 - 55 * walk3
  const { x, light } = daylight(t)
  const growth = ease(11.95, 14.45, t)
  if (light) {
    p.save()
    p.beginPath()
    p.arc(a.x, a.top + a.r, a.r, 0, tau)
    p.clip()
    shadow(p, a, 'cottage', -156, 1.14, light, x)
    shadow(p, a, 'tree', 151, growth, light, x)
    shadow(p, a, 'traveller', position, 1, light, x)
    p.restore()
  }
  ground(p, a, mix(-156, -205, end), mix(1.14, 1.36, end), 64)
  house(p, t)
  p.restore()
  ground(p, a, mix(151, 205, end), mix(1, 1.25, end), 34 * growth)
  tree(p, t)
  p.restore()
  if (t > 25.9) {
    ground(p, a, mix(108, 139, end))
    p.globalAlpha *= ease(25.9, 27, t)
    restingGuitar(p)
    p.restore()
  }
  if (t > 17 && t < 26.47) {
    // Aim at the other traveller's visor in the same coordinates as the tripod.
    const k = moonRadius / a.r
    ground(p, a, 0)
    p.globalAlpha *= between(t, 17.03, 17.23, 25.86, 26.47)
    telescope(p, t, (b.x - a.x) * k, (b.top - b.r * 0.43 - a.top) * k, phone)
    p.restore()
  }
  const repair = between(t, 6.22, 6.99, 9.17, 9.66)
  const strum = between(t, 13.52, 14.11, 16.56, 17.19)
  const sow = between(t, 10.72, 11.1, 12.49, 12.92)
  const walk = Math.sin(Math.PI * (walk1 - walk2 + walk3))
  // Feet cycle by distance travelled. The last few steps back away from the tree.
  const stride = (60 * walk1 + 115 * walk2 - 55 * walk3) / 30
  const turn = between(t, 5.62, 6.3, 9.36, 10.08)
  const facing = 1 - 2 * turn
  const sight = between(t, 17.28, 18.55, 25.57, 26.25)
  const reach = sight + 0.64 * between(t, 10.23, 10.46, 10.51, 10.76)
  const wave = between(t, 0.68, 1.39, 3.08, 3.93) + between(t, 26.94, 27.53, 30, 31)
  const tilt = -0.14 + 0.35 * between(t, 4.39, 5.27, 5.87, 6.5) + 0.32 * sow + 0.15 * repair + 0.13 * reach - 0.115 * phone * sight
  ground(p, a, position + 25 * end, 1 + 0.58 * end, 41)
  p.scale(facing < 0 ? -1 : 1, 1)
  traveller(p, t, {
    wave,
    tilt,
    reach,
    stride,
    playing: strum,
    water: sow,
    hammer: repair,
    walking: walk,
    facing,
  })
  p.restore()
}

export interface View {
  width: number
  height: number
  near: World
  far: World
  lens?: World
}

// Evaluate the whole shot at an absolute timestamp. No frame counters or queued scene timers.
export function draw(p: Pen, art: Texture, view: View, t: number) {
  const { width: w, height: h } = view
  const phone = 1 - ease(0.79, 1.43, w / h)
  const u = Math.min(h / 735, w / mix(1100, 592, phone))
  const push = ease(0, 4.5, t)
  const daily = between(t, 5.34, 7.17, 17.5, 19.74)
  const pan = between(t, 5.52, 7.04, 9.38, 10.95) - between(t, 9.43, 11.07, 12.86, 14.14)
  const focus = between(t, 19.18, 20.74, 22.97, 24.6)
  const wide = ease(22.98, 24.79, t)
  // A replay can start with the illustration out of view. Hold the wide shot in that case.
  const visible = view.far.top > 0 && view.near.top < h
  const end = visible ? ease(27.93, dissolveAt, t) : 0

  let a: World = {
    x: w * mix(0.312, 0.484, phone) + (push * 15 - 25) * u,
    top: h * (0.575 + 0.014 * phone + 0.012 * push),
    r: u * (342 + 49 * push - phone * 37),
  }
  let b: World = {
    x: w * (0.768 + 0.013 * push - phone * 0.046),
    top: h * (0.244 - 0.024 * phone),
    r: u * (73 - 3 * push),
  }

  const pullback = phone * ease(12.85, 14.23, t)
  a = dissolve(a, {
    x: (0.482 + 0.027 * pullback) * w + 151 * u * pan,
    top: h * (0.581 - 0.009 * pan) + 5 * u * Math.sin(t),
    r: u * (511 - 58 * pullback + 21 * Math.sin(t * 0.86) - phone * (103 - 79 * Math.abs(pan))),
  }, daily)
  b = dissolve(b, { x: w * (0.81 - phone * 0.05) + u * pan * 48, top: h * 0.145, r: 36 * u }, daily)
  // Leave space above the lens in the portrait shot.
  const aim = between(t, 16.53, 18.56, 19.28, 20.6)
  const square = between(w / h, 0.48, 0.82, 1.05, 1.44)
  a.x -= aim * phone * 0.066 * w
  a.r *= 1 - aim * (0.085 * phone + 0.102 * square)
  b.x += aim * phone * 0.032 * w
  b.top += aim * (0.026 * phone - 0.058 * square) * h
  b.r *= 1 - aim * square * 0.125
  a = dissolve(a, { x: w * 0.279, top: h * (0.441 + 0.063 * phone), r: u * (131 - 11 * phone) }, wide)
  b = dissolve(b, { x: w * 0.72, top: h * (0.304 - 0.038 * phone), r: u * (91 - 9 * phone) }, wide)
  a = dissolve(a, { x: -w * 1.1, top: h * 1.3, r: w * 0.77 }, focus)
  b = dissolve(b, { x: w * 0.5, top: h * (0.54 - 0.017 * phone), r: u * (415 + 15 * Math.sin(t * 1.2)) }, focus)

  a = dissolve(a, view.near, end)
  b = dissolve(b, view.far, end)

  p.lineCap = 'round'
  p.lineJoin = 'round'
  nightSky(p, art, t, w, h, u, focus * 1.7 - pan * 0.47 - wide * 0.3)

  planetFace(p, art.dawn, b, false, true, 1, t)
  const farScale = mix(mix(1.55, 1.16, focus), 2.23, end)
  ground(p, b, -90 * end, farScale, 41)
  p.scale(-1, 1)
  traveller(p, t, { far: true, wave: ease(21.04, 21.49, t), tilt: -0.09 + 0.16 * between(t, 20.43, 20.87, 21, 21.48) })
  p.restore()
  planetFace(p, art.dawn, b, true, true, 1, t)

  if (a.x + a.r * 2 > 0 && a.top - a.r * 0.58 < h) {
    const orbit = view.lens ? wide * (1 - end) : wide
    planetFace(p, art.luna, a, false, false, orbit, t)
    life(p, a, b, t, end, phone)
    planetFace(p, art.luna, a, true, false, orbit, t)
  }
  message(p, t, a, b, u, farScale)
  lens(p, t, w, h, u, view.lens, end)

  // Lift the scrim as the planets descend into the illustration on narrow screens.
  p.save()
  p.globalAlpha *= 1 - end * 0.82
  p.fillStyle = ramp(p, 0, h * 0.585, 0, h, '#060f1f00', '#060f1f94', '#050b19ef', '#040916')
  p.fillRect(0, h * 0.585, w, h * 0.415)
  p.restore()
}
