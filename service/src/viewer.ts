import type { Object3D } from 'three'
import type { FacePhoto } from './face-fit'
import type { LoadLight, Outfit } from './model'
import type { Pose, Take } from './pose'
import {
  Box3,
  BufferAttribute,
  DoubleSide,
  LoadingManager,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshNormalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { expressionFile } from './expressions'
import { closestView, faceMarks } from './face-fit'
import { save } from './finishing'
import { icon } from './icons'
import { lights, prepareMaterials, sourceLight } from './lighting'
import trialLight from './media/juniper-light.hdr?url'
import trial from './media/trial-juniper.glb?url'
import { collar, inspectHead, WebGLUnavailable } from './model'
import { note } from './request'
import { canPose, faceRig } from './rig'
import { contactSheet } from './sheet'
import { splitter } from './split'
import { simplifyStrands, strandLight } from './strands'

export interface Viewer {
  capture: () => Promise<Blob>
  dress: (outfit: Outfit, reframe: boolean) => void
}

export type LoadFile = (file: string) => Promise<Blob>

async function readHead(load: LoadFile) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const manager = new LoadingManager()
  // A generated GLB is self-contained. Never resolve remote or relative URIs.
  manager.setURLModifier((url) => {
    if (url.startsWith('blob:') || url.startsWith('data:'))
      return url
    throw new Error('模型包含外部资源。')
  })
  const bytes = await (await load('head.glb')).arrayBuffer()
  return (await new GLTFLoader(manager).parseAsync(bytes, '')).scene
}

async function readFace(load: LoadFile) {
  const [{ OBJLoader }, { mergeVertices }, file, photo] = await Promise.all([
    import('three/addons/loaders/OBJLoader.js'),
    import('three/addons/utils/BufferGeometryUtils.js'),
    load('mesh.obj'),
    load('diffuse.png'),
  ])
  const model = new OBJLoader().parse(await file.text())
  const url = URL.createObjectURL(photo)
  try {
    const map = await new TextureLoader().loadAsync(url)
    map.colorSpace = SRGBColorSpace
    const material = new MeshStandardMaterial({ map, side: DoubleSide, roughness: 0.85 })
    model.traverse((mesh) => {
      if (mesh instanceof Mesh) {
        const buffer = mesh.geometry
        buffer.deleteAttribute('normal')
        mesh.geometry = mergeVertices(buffer, 1e-6)
        mesh.geometry.computeVertexNormals()
        buffer.dispose()
        mesh.material.dispose()
        mesh.material = material
      }
    })
  }
  finally {
    URL.revokeObjectURL(url)
  }
  return model
}

function surfacePoints(object: Object3D) {
  const mesh = object.getObjectByName('Face')
  if (!(mesh instanceof Mesh))
    return
  const uv = mesh.geometry.getAttribute('uv')
  const xyz = mesh.geometry.getAttribute('position')
  if (!uv)
    return
  const points = []
  for (const [, u, v] of faceMarks) {
    let best = -1
    let error = 0.01 ** 2
    for (let i = 0; i < uv.count; i++) {
      const d = (uv.getX(i) - u) ** 2 + (uv.getY(i) - v) ** 2
      if (d < error) {
        best = i
        error = d
      }
    }
    if (best < 0)
      return
    points.push(mesh.localToWorld(new Vector3().fromBufferAttribute(xyz, best)))
  }
  return points
}

function dispose(scene: Object3D) {
  const textures = new Set<Texture>()
  scene.traverse((child) => {
    if (!(child instanceof Mesh))
      return
    child.geometry.dispose()
    const materials = Array.isArray(child.material) ? child.material : [child.material]
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture)
          textures.add(value)
      }
      material.dispose()
    }
  })
  for (const texture of textures) {
    texture.dispose()
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap)
      texture.image.close()
  }
}

function prepareHair(hair: Mesh) {
  const geometry = hair.geometry
  const source = geometry.index?.array ?? new Uint32Array()
  const vertices = geometry.getAttribute('position').count
  const low = source.length >= 500000 ? simplifyStrands(source, vertices) : undefined
  if (low) {
    const indices = new Uint32Array(source.length + low.indices.length)
    indices.set(source)
    indices.set(low.indices, source.length)
    geometry.setIndex(new BufferAttribute(indices, 1))
    geometry.setDrawRange(0, source.length)
  }
  const material = hair.material as MeshStandardMaterial
  const original = material.color.clone()
  const colors = geometry.getAttribute('color')
  let shades: BufferAttribute | undefined
  let light = false
  return {
    style(outfit: Outfit) {
      light = !!outfit.lightHair && !!low
      if (outfit.hairColor) {
        material.color.set(outfit.hairColor)
        if (colors?.array instanceof Uint8Array && colors.itemSize === 4) {
          shades ??= new BufferAttribute(strandLight(colors.array), 4, true)
          geometry.setAttribute('color', shades)
        }
      }
      else {
        material.color.copy(original)
        if (colors)
          geometry.setAttribute('color', colors)
      }
    },
    detail(moving: boolean) {
      if (low) {
        const simple = light || moving
        geometry.setDrawRange(simple ? source.length : 0, simple ? low.indices.length : source.length)
      }
    },
    get vertices() { return light ? low!.vertices : vertices },
    get count() { return light ? low!.indices.length : source.length || undefined },
  }
}

export async function viewer(container: HTMLElement, head: boolean, load: LoadFile, signal: AbortSignal, light?: LoadLight) {
  const object = await (head ? readHead(load) : readFace(load))
  const source = await light?.(object.userData.environment)
  if (signal.aborted) {
    dispose(object)
    return
  }
  const hdr = source ? await sourceLight(source).catch(() => undefined) : undefined
  if (signal.aborted) {
    hdr?.dispose()
    dispose(object)
    return
  }
  const model = stage(container, object, signal, head ? () => load('head.glb') : undefined, undefined, { hdr, source: hdr && source }, head ? undefined : () => load('diffuse.png'))
  if (source && !hdr)
    note('view-hint', '环境光未能读取，当前使用柔光。')
  return model
}

export async function example(container: HTMLElement, signal: AbortSignal) {
  const response = await fetch(trial, { signal })
  if (!response.ok)
    throw new Error('没有找到全身示例。')
  const glb = await response.blob()
  const mesh = await inspectHead(glb)
  const [object, { body }, handColor, hdr] = await Promise.all([
    readHead(async () => glb),
    import('./body'),
    mesh.handColor().catch(() => undefined),
    fetch(trialLight, { signal }).then(res => res.blob()).then(sourceLight).catch(() => undefined),
  ])
  if (signal.aborted) {
    hdr?.dispose()
    dispose(object)
    return
  }
  const outfit = {
    ...collar(mesh.positions, 172),
    body: body({ height: 172, build: -0.45, color: '#426285', handColor }),
    hair: true,
  }
  stage(container, object, signal, undefined, outfit, { hdr })
}

function stage(container: HTMLElement, object: Object3D, signal: AbortSignal, head?: () => Promise<Blob>, example?: Outfit, environment?: { hdr?: Awaited<ReturnType<typeof sourceLight>>, source?: Blob }, diffuse?: () => Promise<Blob>) {
  // Do not hold a WebGL context idle while a large GLB is downloading.
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context) {
    dispose(object)
    environment?.hdr?.dispose()
    throw new WebGLUnavailable()
  }
  const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true })
  prepareMaterials(object, renderer)
  const scene = new Scene()
  scene.add(object)
  const hair = object.getObjectByName('Hair')
  const strands = hair instanceof Mesh ? prepareHair(hair) : undefined
  const detail = strands?.detail
  const lighting = lights(scene, renderer, environment?.hdr)
  const box = new Box3()
  const center = new Vector3()
  const size = new Vector3()
  const camera = new PerspectiveCamera(28, 1, 0.001, 90)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = true
  controls.screenSpacePanning = true
  controls.rotateSpeed = 0.72
  controls.zoomSpeed = 0.78
  controls.autoRotateSpeed = 1.65

  const face = object.getObjectByName('Skin')
  const positions = face instanceof Mesh ? face.geometry.getAttribute('position') : null
  const raw = positions?.array.slice()
  const clay = new MeshStandardMaterial({ color: 0xCFD6DE, side: DoubleSide, roughness: 0.87 })
  const wire = new MeshBasicMaterial({ color: 0x274563, wireframe: true })
  const normal = new MeshNormalMaterial({ side: DoubleSide })
  const size2D = new Vector2()
  let mode = 'material'
  let split = 0.5
  let outfit: Outfit = { body: null, offset: [0, 0, 0], scale: 1, hair: true }
  let portrait = false
  let lastW = 0
  let lastH = 0
  let frame = 0
  let lastTime = 0
  let moving = false
  let refine = 0
  let settle = 0
  let performing = false
  let film: CanvasRenderingContext2D | undefined

  // Use one camera for every pass, including a saved PNG. Scissor coordinates
  // are logical pixels; Three applies the current device pixel ratio.
  function draw() {
    scene.overrideMaterial = mode === 'normal' ? normal : mode === 'clay' || mode === 'wire' ? clay : null
    if (mode === 'wire') {
      clay.polygonOffset = true
      clay.polygonOffsetFactor = clay.polygonOffsetUnits = 1
      renderer.render(scene, camera)
      clay.polygonOffset = false
      scene.overrideMaterial = wire
      renderer.autoClear = false
      renderer.render(scene, camera)
      renderer.autoClear = true
      return
    }
    renderer.render(scene, camera)
    if (mode !== 'compare' || !split)
      return
    renderer.getSize(size2D)
    renderer.setScissor(0, 0, size2D.x * split, size2D.y)
    renderer.setScissorTest(true)
    if (hair)
      hair.visible = false
    scene.overrideMaterial = clay
    renderer.render(scene, camera)
    renderer.setScissorTest(false)
    if (hair)
      hair.visible = outfit.hair
    scene.overrideMaterial = null
  }
  function render() {
    if (frame || signal.aborted)
      return
    frame = requestAnimationFrame((now) => {
      if (controls.autoRotate)
        controls.update(Math.min((now - lastTime) / 1000, 0.08))
      lastTime = now
      draw()
      if (film) {
        const { width, height } = film.canvas
        film.fillStyle = container.dataset.backdrop === 'mist' ? '#f0f0ed' : container.dataset.backdrop === 'black' ? '#050607' : '#222a39'
        film.fillRect(0, 0, width, height)
        const fit = Math.min(width / canvas.width, height / canvas.height)
        const w = fit * canvas.width
        const h = fit * canvas.height
        film.drawImage(canvas, (width - w) / 2, (height - h) / 2, w, h)
      }
      frame = 0
      if (controls.autoRotate || film)
        render()
    })
  }

  function distance(height = lastH) {
    if (performing)
      return Math.max(0.36, 0.32 / camera.aspect) * 0.5 / Math.tan(MathUtils.degToRad(camera.fov / 2))
    if (portrait)
      return Math.max(0.61, 0.44 / camera.aspect) * 0.5 / Math.tan(MathUtils.degToRad(camera.fov / 2))
    // Leave the head and the shoes clear of the controls on short screens.
    const reserve = Math.min(0.42, 146 / Math.max(1, height))
    const dim = Math.max(size.y / (1 - reserve), size.x * 1.14 / camera.aspect)
    return dim * 0.5 / Math.tan(MathUtils.degToRad(camera.fov / 2)) + size.z * 0.2
  }
  function orbit(angle: number, pitch: number) {
    return new Vector3().setFromSphericalCoords(distance(), MathUtils.degToRad(90 - pitch), MathUtils.degToRad(angle))
  }
  function reset(angle = 0, pitch = 0) {
    controls.target.copy(center)
    if (portrait)
      controls.target.set(0, 1.53, 0)
    if (performing)
      controls.target.set(0, 0.287, 0.035).multiplyScalar(outfit.scale).add(new Vector3(...outfit.offset))
    camera.position.copy(controls.target).add(orbit(angle, pitch))
    controls.update()
    render()
  }
  function applyStyle() {
    if (hair)
      hair.visible = outfit.hair && mode !== 'wire'
    lighting.shadows()
    stats()
    render()
  }
  function dress(next: Outfit, reframe: boolean) {
    if (outfit.body)
      scene.remove(outfit.body)
    outfit = next
    if (next.body) {
      next.body.traverse((part) => {
        if (part instanceof Mesh)
          part.castShadow = part.receiveShadow = true
      })
      scene.add(next.body)
    }
    object.position.fromArray(next.offset)
    object.scale.setScalar(next.scale)
    if (raw && positions && face instanceof Mesh) {
      positions.array.set(next.skin ?? raw)
      positions.needsUpdate = true
      face.geometry.computeBoundingBox()
      face.geometry.computeBoundingSphere()
    }
    strands?.style(outfit)
    detail?.(moving || controls.autoRotate)
    if (reframe) {
      setLens(outfit.body ? 15 : 28)
    }
    applyStyle()
    if (detail && !reframe && outfit.body) {
      clearTimeout(settle)
      detail(true)
      settle = window.setTimeout(() => {
        detail(moving || controls.autoRotate)
        render()
      }, 150)
    }
    const old = size.y
    const previous = center.clone()
    box.makeEmpty()
    scene.updateMatrixWorld()
    for (const root of [object, next.body]) {
      root?.traverse((item) => {
        if (item instanceof Mesh)
          box.expandByObject(item)
      })
    }
    box.getCenter(center)
    box.getSize(size)
    lighting.shadows(center, size.length() * 0.53)
    controls.minDistance = size.y * 0.19
    controls.maxDistance = size.length() * 8
    if (reframe || !old) {
      reset()
    }
    else {
      controls.target.sub(previous).multiplyScalar(size.y / old).add(center)
      camera.position.sub(previous).multiplyScalar(size.y / old).add(center)
      controls.update()
    }
  }

  const template = document.querySelector<HTMLTemplateElement>('#model-toolkit')!
  const tools = template.content.cloneNode(true) as DocumentFragment
  const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) => tools.querySelector<T>(selector)!
  const settings = find<HTMLElement>('#view-settings')
  const trigger = find('.view-tools')
  const spin = find('.spin')
  const snapshot = find('.capture')
  const divider = find<HTMLElement>('.model-split')
  const modes = tools.querySelectorAll<HTMLButtonElement>('[data-mode]')
  const maps = find('.texture')
  const light = find<HTMLInputElement>('#view-settings input')
  const lens = find<HTMLInputElement>('[data-fov]')
  function setLens(fov: number) {
    camera.fov = fov
    lens.value = String(fov)
    lens.nextElementSibling!.textContent = `${fov}°`
    camera.updateProjectionMatrix()
  }
  lens.oninput = () => {
    const before = distance()
    setLens(lens.valueAsNumber)
    camera.position.sub(controls.target).multiplyScalar(distance() / before).add(controls.target)
    controls.update()
    render()
  }
  const heading = find<HTMLInputElement>('[data-light-direction]')
  const choices = settings.querySelectorAll<HTMLButtonElement>('[data-light]')
  const original = find('[data-light=original]')
  const environmentFile = find('[data-save-light]')
  original.hidden = !lighting.hasSource
  environmentFile.hidden = !environment?.source
  environmentFile.onclick = () => save(environment!.source!, 'head.hdr')
  let useSource = false
  function illuminate() {
    lighting.apply(heading.valueAsNumber, light.valueAsNumber / 100, useSource)
    light.nextElementSibling!.textContent = `${light.value}%`
    heading.nextElementSibling!.textContent = `${heading.value}°`
    for (const choice of choices) {
      const current = useSource ? choice === original : choice.dataset.light === heading.value
      choice.setAttribute('aria-pressed', String(current))
    }
    render()
  }
  for (const choice of choices) {
    choice.onclick = () => {
      useSource = choice === original
      heading.value = useSource ? '0' : choice.dataset.light!
      light.value = '100'
      illuminate()
    }
  }
  light.oninput = heading.oninput = illuminate
  illuminate()
  function stats() {
    if (settings.hidden)
      return
    let vertices = 0
    let triangles = 0
    scene.traverseVisible((mesh) => {
      if (!(mesh instanceof Mesh))
        return
      const points = mesh === hair && strands ? strands.vertices : mesh.geometry.getAttribute('position').count
      const count = mesh === hair ? strands?.count : mesh.geometry.index?.count
      vertices += points
      triangles += Math.floor((count ?? points) / 3)
    })
    settings.querySelector('.vertices')!.textContent = `${vertices.toLocaleString()} 顶点`
    settings.querySelector('.triangles')!.textContent = `${triangles.toLocaleString()} 三角面`
  }
  function showSettings(show: boolean) {
    settings.hidden = !show
    trigger.setAttribute('aria-expanded', String(show))
    if (show)
      stats()
  }
  trigger.onclick = () => showSettings(!!settings.hidden)
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !settings.hidden) {
      event.preventDefault()
      showSettings(false)
      trigger.focus()
    }
  }, { signal })
  document.addEventListener('pointerdown', (event) => {
    if (!settings.hidden && !settings.contains(event.target as Node) && !trigger.contains(event.target as Node))
      showSettings(false)
  }, { signal })
  function rotate(enabled: boolean) {
    controls.autoRotate = enabled
    spin.setAttribute('aria-pressed', String(enabled))
    detail?.(enabled || moving)
    render()
  }
  spin.onclick = () => rotate(!controls.autoRotate)
  function snap(angle = 0, pitch = 0) {
    rotate(false)
    reset(angle, pitch)
  }
  function projectedEyes() {
    resize()
    camera.updateMatrixWorld()
    const eyes = []
    for (const name of ['right_eye', 'left_eye']) {
      const node = object.getObjectByName(name)
      if (!(node instanceof Mesh))
        return
      node.geometry.computeBoundingBox()
      const box = node.geometry.boundingBox!
      const point = box.getCenter(new Vector3())
      point.z = box.max.z
      node.localToWorld(point).project(camera)
      eyes.push({ x: (1 + point.x) * lastW / 2, y: (1 - point.y) * lastH / 2 })
    }
    if (Math.abs(eyes[0].x - eyes[1].x) < 12)
      return
    rotate(false)
    return eyes.sort((a, b) => a.x - b.x)
  }
  const surface = diffuse ? surfacePoints(object) : undefined
  function matchView(photo: FacePhoto, orient: boolean) {
    if (!surface) {
      const target = projectedEyes()
      return target && { points: photo.eyes, target }
    }
    resize()
    rotate(false)
    function project(view: PerspectiveCamera) {
      view.updateMatrixWorld()
      return surface!.map((point) => {
        const { x, y } = point.clone().project(view)
        return { x: (1 + x) * lastW / 2, y: (1 - y) * lastH / 2 }
      })
    }
    if (orient) {
      const trial = camera.clone()
      const pose = closestView(photo, (angle, pitch) => {
        trial.position.copy(center).add(orbit(angle, pitch))
        trial.lookAt(center)
        return project(trial)
      })
      if (pose)
        snap(pose.yaw, pose.pitch)
    }
    return { points: photo.anchors, target: project(camera) }
  }
  for (const preset of settings.querySelectorAll<HTMLButtonElement>('[data-angle]')) {
    preset.onclick = () => {
      snap(Number(preset.dataset.angle))
      showSettings(false)
      trigger.focus({ preventScroll: true })
    }
  }
  const colors = settings.querySelectorAll<HTMLButtonElement>('[data-swatch]')
  for (const swatch of colors) {
    swatch.onclick = () => {
      container.dataset.backdrop = swatch.dataset.swatch
      for (const item of colors)
        item.setAttribute('aria-pressed', String(item === swatch))
    }
  }
  function zoom(factor: number) {
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
    controls.update()
  }
  find('[data-zoom=in]').onclick = () => zoom(0.8)
  find('[data-zoom=out]').onclick = () => zoom(1.25)
  find('[data-zoom=reset]').onclick = () => snap()
  const setSplit = splitter(divider, '拖动对比白模与材质', (value) => {
    split = value
    render()
  })
  for (const item of modes) {
    if (item.dataset.mode === 'wire')
      item.title = '查看网格拓扑，隐藏密集发丝'
    item.onclick = () => {
      mode = item.dataset.mode!
      for (const button of modes)
        button.setAttribute('aria-pressed', String(button === item))
      divider.hidden = mode !== 'compare'
      if (!divider.hidden)
        setSplit(50)
      heading.disabled = light.disabled = mode === 'normal'
      applyStyle()
    }
  }
  const textures = head ?? diffuse
  maps.hidden = !textures
  if (textures) {
    maps.onclick = async () => {
      rotate(false)
      showSettings(false)
      const { gallery } = await import('./gallery')
      if (!signal.aborted)
        await gallery(textures, signal, !!diffuse)
    }
  }
  function capture() {
    // Render full-resolution hair once, independent of the screen DPR.
    const ratio = renderer.getPixelRatio()
    try {
      detail?.(false)
      renderer.setPixelRatio(2560 / Math.max(container.clientWidth, container.clientHeight))
      draw()
      return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法保存预览图。')))
      })
    }
    finally {
      renderer.setPixelRatio(ratio)
      detail?.(controls.autoRotate || moving)
      render()
    }
  }
  find('.sheet').onclick = () => {
    rotate(false)
    showSettings(false)
    contactSheet((ctx, side) => {
      const ratio = renderer.getPixelRatio()
      const previous = camera.clone()
      const focus = performing ? new Vector3(0, 0.287, 0.035).multiplyScalar(outfit.scale).add(new Vector3(...outfit.offset)) : center
      const background = container.dataset.backdrop
      if (background !== 'grid') {
        ctx.fillStyle = background === 'mist' ? '#f0f0ed' : background === 'black' ? '#050607' : '#242b39'
        ctx.fillRect(0, 0, side * 2, side * 2)
      }
      try {
        detail?.(false)
        renderer.setPixelRatio(1)
        renderer.setSize(side, side, false)
        camera.aspect = 1
        camera.updateProjectionMatrix()
        const radius = performing ? distance() : Math.max(size.x, size.y, size.z) * 0.56 / Math.tan(MathUtils.degToRad(camera.fov / 2)) + 0.25 * size.z
        for (const [index, angle] of [0, 90, -90, 180].entries()) {
          camera.position.set(0, 0, radius).applyAxisAngle(camera.up, MathUtils.degToRad(angle)).add(focus)
          camera.lookAt(focus)
          draw()
          ctx.drawImage(canvas, index % 2 * side, Math.floor(index / 2) * side)
        }
      }
      finally {
        camera.copy(previous)
        renderer.setPixelRatio(ratio)
        renderer.setSize(lastW, lastH, false)
        detail?.(moving || controls.autoRotate)
        render()
      }
    }, snap, signal, head ? 'OneCap' : 'SwiftCap')
  }
  snapshot.onclick = async () => {
    try {
      const blob = await capture()
      if (!signal.aborted)
        save(blob, head ? 'OneCap.png' : 'SwiftCap.png')
    }
    catch {
      snapshot.textContent = '重试存图'
    }
  }
  canvas.title = '拖动旋转，滚轮缩放，双击复位'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '三维预览。方向键旋转，加减键缩放，回车复位。')
  canvas.ondblclick = () => snap()
  canvas.onkeydown = (e) => {
    if (e.key === 'Enter')
      return snap()
    const offset = camera.position.clone().sub(controls.target)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      offset.applyAxisAngle(camera.up, e.key === 'ArrowRight' ? 0.15 : -0.15)
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp')
      offset.applyAxisAngle(new Vector3(1, 0, 0).applyQuaternion(camera.quaternion), e.key === 'ArrowDown' ? 0.1 : -0.1)
    else if (['+', '=', '-'].includes(e.key))
      offset.multiplyScalar(e.key === '-' ? 1.12 : 0.89)
    else
      return
    e.preventDefault()
    camera.position.copy(controls.target).add(offset)
    controls.update()
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = container
    if (w && h && (w !== lastW || h !== lastH)) {
      const previous = distance()
      lastW = w
      lastH = h
      // Supersample fine hair on a 1x display. Cap the total framebuffer
      // size for HiDPI, full-screen and mobile views.
      renderer.setPixelRatio(Math.min(Math.max(1.7, window.devicePixelRatio), 2.5, Math.sqrt(2700000 / (w * h))))
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      camera.position.sub(controls.target).multiplyScalar(distance() / previous).add(controls.target)
      controls.update()
      render()
    }
  }
  const observer = new ResizeObserver(resize)
  controls.addEventListener('start', () => {
    clearTimeout(refine)
    moving = true
    detail?.(true)
  })
  controls.addEventListener('end', () => {
    moving = false
    refine = window.setTimeout(() => {
      detail?.(controls.autoRotate)
      render()
    }, 110)
  })
  controls.addEventListener('change', render)
  signal.addEventListener('abort', () => {
    clearTimeout(refine)
    clearTimeout(settle)
    cancelAnimationFrame(frame)
    observer.disconnect()
    controls.removeEventListener('change', render)
    controls.dispose()
    clay.dispose()
    wire.dispose()
    normal.dispose()
    delete container.dataset.backdrop
    settings.remove()
    lighting.dispose()
    dispose(scene)
    renderer.dispose()
    renderer.forceContextLoss()
  }, { once: true })
  if (example) {
    // The sample has no export. Show its real fabric choices in place of
    // the model inspector so a colour can be picked in a single tap.
    const toolbar = find<HTMLElement>('.model-actions')
    const fabric = document.createElement('div')
    fabric.className = 'fabric'
    fabric.setAttribute('role', 'group')
    fabric.setAttribute('aria-label', '外套颜色')
    const swatches = document.querySelectorAll<HTMLButtonElement>('#tailor [data-color]')
    swatches.forEach((swatch, i) => {
      const tint = swatch.cloneNode(false) as HTMLButtonElement
      delete tint.dataset.color
      tint.setAttribute('aria-pressed', String(i === 0))
      tint.onclick = () => {
        for (const item of fabric.querySelectorAll('button'))
          item.setAttribute('aria-pressed', String(item === tint))
        for (const part of example.body!.children) {
          if (part instanceof Mesh && ['Jacket', 'Rib'].includes(part.name)) {
            part.material.color.set(swatch.dataset.color)
            if (part.name === 'Rib')
              part.material.color.multiplyScalar(0.62)
          }
        }
        render()
      }
      fabric.append(tint)
    })
    spin.setAttribute('aria-label', '旋转全身模板')
    spin.replaceChildren(icon('spin'))
    const framing = document.createElement('button')
    framing.type = 'button'
    framing.textContent = '半身'
    framing.title = '切换半身和全身'
    framing.onclick = () => {
      portrait = !portrait
      framing.textContent = portrait ? '全身' : '半身'
      const offset = camera.position.clone().sub(controls.target).setLength(distance())
      controls.target.set(0, portrait ? 1.53 : center.y, 0)
      camera.position.copy(controls.target).add(offset)
      controls.update()
      render()
    }
    toolbar.replaceChildren(spin, framing, fabric)
    container.replaceChildren(canvas, toolbar, find('.zoom-tools'))
  }
  else {
    container.replaceChildren(canvas, tools)
    container.after(settings)
  }
  dress(example ?? outfit, true)
  resize()
  observer.observe(container)
  function perform() {
    const rig = faceRig(object)
    const look = camera.position.clone().sub(controls.target).divideScalar(distance())
    const target = controls.target.clone()
    const fov = camera.fov
    const spinning = controls.autoRotate
    const near = controls.minDistance
    showSettings(false)
    performing = true
    setLens(26)
    controls.minDistance = 0.16
    snap()
    return {
      canvas,
      portrait(target: HTMLCanvasElement, value: Pose, restore: Pose) {
        const ratio = renderer.getPixelRatio()
        const previous = camera.clone()
        const material = scene.overrideMaterial
        const show = hair?.visible
        try {
          rig.apply(value)
          detail?.(false)
          if (hair)
            hair.visible = outfit.hair
          scene.overrideMaterial = null
          renderer.setPixelRatio(1)
          renderer.setSize(target.width, target.height, false)
          const focus = new Vector3(0, 0.286, 0.035).multiplyScalar(outfit.scale).add(new Vector3(...outfit.offset))
          camera.aspect = 1
          camera.fov = 24
          camera.updateProjectionMatrix()
          camera.position.copy(focus)
          camera.position.z += 0.18 * outfit.scale / Math.tan(MathUtils.degToRad(camera.fov / 2))
          camera.lookAt(focus)
          renderer.render(scene, camera)
          const ctx = target.getContext('2d')!
          ctx.beginPath()
          ctx.arc(target.width / 2, target.height / 2, target.width / 2, 0, 2 * Math.PI)
          ctx.clip()
          ctx.drawImage(canvas, 0, 0)
        }
        finally {
          rig.apply(restore)
          if (hair)
            hair.visible = !!show
          scene.overrideMaterial = material
          camera.copy(previous)
          renderer.setPixelRatio(ratio)
          renderer.setSize(lastW, lastH, false)
          detail?.(moving || controls.autoRotate)
          render()
        }
      },
      pose: (value: Parameters<typeof rig.apply>[0], live: boolean) => {
        rig.apply(value)
        detail?.(live || moving || controls.autoRotate)
        lighting.shadows()
        render()
      },
      film: (ctx?: CanvasRenderingContext2D) => {
        film = ctx
        render()
      },
      capture,
      expression: (pose: Parameters<typeof rig.apply>[0], take?: Take) => expressionFile(head!, outfit, object, rig, pose, take),
      end() {
        performing = false
        film = undefined
        rig.reset()
        lighting.shadows()
        controls.minDistance = near
        setLens(fov)
        camera.position.copy(look).multiplyScalar(distance()).add(target)
        controls.target.copy(target)
        rotate(spinning)
        controls.update()
        render()
      },
    }
  }
  return { dress, capture, snap, matchView, perform: head && canPose(object) ? perform : null }
}
