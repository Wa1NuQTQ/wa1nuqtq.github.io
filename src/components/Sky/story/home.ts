import type { Pen } from './ink'
import { amber, at, between, ease, frost, gleam, glow, mix, navy, oval, ramp, shape, tau } from './ink'

export const moonRadius = 310
export const strikes = [7.3, 8.035, 8.77]

// The ground curves away on both sides of a tangent. Fade the contact
// shadow into the rock, keeping its upper edge on that arc.
export function contact(p: Pen, width: number, radius = moonRadius) {
  const angle = Math.asin(width / radius)
  p.save()
  p.beginPath()
  p.arc(0, radius, radius, -Math.PI / 2 - angle, -Math.PI / 2 + angle)
  p.scale(width, width * 0.32)
  p.lineTo(1, 1)
  p.lineTo(-1, 1)
  const shade = p.createRadialGradient(0, 0, 0, 0, 0, 1)
  shade.addColorStop(0, '#0b1735bc')
  shade.addColorStop(0.48, '#13213e6e')
  shade.addColorStop(1, '#13213e00')
  p.fillStyle = shade
  p.fill()
  p.restore()
}

export function roofProgress(t: number) {
  return strikes.reduce((fixed, hit) => fixed + ease(hit, hit + 0.23, t), 0) / strikes.length
}

export function house(p: Pen, t: number) {
  const fixed = roofProgress(t)
  const lights = ease(8.8, 9.2, t)
  // The crooked aerial straightens and the roof tiles settle into place.
  at(p, 27, -58, (1 - fixed) * 0.67)
  shape(p, 'M-6 0V-25H6V0Z', '#aebdcd', navy, 2)
  shape(p, 'M-7-26H8V-21H-7Z', '#616f85', navy)
  shape(p, 'M1-26V-38M-5-35H6', null, '#acbbc5', 1.6)
  oval(p, 1, -38, 2.3, 2.3, amber)
  p.restore()
  shape(p, 'M-40-52H5L42-40V0H-40Z', '#30425c', navy, 2)
  shape(p, 'M-4-74L41-43V0H-29V-46Z', ramp(p, 0, -64, 0, -1, '#748298', '#eee1c4', '#91abc0'), navy, 1.9)
  shape(p, 'M-25-40H32M-25-31H38M-25-17H38M-25-7H38M-37-4V-44M-32-43V-2', null, '#354a6266', 1.25)
  shape(p, 'M-24-9H-1M10-4H37M27-37H37M-20-36H-9', null, '#fffbd580', 1.25)
  shape(p, 'M-48-45L-7-77 27-59 45-42 4-63-31-37Z', '#594357', navy, 2)
  at(p, -5, -65, (fixed - 1) * 0.19)
  shape(p, 'M-43 21L-19-6 9-16-21 17Z', '#813528', navy, 2)
  shape(p, 'M-21 17L9-16 52 19 50 25 9-8-20 24Z', '#eb6d3b', navy, 1.7)
  shape(p, 'M-15 13L9-15 52 20', null, '#ffb561', 2.3)
  shape(p, 'M-34 16L-11-7M-24 13L-6-5', null, '#d35f33', 1.8)
  shape(p, 'M-13 17L9-3 46 26', null, '#41324c71', 2.5)
  shape(p, 'M22-3l-3 4m12 3-3 4m11 3-3 4M-5 6l-3-2M2-2l-3-2', null, '#8c3426', 1.15)
  // Keep each impact at the edge of the tile as the roof settles.
  for (const hit of strikes) {
    const age = (t - hit) / 0.41
    if (age <= 0 || age >= 1)
      continue
    glow(p, 48, 16, 19, '#ffad54', 1 - age)
    for (let i = 0; i < 6; i++) {
      const angle = 0.42 + i * 0.45
      const radius = (i % 2 ? 39 : 29) * age
      const x = 48 + Math.cos(angle) * radius
      const y = 16 - Math.sin(angle) * radius + age * age * 13
      gleam(p, x, y, 3.8 * (1 - age), i % 2 ? amber : frost)
    }
  }
  p.restore()
  shape(p, 'M-19 0V-24A10 10 0 0 1 1-24V0Z', '#465671', navy, 1.8)
  oval(p, -9, -22, 5.5, 5.5, lights > 0.42 ? '#ffc363' : '#142941', '#dad5bb', 1.3)
  oval(p, -3, -10, 1.6, 1.6, amber)
  for (const [x, y, r] of [[7, -46, 8], [21, -22, 11]]) {
    oval(p, x, y, r, r, '#253751', navy, 1.7)
    oval(p, x, y, r - 1.8, r - 1.8, '#20314b', '#b0c4cb', 1)
    if (lights) {
      p.save()
      p.globalAlpha *= lights
      oval(p, x, y, r - 2, r - 2, '#ffd277')
      glow(p, x, y, 42, '#fd8a34', 0.55)
      p.restore()
    }
    at(p, x, y, 0, r / 10)
    shape(p, 'M0-9V9M-9 0H9', null, '#55414a', 1.6)
    p.restore()
  }
  shape(p, 'M-41-3H42V4Q0-2-41 4Z', '#273751')
  shape(p, 'M-43-2H45M-24 1H7M-28 4H9', null, '#394d65', 3)
  shape(p, 'M-23 0H7M-27 3H9', null, frost, 1.3)
  if (lights > 0) {
    const puff = p.createRadialGradient(0, 0, 0, 0, 0, 1)
    puff.addColorStop(0, '#ffe7c8')
    puff.addColorStop(1, '#fce4d000')
    p.fillStyle = puff
    for (let k = 0; k < 12; k++) {
      const age = ((t - 8.8) * 0.5 + k / 12) % 1
      if (age > (t - 8.8) * 0.5)
        continue
      const drift = 5 * Math.sin(2.4 * t - age * tau) * Math.sin(Math.PI * age)
      at(p, 27 - 35 * age + drift, -85 - 63 * age, 0.37, 5 + 15 * age)
      p.scale(1.3, 1)
      p.globalAlpha *= lights * (1 - age) * ease(0, 0.12, age) * 0.28
      p.fillRect(-1, -1, 2, 2)
      p.restore()
    }
  }
}

function leaf(p: Pen, x: number, y: number, rotation: number, size: number, sprout = false) {
  at(p, x, y, rotation, size)
  shape(p, 'M0 0Q-6-10 4-21Q12-6 0 0', sprout ? '#72d7a2' : '#ed8838', sprout ? '#163d47' : '#6c3b2f', 1.3)
  shape(p, 'M.5-2 3-16', null, sprout ? '#e3ff9e' : '#ffd577', 1.4)
  p.restore()
}

export function tree(p: Pen, t: number) {
  const earth = ease(10.2, 10.62, t)
  if (!earth)
    return
  oval(p, 0, 0, 16 * earth, 4 * earth, '#342d3c')
  oval(p, -3, -3, 12 * earth, 2 * earth, '#99573e')
  if (t >= 10.46 && t < 11.08) {
    const seed = (t - 10.46) / 0.62
    const x = mix(-61, 0, seed)
    const y = mix(-10, -2, seed) - 91 * seed * (1 - seed)
    at(p, x, y, Math.PI * 1.45 * seed, between(seed, 0, 0.12, 0.94, 1))
    glow(p, 0, 0, 14, '#ffd871', 0.6)
    oval(p, 0, 0, 4.5, 2.9, '#ffcc60', '#72422a')
    shape(p, 'M-2-1L.5-1', null, frost, 1.2)
    p.restore()
  }
  const sprout = ease(11.1, 11.93, t)
  if (!sprout)
    return
  const grown = ease(11.95, 14.45, t)
  const height = 20 * sprout + 50 * grown
  if (grown < 0.94) {
    at(p, 0, -3, 0.04 * Math.sin(t * 7))
    p.save()
    p.scale(sprout, height / 20)
    shape(p, 'M0 2Q2-7 0-19', null, '#693831', 2.5)
    p.restore()
    leaf(p, 0, -height * 0.66, -sprout * 1.36, sprout * (1 - grown), true)
    leaf(p, 0, -height * 0.86, sprout * 0.77, sprout * (1 - grown) * 1.14, true)
    p.restore()
    const bud = between(t, 11.28, 11.66, 11.82, 12.72)
    if (bud) {
      glow(p, 0, -23, 44, '#ffb454', bud * 0.44)
      gleam(p, 16, -37 - 8 * sprout, 4.6 * bud, '#ffdaa0')
      gleam(p, -22, -32, 2.45 * bud, '#ffdaa0')
    }
  }
  if (!grown)
    return
  at(p, 0, 0, Math.cos(t * 2) * 0.018, grown)
  shape(p, 'M-10 0Q1-5-6-74L-1-91 3-39 20-47 3-33Q2-5 9 0Z', '#78473a', navy)
  shape(p, 'M0-29L-25-46M-16-40L-17-57M2-61L19-73', null, '#703e33', 4)
  shape(p, 'M3-25L0-4M-2-32L-16-41', null, '#ffb87f', 1)
  const branches = [[-25, -54, 17], [21, -57, 19], [-9, -72, 22], [14, -78, 16], [-5, -97, 18], [-8, -55, 14]]
  for (const [i, [x, y, r]] of branches.entries()) {
    const green = ease(12.35 + i * 0.182, 13.19 + i * 0.182, t)
    if (!green)
      continue
    at(p, x + Math.cos(2.6 * t + i) * 1.6, y, 0, green * r / 20)
    const season = ease(13.3 + i * 0.105, 14.83 + i * 0.12, t)
    const crown = `rgb(${mix(207, 251, season)},${mix(221, 208, season)},${mix(150, 120, season)})`
    const middle = `rgb(${mix(84, 233, season)},${mix(156, 131, season)},${mix(121, 57, season)})`
    const shade = `rgb(${mix(39, 156, season)},${mix(78, 71, season)},${mix(80, 54, season)})`
    const canopy = ramp(p, 6, -22, -5, 18, crown, middle, shade)
    shape(p, 'M-17 7Q-26-6-14-12C-12-25 10-26 14-14Q28-9 18 6C24 15 2 25-7 17Q-22 22-17 7Z', canopy, '#633738', 0.85)
    shape(p, 'M-12-11L-7-14M1-16L5-15M9-8L13-6M-8-4L-6-7', null, '#ffe898', 1.5)
    shape(p, 'M-10 11L-6 6M6 12L10 7', null, '#95412e', 2)
    p.restore()
  }
  shape(p, 'M-2-21L-3-65M-2-40L19-58M-12-37L-24-52M-3-57L-17-67', null, '#853e2ed1', 2.4)
  for (const [i, release] of [14.74, 15.45, 16.58, 18.19].entries()) {
    const fall = (t - release) / 2.6
    if (fall < 0 || fall > 1)
      continue
    const x = (i % 2 ? 24 : -28) - 33 * fall + 11 * Math.sin(fall * 8)
    const y = mix(-72, -1, fall) + Math.sin(11 * fall) * 3
    leaf(p, x, y, 1.1 - 9 * fall, 0.52 * (1 - ease(0.85, 1, fall)))
  }
  p.restore()
}

export function restingGuitar(p: Pen) {
  contact(p, 19)
  at(p, 0, 0, 0.41)
  shape(p, 'M-1 0C-21 0-22-17-13-26-7-34-21-44-6-49Q1-52 8-49C21-42 9-34 15-25Q30 0-1 0Z', '#c5632b', navy, 2.2)
  shape(p, 'M-11-15Q-9-25-4-27C-2-36-13-48 1-48 19-48 5-34 13-26 30-4-10 9-11-15Z', '#ffbe64', '#ffde99')
  oval(p, 1, -29, 7, 7, '#273344')
  shape(p, 'M-2-38V-74L-4-83H6L5-38Z', '#8b4b3c', navy, 1.4)
  shape(p, 'M-4-80H7M-5-75H7M-6-14H8', null, navy, 2)
  shape(p, 'M1-76V-13', null, frost, 1.4)
  p.restore()
}

export function telescope(p: Pen, t: number, targetX: number, targetY: number, phone: number) {
  // Pivot the tube around the eyepiece, then solve for the joint underneath.
  const eyeX = 32
  const eyeY = -85
  const rise = between(t, 17.17, 17.83, 25.72, 26.34)
  const track = between(t, 17.66, 18.52, 25.46, 25.97)
  const angle = mix(mix(-0.52, -0.17, rise), Math.atan2(targetY - eyeY, targetX - eyeX), track)
  const scale = 1.9 * mix(0.62, 1, rise)
  const base = mix(98, 78, phone)
  const x = mix(base + 12, eyeX + 40 * scale * Math.cos(angle), track)
  const y = mix(-41, eyeY + 40 * scale * Math.sin(angle), rise)
  const pivotX = x - 5 * scale * Math.sin(angle)
  const pivotY = y + 5 * scale * Math.cos(angle)

  // The three feet stay planted on the curved surface while the camera moves.
  const span = mix(11, 33, between(t, 17.05, 17.53, 25.98, 26.42))
  const surface = (offset: number) => moonRadius - Math.sqrt(moonRadius ** 2 - offset ** 2)
  at(p, base, surface(base), Math.asin(base / moonRadius))
  contact(p, span + 14)
  p.restore()
  const legs = new Path2D()
  const brace = new Path2D()
  for (const side of [-1, 0, 1]) {
    const fx = base + (side ? side * span : -4)
    const fy = surface(fx) + (side ? 0 : 6)
    legs.moveTo(pivotX, pivotY)
    legs.lineTo(fx, fy)
    brace.lineTo(mix(pivotX, fx, 0.56), mix(pivotY, fy, side ? 0.56 : 0.61))
  }
  shape(p, legs, null, navy, 9)
  shape(p, legs, null, '#dbb681', 3.8)
  shape(p, brace, null, '#5a514e', 4)
  at(p, x, y, angle, scale)
  shape(p, 'M-40-4H-22V4H-40ZM-21-10H28V10H-21Z', ramp(p, 0, -9, 0, 10, '#fff2c5', '#d49850', '#835334'), navy, 1.8)
  shape(p, 'M-23-11H-18V11H-23ZM18-10H23V10H18ZM-40-6H-36V6H-40Z', '#36516c', navy)
  shape(p, 'M-15-7H12', null, frost, 1.9)
  shape(p, 'M-16 7H13M-12 5h12M-34 1h10', null, '#5c374490', 1.2)
  shape(p, 'M-15-9V9M15 9V-9', null, '#ffc771', 1.4)
  shape(p, 'M-26-5H-23M-26 5H-23', null, '#172744', 1.2)
  oval(p, 29, 0, 5, 11, '#273853', navy, 1.7)
  oval(p, 30, 0, 3, 8, '#779ebf')
  oval(p, 31, -4, 1, 2.7, frost)
  const glint = between(t, 18.68, 19.11, 19.16, 19.65)
  if (glint) {
    glow(p, 31, -6, 16, '#74d9ff', glint)
    gleam(p, 31, -6, glint * 5.7)
  }
  p.restore()
  const handle = new Path2D()
  const gripX = mix(base - 13, 56, rise)
  const gripY = mix(-14, -38, rise)
  handle.moveTo(pivotX, pivotY)
  handle.lineTo(gripX, gripY)
  shape(p, handle, null, navy, 6.7)
  shape(p, handle, null, '#cea577', 2.9)
  oval(p, gripX, gripY, 6.6, 6.6, '#414e66', navy, 2.5)
  oval(p, pivotX, pivotY, 10, 10, amber, navy, 3)
}
