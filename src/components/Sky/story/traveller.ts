import type { Pen } from './ink'
import { roofProgress, strikes } from './home'
import { amber, at, between, ease, frost, gleam, glow, mix, navy, oval, ramp, shape, tau } from './ink'
import { daylight } from './sky'

interface Pose {
  far?: boolean
  wave?: number
  tilt?: number
  playing?: number
  reach?: number
  walking?: number
  stride?: number
  facing?: number
  hammer?: number
  water?: number
}

const linen = '#f4edd9'
const seam = '#51637a'
const orange = '#ee6835'

function scarf(p: Pen, t: number, cool: boolean) {
  const scarf = cool ? '#4cc8d9' : orange
  const trim = cool ? '#b3fbf1' : '#ffbb67'
  const y = Math.sin(t * 2.8) * 5
  const v = Math.sin(t * 2.8 - 1) * 7
  const flag = new Path2D()
  flag.moveTo(-12, -56)
  flag.bezierCurveTo(-38, -72 + y, -47, -45 + v, -76, -60 + y)
  flag.bezierCurveTo(-68, -50 + y, -65, -52 + y, -62, -49 + y)
  flag.lineTo(-71, -42 + y)
  flag.bezierCurveTo(-45, -36 + v, -33, -65 + y, -10, -47)
  flag.closePath()
  at(p, -14, -52, y / 47)
  shape(p, 'M5-4C-12 2-18 21-40 18L-32 23-39 28Q-19 29 4 3Z', cool ? '#2184aa' : '#b64326', navy)
  p.restore()
  shape(p, flag, ramp(p, -74, 0, -11, 0, trim, scarf, scarf, cool ? '#19819c' : '#b0331b'), navy, 1.2)
  const fold = new Path2D()
  fold.moveTo(-66, -54 + y)
  fold.bezierCurveTo(-45, -44 + v, -37, -67 + y, -15, -56)
  shape(p, fold, null, trim, 1.5)
}

function helmet(p: Pen, t: number, tilt: number, front: number, far: boolean, facing: number) {
  const side = 1 - front
  at(p, side, -60, side * (tilt + Math.sin(t * 1.9) * 0.022))
  const shell = p.createRadialGradient(15 * side, -46, 7, 0, -24, 34)
  for (const [k, color] of ['#fffbee', '#fff4dc', '#b5c6d0', '#7188a6', '#31405f'].entries())
    shell.addColorStop(k / 4, color)
  shape(p, 'M-28-4Q-37-10-36-28C-35-49-19-61 2-61 20-61 35-48 36-28Q37-10 23-3C12 3-16 3-28-4Z', shell, navy, 2.3)
  shape(p, 'M-29-42C-16-67 23-66 33-40M-22-45Q-10-57 5-55', null, frost, 1.65)
  shape(p, 'M-17-47Q-9-55 12-53M-27-9L-15-3M-29-37Q-23-53-5-57', null, seam, 0.8)
  // The visor swings across the shell, exposing the other earpiece through the turn.
  at(p, -9 * front, 0)
  p.scale(1 + front * 0.12, 1)
  shape(p, 'M-12-9Q-23-17-16-37C-10-52 16-53 29-42Q39-31 32-14C27-5 0-1-12-9Z', '#778da3', navy, 1.6)
  const glass = ramp(p, 0, -46, 0, -7, '#255177', '#122544', '#08172b', '#182845', '#755454')
  const visor = 'M-10-11C-19-20-15-39-4-43 19-51 35-42 32-24 31-10 20-9 10-8Q-4-7-10-11Z'
  shape(p, visor, glass, '#091931', 1.7)
  const sun = daylight(t)
  if (!far && sun.light) {
    p.save()
    p.globalAlpha *= sun.light
    p.clip(new Path2D(visor))
    const sky = ramp(p, 0, -39, 0, -10, '#39519205', '#d3819f88', '#fda268d4', '#502f5d')
    shape(p, 'M-18-46H36V-15Q9-25-18-12Z', sky)
    const x = 9 - 58 * (sun.x - 0.5) * facing
    const y = -34 + 31 * (sun.y - 0.24)
    glow(p, x, y, 9, '#ff8845', 0.9)
    oval(p, x, y, 2.2, 2.2, '#fff5bb')
    shape(p, 'M-15-13Q5-23 33-15', null, '#fff1ba', 0.84)
    p.restore()
  }
  shape(p, 'M-12-19Q1-30 16-21T30-21C27-9 14-9 7-9Q-11-7-12-19', '#a9d7fc19')
  if (front)
    oval(p, 8, -41, 5.7 * front, 1.08 * front, '#bfeaff')
  p.save()
  p.globalAlpha *= side
  shape(p, 'M-8-36Q-4-42 6-42M-8-16L-10-21', null, '#b1ddff', 2.3)
  shape(p, 'M10-43L12-43M-3-34L-1-36', null, frost, 1.6)
  p.restore()
  shape(p, 'M4-9Q25-8 29-18', null, '#ffc98c', 1.1)
  const reflection = far ? between(t, 20, 21.3, 21.65, 22.6) : between(t, 25.32, 26.84, 27.18, 27.99)
  if (reflection)
    glow(p, 22, -26, 16, far ? '#ffb765' : '#70eafb', reflection * 0.74)
  p.globalAlpha *= (1 - front) * (1 - sun.light * 0.85)
  at(p, 19 + tilt * 6, -28 - tilt * 13, -0.34)
  oval(p, 0, 0, 4, 4, far ? '#90d2ff' : '#ffb667')
  if (far) {
    oval(p, -1.7, -1.8, 1.1, 1.1, '#4077ab')
    oval(p, 0, 2.4, 1.8, 1.3, '#4077ab')
  }
  else {
    shape(p, 'M-7 0Q0 2 7 0M-2-1H2', null, '#fff6d6', 1.05)
  }
  p.restore()
  gleam(p, 12, -32, 2.1 + 0.45 * Math.cos(3 * t))
  p.restore()
  if (front > 0.35) {
    at(p, 34, -23, 0, ease(0.35, 1, front))
    oval(p, 0, 0, 9.4, 12.6, '#4b6080', navy, 1.7)
    oval(p, 2, -1, 6.9, 10, linen, seam, 1.4)
    shape(p, 'M-1-3H5M-1 0H5M-1 3H5', null, seam, 1)
    p.restore()
  }
  at(p, -7 * front, 0)
  oval(p, -27, -23, 9.4, 12.6, '#4b6080', navy, 1.7)
  oval(p, -29, -24, 6.9, 10, linen, seam, 1.4)
  shape(p, 'M-32-26L-27-26M-32-23L-27-23M-31-20L-27-20', null, seam, 1)
  p.restore()
  shape(p, 'M-14-3L-10-5M-9-2L-5-4M-3-1L1-3', null, navy, 0.9)
  p.restore()
}

function hand(p: Pen, shade: CanvasGradient) {
  shape(p, 'M-5 0L-9 5Q-11 9-7 9L-5 8Q-4 17-1 16Q1 17 2 14Q5 15 6 11Q8 7 5 0Z', shade, navy, 1.55)
  shape(p, 'M-1 15L-1 11M2.5 14L3 11M5.5 11L5.5 8', null, seam, 0.9)
}

interface Arm {
  wave?: number
  reach?: number
  cool: boolean
  hammer?: number
  step: number
  rest: number
  grip: number
  strumming?: boolean
}

// Keep both sleeves articulated as the hands move from rest to the strings.
function arm(p: Pen, t: number, pose: Arm) {
  const { wave = 0, reach = 0, cool, hammer = 0, step, rest, grip, strumming } = pose
  const beat = Math.sin(11.3 * t)
  const hit = hammer ? Math.max(...strikes.map(start => between(t, start - 0.28, start, start + 0.018, start + 0.31))) : 0
  const swing = hammer ? (1.29 - (0.21 + 0.225 * roofProgress(t)) * hit) * hammer : 0
  // Keep the waving palm clear of the helmet, even at the inward wrist turn.
  const lift = wave * (1.33 + beat * 0.085)
  const shoulder = -0.29 - lift - 0.94 * reach - swing + 0.32 * step + 0.09 * rest
  const elbow = -0.33 - wave * (0.65 + 0.16 * beat) - reach * 0.23 - hammer * (0.42 - 0.45 * hit) + 0.8 * rest
  const fret = Math.sin(4 * t)
  const up = strumming ? -0.74 : 0.34 - 0.09 * fret
  const bend = strumming ? 2.146 + Math.sin(t * 11) * 0.24 : -2.52 + 0.14 * fret
  at(p, 16 + wave * 4, -47, mix(shoulder, up, grip))
  p.scale(1, 1 - 0.32 * rest * (1 - grip))
  const shade = ramp(p, -8, 0, 8, 0, '#839bb1', linen, frost)
  shape(p, 'M-7 1Q-6-9 3-7Q11-6 8 15L-7 16Z', shade, navy, 1.8)
  shape(p, 'M-7 7Q0 10 8 6', null, seam, 1.2)
  shape(p, 'M-7 11Q1 14 8 10', null, cool ? '#188cab' : orange, 3)
  p.translate(0, 16)
  p.rotate(mix(elbow, bend, grip))
  shape(p, 'M-7 0Q2-4 7 0L6 13H-6Z', shade, navy, 1.7)
  shape(p, 'M-6 4L2 4M-5 7L1 7', null, seam, 1.05)
  shape(p, 'M-7 11H7V16H-7Z', seam, navy)
  p.translate(0, 16)
  p.rotate(wave * beat * -0.33)
  if (hammer) {
    at(p, 0, 6, -0.72 - (1 - hit) * 0.1, hammer)
    shape(p, 'M-2-11H2V30H-2Z', '#deb678', navy)
    shape(p, 'M-9 27H8L12 34 5 32H-9Z', '#7891a7', navy)
    shape(p, 'M-8 28H5', null, frost)
    p.restore()
  }
  // Only the glove crosses in front of the fretboard.
  const wrist = grip && !strumming ? p.getTransform() : undefined
  if (!wrist)
    hand(p, shade)
  p.restore()
  return wrist
}

function wateringCan(p: Pen, t: number, pour: number) {
  at(p, 48, -30, 0.58 * pour, pour)
  shape(p, 'M-12-10Q-28-13-25-1C-25 11-17 9-10 9M-9-13Q-1-25 10-11', null, '#284664', 3.6)
  shape(p, 'M8 0L26-12 29-9 10 11Z', '#6abeb6', navy)
  shape(p, 'M24-16L26-17 33-10 30-8Z', '#ffc86a', navy)
  shape(p, 'M-14-12H12L14 11Q0 16-15 12Z', ramp(p, -12, 0, 12, 0, '#357283', '#92eee5', '#318893'), navy, 1.7)
  shape(p, 'M-12-7H11M-12 8H11', null, '#cbfbed')
  p.restore()
  if (pour < 0.84)
    return
  p.save()
  p.globalAlpha *= ease(0.84, 1, pour)
  for (let i = 0; i < 14; i++) {
    const fraction = (t * 2.2 + i / 14) % 1
    const drop = fraction ** 2
    at(p, mix(80, 96 + Math.sin(i * 10) * 7, fraction), -24 + 28 * drop, mix(-1.2, -0.29, fraction))
    oval(p, 0, 0, 1.15, 2.2 + 0.86 * drop, '#baf4ff')
    p.restore()
  }
  p.restore()
}

function guitar(p: Pen, t: number, playing: number) {
  const lift = 1 - ease(0.06, 0.9, playing)
  at(p, 21 * lift, 4 + 15 * lift, 0.023 * Math.cos(t * 5.5) + 0.16 * lift, 1.14)
  at(p, 3, -34, -0.35 + Math.cos(t * 4) * 0.029, ease(0, 0.6, playing))
  shape(p, 'M-17-13C-36-14-34 15-18 14C-10 15-11 7-3 9 10 14 11-12 0-10Q-6-7-10-10Z', '#92361d', navy, 1.8)
  shape(p, 'M-16-13C-33-13-31 12-17 11Q-12 11-8 8C12 12 10-11 0-10Q-8-8-11-11Z', '#e79445', '#ffcf71', 1.5)
  oval(p, -8, -1, 5, 5, '#462536', '#fff3b3', 1.4)
  shape(p, 'M0-4H34L37-6H49V3H37L34 2H0Z', '#673731', navy, 1.4)
  shape(p, 'M-18-4V4M-18-2H43M-18 0H43M40-7V4M46-7V4', null, '#ffdeb0', 0.9)
  shape(p, 'M3-3V2M7-3V2M11-3V2M15-3V2M19-3V2M28-3V2M33-3V2', null, '#ffe791', 0.85)
  shape(p, 'M-25-6Q-22-10-18-10M-28-1v2M-25 5l2 2', null, '#ffe7a6', 1.1)
  p.restore()
  for (let i = 0; i < 3; i++) {
    const v = (t * 1.15 + i / 3) % 1
    at(p, 41 + 22 * v + 4 * Math.sin(t * 4 + i), -51 - 39 * v, 0.17 + 0.2 * Math.sin(3 * t + i), 0.92)
    p.globalAlpha *= Math.sin(Math.PI * v) * ease(0.6, 1, playing)
    glow(p, 2, -3, 11, '#ffb45b', 0.36)
    oval(p, 0, 0, 3.5, 2.4, '#ffe29a', '#844726', 0.8)
    shape(p, 'M3 0V-10L8-8', null, '#844726', 2.9)
    shape(p, 'M3 0V-10L8-8', null, '#ffe29a', 1.68)
    p.restore()
  }
  p.restore()
}

export function traveller(p: Pen, t: number, pose: Pose) {
  const { far = false, wave = 0, reach = 0, playing = 0, tilt = 0, walking = 0, hammer = 0, water = 0, stride = 0, facing = 1 } = pose
  const step = Math.sin(stride * tau) * walking
  const square = ease(0, 0.82, 1 - Math.abs(facing))
  const trim = far ? '#30a7c8' : orange
  const fabric = ramp(p, -20, 0, 17, 0, '#7189a6', '#b6c4cc', '#fff5d6', '#ffead4')
  for (const side of [-1, 1]) {
    const phase = (stride + (side > 0 ? 0.5 : 0)) % 1
    const plant = phase <= 0.5
    const slide = plant ? 7.5 - phase * 30 : mix(-7.5, 7.5, ease(0.5, 1, phase))
    const lift = plant ? 0 : -Math.sin(phase * tau) * walking
    at(p, side * 10 + walking * slide, -3 - 6 * lift, lift * -0.22)
    p.scale(side, 1)
    shape(p, 'M-8-24L6-23 9-6 13-3 12 3H-6Z', fabric, navy, 1.8)
    shape(p, 'M-6-7H9L13-3V3H-6Z', '#52637b', navy)
    shape(p, 'M-7-16L7-14M-6-12L8-10M-5-1H10', null, '#1b3045', 1.2)
    shape(p, 'M-5-5H9', null, '#e5dcc8', 1.4)
    p.restore()
  }
  const nod = playing * Math.sin(t * 5.5)
  at(p, 0, -21 - Math.abs(step) * 3 + nod, 0.02 * Math.sin(t * 3) + 0.1 * reach + 0.065 * wave + 0.13 * water + nod * 0.038)
  p.translate(0, 21 + 1.1 * Math.sin(2.6 * t))
  p.save()
  p.scale(1 - square * 0.93, 1)
  p.globalAlpha *= 1 - square
  shape(p, 'M-27-53L-32-76', null, '#b8dae2', 1.6)
  oval(p, -32, -76, 2.2, 2.2, amber)
  shape(p, 'M-21-57H-15V-25H-29Q-34-26-34-33V-50Q-34-57-28-57Z', '#7087a4', navy, 2)
  shape(p, 'M-31-49H-19M-31-45H-24M-31-35H-18', null, '#c9d9e0', 2)
  scarf(p, t, far)
  p.restore()
  shape(p, 'M-19-53Q-18-61 4-61 18-60 20-49L17-21Q0-17-19-22Z', fabric, navy, 1.9)
  shape(p, 'M-19-28Q-4-24 18-27L19-21Q2-18-19-21Z', seam, navy)
  at(p, -7 * square, 0)
  shape(p, 'M0-49H15L14-35H-1Z', '#526884', navy)
  shape(p, 'M2-46H12M2-42H6', null, '#bcebf0', 1.25)
  oval(p, 11, -41, 1.7, 1.7, amber)
  p.restore()
  const grip = ease(0.06, 0.9, playing)
  const wrist = arm(p, t, { wave, reach: reach + water * 0.61, cool: far, hammer, step, rest: square, grip })
  if (playing)
    guitar(p, t, playing)
  if (wrist) {
    p.save()
    p.setTransform(wrist)
    hand(p, ramp(p, -8, 0, 8, 0, '#839bb1', linen, frost))
    p.restore()
  }
  p.save()
  p.scale(-1, 1)
  arm(p, t, { cool: far, step, rest: 1, grip, strumming: true })
  p.restore()
  shape(p, 'M-17-61Q3-56 19-60L20-53Q5-47-19-53Z', trim, navy, 1.7)
  shape(p, 'M-15-56L6-54', null, far ? '#a1ebfc' : '#ffbe76', 1)
  helmet(p, t, tilt + nod * 0.06, square, far, facing)
  if (water)
    wateringCan(p, t, water)
  if (wave > 0.02) {
    at(p, 59, -83, 0, wave)
    glow(p, 0, 0, 26, far ? '#74eaff' : '#ff8d45', 0.3)
    shape(p, 'M-8-10L-6-18M1-7L9-14M5 2L16-1', null, far ? '#a9fbff' : '#ffbd70', 2)
    p.restore()
  }
  p.restore()
}
