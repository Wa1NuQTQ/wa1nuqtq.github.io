import type { Model } from './export-surfaces.ts'
import type { ExportFormat, ExtraFiles } from './exports'
import { Color } from 'three'
import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'three/addons/libs/fflate.module.js'
import { filename, surfaces } from './export-surfaces.ts'
import { splitMaps } from './texture-maps.ts'

// Stream chunks of OBJ text directly into the compressor. Building one string
// for a dense hair mesh can exhaust the browser's maximum string length.
function writeOBJ(zip: Zip, { materials, parts }: Model, stem: string) {
  const mtl = new ZipPassThrough(`${stem}.mtl`)
  zip.add(mtl)
  for (const m of materials) {
    const lines = [
      `newmtl ${m.name}`,
      `Kd ${m.color.toArray().join(' ')}`,
      `Pr ${m.roughness}`,
      `Pm ${m.metallic}`,
      `d ${m.opacity}`,
    ]
    if (m.map)
      lines.push(`map_Kd ${m.map.path}`)
    if (m.normalMap)
      lines.push(`norm ${m.normalMap.path}`)
    mtl.push(strToU8(`${lines.join('\n')}\n\n`))
  }
  mtl.push(new Uint8Array(), true)

  const obj = new ZipDeflate(`${stem}.obj`, { level: 1 })
  zip.add(obj)
  let text = `# OneCap | metres, +Y up\nmtllib ${stem}.mtl\n`
  function line(row: string) {
    text += `${row}\n`
    if (text.length > 256 * 1024) {
      obj.push(strToU8(text))
      text = ''
    }
  }
  let vertex = 1
  let tex = 1
  let norm = 1
  const colors = parts.some(p => p.color)
  for (const p of parts) {
    line(`o ${p.name}`)
    if (p.material)
      line(`usemtl ${p.material.name}`)
    for (let i = 0; i < p.vertices; ++i) {
      const { x, y, z } = p.point(i)
      let rgb = ''
      if (p.color) {
        const c = p.color(i).convertLinearToSRGB()
        rgb = ` ${c.r.toFixed(5)} ${c.g.toFixed(5)} ${c.b.toFixed(5)}`
      }
      else if (colors) {
        rgb = ' 1 1 1'
      }
      line(`v ${x.toFixed(8)} ${y.toFixed(8)} ${z.toFixed(8)}${rgb}`)
    }
    if (p.uv) {
      for (let i = 0; i < p.vertices; ++i)
        line(`vt ${p.uv(i).toFixed(8)} ${(1 - p.uv(i, 1)).toFixed(8)}`)
    }
    if (p.normal) {
      for (let i = 0; i < p.vertices; ++i) {
        const { x, y, z } = p.normal(i)
        line(`vn ${x.toFixed(7)} ${y.toFixed(7)} ${z.toFixed(7)}`)
      }
    }
    const corner = (i: number) => {
      const j = p.indexAt(i)
      if (p.normal)
        return `${vertex + j}/${p.uv ? tex + j : ''}/${norm + j}`
      return p.uv ? `${vertex + j}/${tex + j}` : String(vertex + j)
    }
    for (let i = 0; i < p.count; i += 3)
      line(`f ${corner(i)} ${corner(i + 1)} ${corner(i + 2)}`)
    vertex += p.vertices
    if (p.uv)
      tex += p.vertices
    if (p.normal)
      norm += p.vertices
  }
  obj.push(strToU8(text), true)
}

// OBJ can share a spatial vertex across a UV seam without sharing its
// per-corner UV. No proximity threshold, smoothing or remeshing is used.
export function surfaceOBJ(model: Model) {
  const mesh = model.parts.find(p => p.name === 'Skin')
  if (!mesh?.uv)
    throw new Error('缺少头部表面或 UV。')
  const spatial = new Map<string, number>()
  const indices = new Uint32Array(mesh.vertices)
  const lines = ['# OneCap | metres, +Y up', 'o Skin']
  for (let i = 0; i < mesh.vertices; i++) {
    const { x, y, z } = mesh.point(i)
    const key = `${x} ${y} ${z}`
    if (!spatial.has(key)) {
      spatial.set(key, spatial.size + 1)
      lines.push(`v ${key}`)
    }
    indices[i] = spatial.get(key)!
  }
  for (let i = 0; i < mesh.vertices; i++)
    lines.push(`vt ${mesh.uv(i)} ${1 - mesh.uv(i, 1)}`)
  lines.push('s 1')
  const corner = (i: number) => {
    const j = mesh.indexAt(i)
    return `${indices[j]}/${j + 1}`
  }
  for (let i = 0; i < mesh.count; i += 3)
    lines.push(`f ${corner(i)} ${corner(i + 1)} ${corner(i + 2)}`)
  return new Blob([lines.join('\n'), '\n'], { type: 'text/plain' })
}

// Keep binary entries in their original form. Read them sequentially so a
// large head, its PLY and the textures don't need separate full-size buffers.
async function addFile(zip: Zip, path: string, blob: Blob) {
  const file = new ZipPassThrough(path)
  zip.add(file)
  const reader = blob.stream().getReader()
  for (;;) {
    const { value, done } = await reader.read()
    if (done)
      break
    file.push(value)
  }
  file.push(new Uint8Array(), true)
}

// A fitting scan needs visible eyes and a clean silhouette. Deliver the
// coloured head as a separate OBJ even if the full scene was also selected.
function fittingScan(model: Model): Model {
  const names = ['Skin', 'left_eye', 'right_eye']
  const parts = model.parts.filter(p => names.includes(p.name))
  if (!names.every(name => parts.some(p => p.name === name)))
    throw new Error('模型缺少面部拟合所需的眼球或皮肤。')
  const materials = model.materials.filter(m => parts.some(p => p.material === m))
    .map(m => ({ ...m, normalMap: undefined }))
  const images = model.images.filter(image => materials.some(m => m.map === image))
  return { parts, materials, images }
}

async function writeMaps(zip: Zip, model: Model, selected: Set<ExportFormat>, hdr?: Blob) {
  const { images } = model
  const channels = selected.has('textures') || selected.has('fbx') ? await splitMaps(images) : []
  for (const { path, blob } of [...images, ...channels])
    await addFile(zip, path, blob)
  const notes = ['OneCap', 'BaseColor 为 sRGB 底色。']
  if (selected.has('textures') && hdr) {
    await addFile(zip, 'head.hdr', hdr)
    notes.push('head.hdr 是重建时估计的环境光，按等距柱状全景图载入。')
  }
  if (images.some(m => m.path.includes('_Normal_')))
    notes.push('Normal 为切线空间法线（+Y）。')
  if (images.some(m => m.path.includes('_ORM_Specular_')))
    notes.push('ORM_Specular 为线性数据。R 遮蔽，G 粗糙度，B 金属度，A 镜面强度。')
  if (channels.length)
    notes.push('textures/channels 中是拆分后的灰度贴图，按非颜色数据读取。')
  if (selected.has('obj') || selected.has('fit'))
    notes.push('解压后保持目录结构再导入 OBJ。模型单位为米，Y 轴向上。')
  if (selected.has('obj'))
    notes.push('MTL 提供基础材质。透射、光照和完整 PBR 效果请使用 GLB。')
  if (selected.has('fit'))
    notes.push('文件名以 -fit 结尾的 OBJ 只保留头部皮肤、双眼和底色，供面部拟合参考，不含 MetaHuman 模板或绑定。')
  if (selected.has('fbx'))
    notes.push('FBX 为静态分件模型，去除头发和眼部透明层。没有蒙皮或表情绑定。按目标引擎检查材质通道。')
  await addFile(zip, 'README.txt', new Blob([notes.join('\n')]))
}

async function sampleTexture(blob: Blob) {
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none' })
  const { width, height } = bitmap
  const canvas = new OffscreenCanvas(width, height)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const { data } = ctx.getImageData(0, 0, width, height)
  const color = new Color()
  return (u: number, v: number) => {
    const x = Math.max(0, Math.min(width - 1, Math.floor(u * width)))
    const y = Math.max(0, Math.min(height - 1, Math.floor(v * height)))
    const pos = 4 * (x + y * width)
    return color.setRGB(data[pos] / 255, data[pos + 1] / 255, data[pos + 2] / 255).convertSRGBToLinear()
  }
}

async function ply(model: Model) {
  // PLY viewers normally draw opaque triangles. Omit refractive overlays so
  // the sampled eye colours remain visible through the cornea.
  const parts = model.parts.filter(p => (p.material?.opacity ?? 1) > 0.5)
  const vertices = parts.reduce((n, p) => n + p.vertices, 0)
  const faces = parts.reduce((n, p) => n + p.count / 3, 0)
  const header = [
    'ply',
    'format binary_little_endian 1.0',
    'comment OneCap | metres, +Y up, sRGB',
    `element vertex ${vertices}`,
    'property float x',
    'property float y',
    'property float z',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    `element face ${faces}`,
    'property list uchar int vertex_indices',
    'end_header\n',
  ].join('\n')
  const data = new DataView(new ArrayBuffer(vertices * 15 + faces * 13))
  let vertex = 0
  let face = vertices * 15
  const c = new Color()
  for (const p of parts) {
    const map = p.material?.map && p.uv ? await sampleTexture(p.material.map.blob) : undefined
    for (let i = 0; i < p.vertices; ++i) {
      const { x, y, z } = p.point(i)
      const j = (vertex + i) * 15
      data.setFloat32(j, x, true)
      data.setFloat32(j + 4, y, true)
      data.setFloat32(j + 8, z, true)
      c.setRGB(1, 1, 1)
      if (p.material)
        c.copy(p.material.color)
      if (map && p.uv)
        c.multiply(map(p.uv(i), p.uv(i, 1)))
      if (p.color)
        c.multiply(p.color(i))
      c.convertLinearToSRGB()
      data.setUint8(j + 12, Math.round(c.r * 255))
      data.setUint8(j + 13, Math.round(c.g * 255))
      data.setUint8(j + 14, Math.round(c.b * 255))
    }
    for (let i = 0; i < p.count; i += 3) {
      data.setUint8(face, 3)
      for (let k = 0; k < 3; ++k)
        data.setInt32(face + 1 + 4 * k, vertex + p.indexAt(i + k), true)
      face += 13
    }
    vertex += p.vertices
  }
  return new Blob([header, data], { type: 'application/octet-stream' })
}

interface ExportRequest extends ExtraFiles { glb: Blob, formats: ExportFormat[], stem: string }

export async function convert({ glb, formats, stem, png, blend, fbx, hdr }: ExportRequest) {
  const selected = new Set(formats)
  if (!selected.size)
    throw new Error('请选择导出格式。')
  if (selected.has('png') && !png)
    throw new Error('未能获取预览图。')
  if ((selected.has('blend') && !blend) || (selected.has('fbx') && !fbx))
    throw new Error('缺少工程文件。')
  const single = selected.size === 1
  if (single && selected.has('blend'))
    return blend!
  if (single && selected.has('glb'))
    return glb
  if (single && selected.has('png'))
    return png!

  const chunks: BlobPart[] = []
  const zip = new Zip((error, bytes) => {
    if (error)
      throw error
    chunks.push(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  })
  const name = filename(stem)
  const obj = selected.has('obj')
  const fit = selected.has('fit')
  const maps = obj || selected.has('textures') || selected.has('fbx')
  const meshes = obj || fit || selected.has('ply') || selected.has('surface')
  if (meshes || maps) {
    const model = await surfaces(glb, !meshes)
    if (selected.has('textures') && !model.images.length)
      throw new Error('模型没有内嵌贴图。')
    if (obj)
      writeOBJ(zip, model, name)
    const scan = fit ? fittingScan(model) : null
    if (scan)
      writeOBJ(zip, scan, name.endsWith('-fit') ? name : `${name}-fit`)
    if (maps || scan)
      await writeMaps(zip, maps ? model : scan!, selected, hdr)
    if (selected.has('surface')) {
      const surface = surfaceOBJ(model)
      if (single)
        return surface
      await addFile(zip, `${name}-surface.obj`, surface)
    }
    if (selected.has('ply')) {
      const mesh = await ply(model)
      if (single)
        return mesh
      await addFile(zip, `${name}.ply`, mesh)
    }
  }
  if (selected.has('blend'))
    await addFile(zip, `${name}.blend`, blend!)
  if (selected.has('fbx'))
    await addFile(zip, `${name}-static.fbx`, fbx!)
  if (selected.has('glb'))
    await addFile(zip, `${name}.glb`, glb)
  if (selected.has('png'))
    await addFile(zip, `${name}.png`, png!)
  zip.end()
  return new Blob(chunks, { type: 'application/zip' })
}

globalThis.onmessage = async ({ data }: MessageEvent<ExportRequest | { preview: true, glb: Blob }>) => {
  try {
    if ('preview' in data) {
      const { images } = await surfaces(data.glb, true)
      globalThis.postMessage([...images, ...await splitMaps(images)])
      return
    }
    globalThis.postMessage(await convert(data))
  }
  catch {
    globalThis.postMessage('无法转换此模型，请下载原始 GLB。')
  }
}
