import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three'

export interface BodyOptions {
  height: number
  build: number
  color: string
  handColor?: string
}

// Half sections in millimetres on the 172 cm dress form. The front is +Z.
type Section = [y: number, x: number, z: number, radiusX: number, radiusZ: number]
type Surface = (p: Section, angle: number) => Vector3
type Path = (fraction: number) => Vector3

const tau = Math.PI * 2
const { sin, cos, exp } = Math

function interpolate(profile: Section[], t: number): Section {
  const j = Math.min(profile.length - 2, Math.floor(t))
  const a = profile[Math.max(0, j - 1)]
  const b = profile[j]
  const c = profile[j + 1]
  const d = profile[Math.min(j + 2, profile.length - 1)]
  const u = t - j
  return b.map((v, i) => {
    const l = 0.5 * (c[i] - a[i])
    const r = 0.5 * (d[i] - b[i])
    return v + u * (l + u * (3 * (c[i] - v) - 2 * l - r + u * (2 * (v - c[i]) + l + r)))
  }) as Section
}

class Fabric {
  private xyz: number[] = []
  private uv: number[] = []
  private faces: number[] = []
  private seams: number[] = []
  private patches: number[] = []

  private name: string
  private tint: Color

  constructor(name: string, tint: Color) {
    this.name = name
    this.tint = tint
  }

  // Sew a regular grid, including a separate UV seam at the back. Right and
  // left panels are wound in opposite directions before reflecting the points.
  sew(rows: number, sides: number, side: number, row: (v: number) => (angle: number) => Vector3) {
    this.patches.push(this.uv.length)
    for (let i = 0; i <= rows; ++i) {
      const sample = row(i / rows)
      const first = this.xyz.length / 3
      this.seams.push(first, first + sides)
      for (let j = 0; j <= sides; ++j) {
        const p = sample((j / sides - 0.5) * tau)
        const index = this.xyz.length / 3
        this.xyz.push(side * p.x, p.y, p.z)
        this.uv.push(j / sides, i / rows)
        if (i === rows || j === sides)
          continue
        const next = index + sides + 1
        if (side === 1)
          this.faces.push(index, index + 1, next, next, index + 1, next + 1)
        else
          this.faces.push(index, next, index + 1, next, next + 1, index + 1)
      }
    }
  }

  panel(profile: Section[], surface: Surface, side = 1, sides = 28, resolution = 3) {
    this.sew((profile.length - 1) * resolution, sides, side, (v) => {
      const section = interpolate(profile, v * (profile.length - 1))
      return a => surface(section, a)
    })
    return (index: number, angle: number) => surface(interpolate(profile, index), angle)
  }

  trim(path: Path, radius: number, side = 1, segments = 24) {
    const forward = new Vector3(0, 0, 1)
    this.sew(segments, 8, side, (v) => {
      const p = path(v)
      const along = path(Math.min(1, v + 0.001)).sub(path(Math.max(0, v - 0.001))).normalize()
      const width = new Vector3().crossVectors(along, forward).normalize()
      const normal = new Vector3().crossVectors(width, along)
      return a => p.clone().addScaledVector(width, sin(a) * radius).addScaledVector(normal, cos(a) * radius)
    })
  }

  mesh(width: number, length: number) {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    // Keep the garment islands separate if users paint their own textures.
    const tiles = Math.ceil(Math.sqrt(this.patches.length))
    const uv = new Float32BufferAttribute(this.uv, 2)
    this.patches.forEach((start, tile) => {
      const end = this.patches[tile + 1] ?? this.uv.length
      for (let i = start / 2; i < end / 2; i++) {
        uv.setXY(i, (tile % tiles + 0.02 + uv.getX(i) * 0.96) / tiles, (Math.floor(tile / tiles) + 0.02 + uv.getY(i) * 0.96) / tiles)
      }
    })
    geometry.setAttribute('uv', uv)
    geometry.setIndex(this.faces)
    geometry.scale(width, length, width)
    geometry.computeVertexNormals()
    const normals = geometry.getAttribute('normal')
    const n = new Vector3()
    const edge = new Vector3()
    for (let k = 0; k < this.seams.length; k += 2) {
      const left = this.seams[k]
      const right = this.seams[k + 1]
      n.fromBufferAttribute(normals, left).add(edge.fromBufferAttribute(normals, right)).normalize()
      normals.setXYZ(left, n.x, n.y, n.z)
      normals.setXYZ(right, n.x, n.y, n.z)
    }
    const material = new MeshStandardMaterial({ color: this.tint, roughness: 0.85 })
    material.name = this.name
    const mesh = new Mesh(geometry, material)
    mesh.name = this.name
    return mesh
  }
}

function ellipse([y, x, z, w, d]: Section, a: number) {
  return new Vector3(x + w * sin(a), y, z + d * cos(a))
}

function drape([y, x, z, w, d]: Section, a: number, strength: number) {
  const wave = 0.033 * sin(7 * a + 0.015 * y) + 0.025 * sin(4 * a - 0.017 * y)
  const fold = (0.05 * sin(y * 0.093 + 2.6 * sin(a)) + 0.024 * sin(y * 0.164 - 3 * cos(a))) * sin(2 * a + 0.45)
  const delta = 1 + strength * (wave + fold)
  return ellipse([y, x, z, w * delta, d * delta], a)
}

export function body({ height, build, color, handColor }: BodyOptions): Group {
  const jacket = new Fabric('Jacket', new Color(color))
  const rib = new Fabric('Rib', new Color(color).multiplyScalar(0.62))
  const pants = new Fabric('Trousers', new Color('#303641'))
  const trim = new Fabric('Trim', new Color('#202631'))
  const piping = new Fabric('Piping', new Color('#a8b9c4'))
  const accent = new Fabric('Details', new Color('#ef8244'))
  const shoes = new Fabric('Sneakers', new Color('#ded9cf'))
  const laces = new Fabric('Sole', new Color('#f8f4ec'))
  const hands = new Fabric('Hands', new Color(handColor ?? '#bb8167'))
  const size = 1 + build * 0.17
  const offset = build * 25
  const front = jacket.panel([
    [844, 0, -7, 175, 123],
    [875, 0, -7, 192, 138],
    [911, 0, -4, 186, 129],
    [954, 0, -1, 183, 122],
    [1022, 0, 0, 174, 116],
    [1112, 0, 0, 175, 119],
    [1210, 0, 1, 198, 133],
    [1282, 0, 0, 211, 136],
    [1344, 0, -8, 220, 119],
    [1381, 0, -8, 202, 99],
    [1405, 0, -6, 146, 87],
    [1424, 0, -4, 76, 79],
  ], ([y, x, z, w, d], a) => {
    const width = 1 + build * Math.min(0.17, (1424 - y) * 0.0013)
    const folds = (0.16 + 0.5 * exp(-(((y - 918) / 98) ** 2))) * Math.min(1, (y - 844) / 60)
    return drape([y, x, z, w * width, d * width], a, folds * Math.min(1, 3 * Math.abs(sin(a))))
  }, 1, 60, 5)
  rib.panel([
    [822, 0, -8, 133 * size, 70 * size],
    [819, 0, -8, 167 * size, 123 * size],
    [822, 0, -7, 178 * size, 127 * size],
    [851, 0, -7, 179 * size, 129 * size],
    [856, 0, -7, 171 * size, 123 * size],
  ], ellipse, 1, 48)
  rib.panel([
    [1404, 0, -2, 89, 88],
    [1423, 0, 0, 84, 84],
    [1459, 0, 0, 81, 82],
    [1465, 0, 0, 78, 79],
    [1462, 0, 0, 58, 58],
    [1450, 0, 0, 51, 51],
  ], ellipse, 1, 48, 2)
  trim.trim(t => front(t * 11, 0), 4.6, 1, 52)
  trim.trim(t => new Vector3(0, 821 + t * 29, (126 + t * 2) * size - 7), 4.6, 1, 5)
  trim.trim(t => new Vector3(0, 1413 + t * 49, 84 - t * 2), 4.6)
  accent.trim(t => new Vector3(5 - t * 5, 1405 + t * 36, 93 - 6 * t), 5.2, 1, 5)

  for (const side of [-1, 1]) {
    const pocket = (t: number) => {
      const p = front(1.62 + t * 3.25, 1.11 - t * 0.54)
      return p.set(p.x * 1.014, p.y, p.z * 1.015)
    }
    trim.trim(pocket, 3.75, side, 34)
    accent.trim(t => pocket(0.86 + t * 0.14).add(new Vector3(2, 0, 2)), 4.1, side, 6)
    piping.trim(t => front(6.03 + t * 4.87, 1.29 - 0.72 * t), 1.9, side)
    const sleeve = jacket.panel([
      [863, 359 + offset, 36, 42, 46],
      [888, 351 + offset, 25, 55, 59],
      [930, 338 + offset, 14, 54, 57],
      [1017, 313 + offset, -8, 60, 65],
      [1080, 290 + offset, -26, 61, 68],
      [1116, 277 + offset, -24, 60, 72],
      [1200, 242 + offset, -20, 67, 79],
      [1291, 204 + offset, -16, 74, 94],
      [1345, 181 + offset, -14, 70, 89],
      [1378, 169 + offset, -12, 51, 58],
      [1398, 140 + offset, -14, 8, 18],
    ], ([y, x, z, w, d], a) => {
      const strength = 0.23 + exp(-(((y - 1090) / 65) ** 2)) + exp(-(((y - 907) / 59) ** 2))
      const arm = drape([y, x, z, w * (1 + 0.1 * build), d * (1 + 0.1 * build)], a, strength)
      arm.y += (arm.x - x) * 0.29
      return arm
    }, side, 36, 5)
    piping.trim(t => sleeve(t * 9.65, 1.48), 2.1, side, 52)
    rib.panel([
      [827, 370 + offset, 42, 16, 20],
      [825, 370 + offset, 42, 35, 37],
      [830, 369 + offset, 41, 39, 40],
      [866, 358 + offset, 35, 43, 46],
      [884, 352 + offset, 30, 42, 45],
    ], (r, a) => {
      const p = ellipse(r, a)
      p.y += (p.x - r[1]) * 0.29
      return p
    }, side)
    const leg = pants.panel([
      [142, 154, -1, 44, 47],
      [161, 153, -2, 58, 64],
      [178, 151, -2, 57, 62],
      [223, 147, -10, 60, 65],
      [341, 137, -12, 70, 82],
      [419, 132, 0, 69, 77],
      [490, 123, 12, 70, 79],
      [585, 117, 0, 80, 90],
      [706, 96, -8, 95, 104],
      [775, 84, -10, 102, 109],
      [823, 75, -9, 89, 95],
      [858, 64, -8, 85, 86],
    ], ([y, x, z, w, d], a) => {
      const shape = 1 + build * (0.045 + 0.125 * y / 822)
      const wrinkle = 0.22 + 0.68 * exp(-(((y - 480) / 75) ** 2)) + 0.83 * exp(-(((y - 168) / 87) ** 2))
      const p = drape([y, x * shape, z, w * shape, d * shape], a, wrinkle)
      // At the hips each leg opens into one half of the same waistband.
      const rise = Math.max(0, Math.min(1, (y - 683) / 131))
      const phi = Math.max(0, (Math.asin(sin(a)) + Math.PI / 2 - Math.PI / 9) * 9 / 16)
      const depth = Math.min(1, Math.max(-1, cos(a) * 2.9))
      const hip = new Vector3(171 * size * sin(phi) - 0.6, y, -7 + 117 * size * cos(phi) * depth)
      return p.lerp(hip, rise * rise * (3 - 2 * rise))
    }, side, 36, 5)
    trim.trim(t => leg(t * 10, 1.56), 2.6, side, 58)
    const ankle = 154 * (1 + build * 0.07)
    trim.panel([[71, ankle, -2, 36, 43], [116, ankle, -3, 38, 45], [120, ankle, -3, 46, 54], [151, ankle, -2, 49, 55], [166, ankle, -2, 44, 49]], ellipse, side)
    sneaker(ankle, side, trim, shoes, laces, rib, accent)
    hand(hands, side, offset)
  }

  const group = new Group()
  group.name = 'Outfit'
  for (const item of [jacket, rib, pants, trim, piping, accent, shoes, laces, hands])
    group.add(item.mesh((height / 172) ** 0.63 / 1000, (height * 10 - 255) / 1465000))
  return group
}

function sneaker(x: number, side: number, trim: Fabric, shoes: Fabric, laces: Fabric, rib: Fabric, accent: Fabric) {
  const shoe = (r: Section, a: number) => {
    const p = ellipse(r, a)
    p.x = x + p.x * (1 + 0.27 * cos(a) ** 2 + 0.08 * cos(a)) + p.z * 0.13
    p.y += Math.max(0, (p.z - 140) * 0.18)
    return p
  }
  trim.panel([[0, 0, 55, 0.5, 1], [0, 0, 55, 25, 67], [0, 0, 55, 49, 123], [2, 0, 56, 54, 129], [11, 0, 56, 55, 129]], shoe, side, 32, 1)
  laces.panel([[8, 0, 56, 54, 129], [12, 0, 56, 56, 131], [32, 0, 56, 56, 129], [36, 0, 56, 50, 126]], shoe, side)
  const upper = shoes.panel([
    [26, 0, 57, 54, 125],
    [50, 0, 55, 53, 124],
    [61, 0, 49, 51, 115],
    [75, 0, 27, 49, 93],
    [110, 0, 3, 47, 67],
    [117, 0, 1, 43, 61],
    [109, 0, 1, 35, 40],
    [99, 0, 1, 27, 36],
  ], shoe, side, 32)
  rib.panel([[34, 0, -51, 17, 16], [45, 0, -45, 25, 28], [92, 0, -43, 21, 26], [106, 0, -41, 15, 20]], shoe, side)
  for (let j = 0; j < 5; ++j) {
    laces.trim(t => upper(2.83 + j * 0.315, (t - 0.5) * 1.03), 3.3, side, 9)
  }
  accent.trim(t => upper(1.06 + t * 1.2, 1.62 + 0.66 * t), 4.3, side, 10)
}

function hand(skin: Fabric, side: number, offset: number) {
  const palm = (r: Section, a: number) => {
    const p = ellipse(r, a)
    p.x += 382 + offset + (780 - p.y) * 0.19 + p.z * 0.25
    p.z += 55 + (780 - p.y) * 0.2
    return p
  }
  skin.panel([
    [728, 0, 2, 2, 14],
    [723, 0, 2, 8, 31],
    [735, 0, 0, 15, 38],
    [755, 0, 0, 17, 39],
    [792, 0, 0, 18, 34],
    [818, 0, -1, 20, 30],
    [852, 0, -4, 26, 34],
  ], palm, side, 20)
  for (const [z, len, r] of [[-28, 51, 7.6], [-10, 69, 8.8], [9, 78, 9.2], [28, 70, 9]]) {
    skin.panel([
      [738 - len, -17, z * 1.13, 0.6, 0.6],
      [744 - len, -15, z * 1.13, r * 0.8, r * 0.8],
      [738 - len * 0.57, -3, z * 1.07, r * 0.92, r * 0.92],
      [738 - len * 0.2, 1, z, r, r],
      [749, 0, z * 0.86, r, r],
    ], palm, side, 12, 2)
  }
  skin.panel([
    [711, -27, 47, 1, 1],
    [718, -27, 46, 8, 8],
    [739, -22, 42, 11, 11],
    [771, -14, 31, 13, 15],
    [792, -4, 14, 9, 14],
  ], palm, side, 14)
}

// The public fitting dummy contains no reconstruction or user geometry.
export function mannequin() {
  const ivory = '#d9d6cf'
  const group = body({ height: 172, build: 0, color: '#426285', handColor: ivory })
  const form = new Fabric('Mannequin', new Color(ivory))
  form.panel([
    [1417, 0, 0, 47, 51],
    [1480, 0, 0, 51, 53],
    [1515, 0, 4, 50, 56],
    [1560, 0, 3, 52, 54],
  ], ellipse, 1, 48)
  form.panel([
    [1494, 0, 75, 2, 2],
    [1499, 0, 67, 27, 28],
    [1512, 0, 51, 47, 52],
    [1548, 0, 26, 64, 83],
    [1590, 0, 14, 71, 98],
    [1627, 0, 9, 76, 100],
    [1660, 0, 8, 73, 96],
    [1689, 0, 5, 63, 78],
    [1710, 0, 4, 41, 53],
    [1719, 0, 3, 18, 25],
    [1720, 0, 3, 0.3, 0.4],
  ], ellipse, 1, 64)
  for (const side of [-1, 1]) {
    form.panel([
      [1556, 71, 10, 0.3, 1],
      [1570, 72, 10, 7, 13],
      [1595, 75, 8, 9, 15],
      [1616, 74, 6, 0.3, 1],
    ], ellipse, side, 20)
  }
  group.add(form.mesh(0.001, 0.001))
  return group
}
