import type { Object3D, Scene, WebGLRenderer } from 'three'
import {
  AdditiveBlending,
  BufferAttribute,
  DataTexture,
  DataUtils,
  DirectionalLight,
  EquirectangularReflectionMapping,
  HalfFloatType,
  HemisphereLight,
  LinearFilter,
  LinearSRGBColorSpace,
  MathUtils,
  Mesh,
  PCFShadowMap,
  RGBAFormat,
  Texture,
  Vector3,
} from 'three'

// A small linear HDR environment, generated once per viewer. The softboxes
// have angular extent, so the same source gives a sharp glint on the cornea,
// a broad highlight on the skin and a much softer one on the hair.
function softboxes(source?: DataTexture) {
  const width = 512
  const height = width / 2
  const data = new Uint16Array(width * height * 4)
  const panels = [
    { center: new Vector3(-0.54, 0.53, 1), w: 0.33, h: 0.43, rgb: [5.4, 5.12, 4.85] },
    { center: new Vector3(1, 0.08, 0.75), w: 0.24, h: 0.54, rgb: [1.32, 1.53, 1.85] },
    { center: new Vector3(0.65, 0.87, -1), w: 0.52, h: 0.27, rgb: [4.1, 4.8, 6.1] },
  ].map(({ center, ...box }) => {
    center.normalize()
    const right = new Vector3(center.z, 0, -center.x).normalize()
    return { center, right, up: center.clone().cross(right), ...box }
  })
  const ray = new Vector3()
  const panorama = source?.image.data as Uint16Array | undefined
  const side = source?.image.width ?? 0
  for (let y = 0; y < height; y++) {
    const v = ((y + 0.5) / height - 0.5) * Math.PI
    for (let x = 0; x < width; x++) {
      const u = ((x + 0.5) / width - 0.5) * Math.PI * 2
      ray.set(Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u))
      const base = 0.27 + 0.095 * ray.y
      let r = base
      let g = base
      let b = base * 1.06
      for (const light of panels) {
        const d = ray.dot(light.center)
        if (d < 0.6)
          continue
        const edge = Math.max(Math.abs(ray.dot(light.right)) / light.w, Math.abs(ray.dot(light.up)) / light.h) / d
        const weight = 1 - MathUtils.smoothstep(edge, 0.82, 1.14)
        r += light.rgb[0] * weight
        g += light.rgb[1] * weight
        b += light.rgb[2] * weight
      }
      const i = (y * width + x) * 4
      // Retain a little of the estimated light and its reflections under
      // the softboxes. The original preset uses the unmodified panorama.
      if (panorama) {
        const pos = (Math.floor((y + 0.5) * side / width) * side + Math.floor((x + 0.5) * side / width)) * 4
        r = MathUtils.lerp(r, DataUtils.fromHalfFloat(panorama[pos]), 0.24)
        g = MathUtils.lerp(g, DataUtils.fromHalfFloat(panorama[pos + 1]), 0.24)
        b = MathUtils.lerp(b, DataUtils.fromHalfFloat(panorama[pos + 2]), 0.24)
      }
      data[i] = DataUtils.toHalfFloat(r)
      data[i + 1] = DataUtils.toHalfFloat(g)
      data[i + 2] = DataUtils.toHalfFloat(b)
      data[i + 3] = 0x3C00
    }
  }
  return radiance(data, width, height)
}

function radiance(data: Uint16Array, width: number, height: number) {
  const map = new DataTexture(data, width, height, RGBAFormat, HalfFloatType)
  map.colorSpace = LinearSRGBColorSpace
  map.minFilter = map.magFilter = LinearFilter
  map.mapping = EquirectangularReflectionMapping
  map.needsUpdate = true
  return map
}

// OneCap's longitude runs from +Z towards +X. Three measures it from +X
// towards +Z. Convert pixel centres, including the vertical scanline order.
export async function sourceLight(file: Blob) {
  const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js')
  // Check allocation bounds before HDRLoader decodes a locally chosen file.
  const header = await file.slice(0, 2048).text()
  const dimensions = /^[ \t]*-Y\s+(\d+)\s+\+X\s+(\d+)\s*$/m.exec(header)
  if (file.size > 16 * 1024 * 1024 || !dimensions || +dimensions[2] !== 2 * +dimensions[1]
    || +dimensions[2] < 16 || +dimensions[2] > 4096 || +dimensions[2] % 4) {
    throw new Error('请选择 OneCap 导出的 2:1 HDR 环境光。')
  }
  const { data, width, height } = new HDRLoader().setDataType(HalfFloatType).parse(await file.arrayBuffer())
  const out = new Uint16Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const u = (width + width / 4 - 1 - x) % width
      const j = ((height - 1 - y) * width + u) * 4
      out[j] = data[i]
      out[j + 1] = data[i + 1]
      out[j + 2] = data[i + 2]
      out[j + 3] = 0x3C00
    }
  }
  return radiance(out, width, height)
}

export function lights(scene: Scene, renderer: WebGLRenderer, source?: DataTexture) {
  // Three prefilters equirectangular lighting for the roughness at each pixel.
  const ibl = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')
  const studio = ibl ? softboxes(source) : null
  const key = new DirectionalLight(0xFFF9F2)
  const rim = new DirectionalLight(0xD6E4FF)
  const fill = new HemisphereLight(0xFFFDF9, 0xC3CFDD)
  scene.add(key, key.target, rim, fill)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 5
  key.shadow.intensity = 0.7
  key.shadow.bias = -0.00016
  key.shadow.normalBias = 0.00048
  const direction = new Vector3(-3, 4, 5)
  // Orbiting changes only the camera. Cache the shadow until the model,
  // pose or lighting changes, even for the full strand model.
  function shadows(center?: Vector3, radius = 0.235) {
    if (center) {
      key.target.position.copy(center)
      Object.assign(key.shadow.camera, {
        top: radius,
        bottom: -radius,
        left: -radius,
        right: radius,
        near: 7 - radius * 2,
        far: 7 + radius * 2,
      })
      key.shadow.camera.updateProjectionMatrix()
    }
    key.position.copy(direction).setLength(7).add(key.target.position)
    renderer.shadowMap.needsUpdate = true
  }
  function apply(degrees = 0, strength = 1, original = false, elevation = 0) {
    const useSource = original && !!source && ibl
    scene.environment = useSource ? source : studio
    // Tilt the rig in its own frame, then orbit it around the head. Reflections
    // and direct shadows must continue to point to the same light sources.
    const rotation = scene.environmentRotation.set(-MathUtils.degToRad(elevation), MathUtils.degToRad(degrees), 0, 'YXZ')
    scene.environmentIntensity = strength * (useSource ? 1 : 0.76)
    direction.set(-2.2, 3.8, 5.4).applyEuler(rotation)
    rim.position.set(3, 3.5, -4).applyEuler(rotation)
    key.intensity = useSource ? 0 : strength * (ibl ? 1.09 : 1.8)
    rim.intensity = useSource ? 0 : strength * (ibl ? 1.14 : 1.25)
    fill.intensity = ibl ? 0 : strength * 1.82
    shadows()
    return direction
  }
  apply()
  return {
    hasSource: !!source && ibl,
    apply,
    shadows,
    dispose() {
      scene.environment = null
      key.shadow.dispose()
      studio?.dispose()
      source?.dispose()
    },
  }
}

export function prepareMaterials(object: Object3D, renderer: WebGLRenderer) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  object.traverse((item) => {
    if (!(item instanceof Mesh))
      return
    item.castShadow = item.receiveShadow = !['Cornea', 'Tearline'].includes(item.material.name)
    // Keep the GLTFLoader colour space, tangents, packed RGBA maps and
    // individual eye materials. Only improve filtering on oblique surfaces.
    for (const value of Object.values(item.material)) {
      if (value instanceof Texture)
        value.anisotropy = anisotropy
    }
    if (['teeth', 'tongue', 'gums'].includes(item.name) && !item.geometry.hasAttribute('color')) {
      const points = item.geometry.getAttribute('position')
      const colors = new Float32Array(points.count * 3)
      const tooth = item.name === 'teeth'
      item.geometry.computeBoundingBox()
      const front = item.geometry.boundingBox!.max.z
      for (let i = 0; i < points.count; i++) {
        const depth = front - points.getZ(i)
        const falloff = Math.exp(-depth * 105)
        const shade = tooth ? 0.08 + 0.45 * falloff : 0.014 + 0.18 * falloff
        colors.fill(shade, 3 * i, 3 * i + 3)
      }
      item.geometry.setAttribute('color', new BufferAttribute(colors, 3))
      item.material.vertexColors = true
    }
    if (!['Cornea', 'Tearline'].includes(item.material.name) || !item.material.transmission)
      return
    // Model the tear film as a thin Fresnel reflection. Screen-space
    // transmission otherwise blurs the tiny iris behind it on mobile.
    const glass = item.material
    glass.transmission = 0
    glass.color.set(0)
    glass.transparent = true
    glass.depthWrite = false
    glass.blending = AdditiveBlending
    glass.roughness = glass.name === 'Cornea' ? 0.11 : 0.18
    glass.opacity = glass.name === 'Cornea' ? 0.75 : 0.16
  })
}
