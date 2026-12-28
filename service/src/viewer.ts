import type { Object3D } from 'three'
import type { Outfit } from './model'
import {
  Box3,
  BufferAttribute,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  LoadingManager,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { save } from './finishing'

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

// The GLB stores a hair as a ribbon with two vertices per sample. During a
// drag, connect every fourth pair, keeping all roots and tips. Both draw
// ranges share positions, normals and colours. The downloaded GLB is intact.
function movingHair(model: Object3D) {
  const hair = model.getObjectByName('Hair')
  if (!(hair instanceof Mesh))
    return
  const geometry = hair.geometry
  const source = geometry.index?.array
  if (!source || source.length < 500000)
    return
  // Strands can have different sample counts. Detect breaks in the ribbon
  // indices instead of treating the whole haircut as equal-length strands.
  const strands = geometry.getAttribute('position').count / 2 - source.length / 6
  if (strands < 1 || !Number.isInteger(strands))
    return
  const low = new Uint32Array(Math.ceil(source.length / 4) + strands * 6)
  let count = 0
  for (let i = 0; i < source.length;) {
    const root = source[i]
    if (source[i + 2] !== root + 2)
      return
    i += 6
    while (i < source.length && source[i] === source[i - 6] + 2)
      i += 6
    const tip = source[i - 6] + 2
    for (let j = root; j < tip; j += 8) {
      const end = Math.min(j + 8, tip)
      if (count + 6 > low.length)
        return
      low.set([j, j + 1, end, j + 1, end + 1, end], count)
      count += 6
    }
  }
  const indices = new Uint32Array(source.length + count)
  indices.set(source)
  indices.set(low.subarray(0, count), source.length)
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.setDrawRange(0, source.length)
  return (moving: boolean) => geometry.setDrawRange(moving ? source.length : 0, moving ? count : source.length)
}

export async function viewer(container: HTMLElement, head: boolean, load: LoadFile, signal: AbortSignal) {
  const object = await (head ? readHead(load) : readFace(load))
  if (signal.aborted) {
    dispose(object)
    return
  }
  return stage(container, object, head, signal)
}

export async function example(container: HTMLElement, signal: AbortSignal) {
  const { mannequin } = await import('./body')
  if (!signal.aborted)
    stage(container, mannequin(), false, signal, true)
}

function stage(container: HTMLElement, object: Object3D, head: boolean, signal: AbortSignal, example = false) {
  // Do not hold a WebGL context idle while a large GLB is downloading.
  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, head ? 1.5 : 2))
  // Only the thin tearline and cornea sample this second pass.
  renderer.transmissionResolutionScale = 0.5
  const scene = new Scene()
  scene.add(object)
  const detail = head ? movingHair(object) : undefined
  if (!scene.getObjectByProperty('isLight', true)) {
    const key = new DirectionalLight(0xFFFAF4, 1.8)
    key.position.set(-3, 4, 5)
    scene.add(key, new HemisphereLight(0xFFFDF9, 0xC3CFDD, 1.95))
  }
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

  const hair = object.getObjectByName('Hair')
  const face = object.getObjectByName('Skin')
  const positions = face instanceof Mesh ? face.geometry.getAttribute('position') : null
  const raw = positions?.array.slice()
  const clay = new MeshStandardMaterial({ color: 0xCFD6DE, side: DoubleSide, roughness: 0.87 })
  const wire = new MeshBasicMaterial({ color: 0xB6D5EB, wireframe: true })
  let outfit: Outfit = { body: null, offset: [0, 0, 0], scale: 1, hair: true }
  let lastW = 0
  let lastH = 0
  let frame = 0
  let lastTime = 0
  let moving = false
  let refine = 0
  let settle = 0
  function render() {
    if (frame || signal.aborted)
      return
    frame = requestAnimationFrame((now) => {
      if (controls.autoRotate)
        controls.update(Math.min((now - lastTime) / 1000, 0.08))
      lastTime = now
      renderer.render(scene, camera)
      frame = 0
      if (controls.autoRotate)
        render()
    })
  }

  function distance(height = lastH) {
    // Leave the head and the shoes clear of the controls on short screens.
    const reserve = Math.min(0.42, 146 / Math.max(1, height))
    const dim = Math.max(size.y / (1 - reserve), size.x * 1.14 / camera.aspect)
    return dim * 0.5 / Math.tan(MathUtils.degToRad(camera.fov / 2)) + size.z * 0.2
  }
  function reset() {
    controls.target.copy(center)
    camera.position.copy(center).add(new Vector3(0.14, 0.015, 1).normalize().multiplyScalar(distance()))
    controls.update()
    render()
  }
  function applyStyle() {
    if (hair)
      hair.visible = outfit.hair && scene.overrideMaterial !== wire
    render()
  }
  function dress(next: Outfit, reframe: boolean) {
    if (outfit.body)
      scene.remove(outfit.body)
    outfit = next
    if (next.body)
      scene.add(next.body)
    object.position.fromArray(next.offset)
    object.scale.setScalar(next.scale)
    if (raw && positions && face instanceof Mesh) {
      positions.array.set(next.skin ?? raw)
      positions.needsUpdate = true
      face.geometry.computeBoundingBox()
      face.geometry.computeBoundingSphere()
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

  const modes = document.createElement('div')
  modes.className = 'model-tools segments'
  function action(parent: HTMLElement, title: string, onClick: () => void) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = title
    button.onclick = onClick
    parent.append(button)
    return button
  }
  for (const [title, material] of [['材质', null], ['白模', clay], ['线框', wire]] as const) {
    const mode = action(modes, title, () => {
      scene.overrideMaterial = material
      for (const b of modes.querySelectorAll('button'))
        b.setAttribute('aria-pressed', String(b === mode))
      applyStyle()
    })
    mode.setAttribute('aria-pressed', String(material === null))
    if (material === wire)
      mode.title = '查看网格拓扑，隐藏密集发丝'
  }
  const toolbar = document.createElement('div')
  toolbar.className = 'model-actions'
  const spin = action(toolbar, '旋转', () => {
    controls.autoRotate = !controls.autoRotate
    spin.setAttribute('aria-pressed', String(controls.autoRotate))
    detail?.(controls.autoRotate || moving)
    render()
  })
  spin.setAttribute('aria-pressed', 'false')
  action(toolbar, '复位', () => {
    if (controls.autoRotate)
      spin.click()
    reset()
  })
  function capture() {
    // Render full-resolution hair once, independent of the screen DPR.
    const ratio = renderer.getPixelRatio()
    try {
      detail?.(false)
      renderer.setPixelRatio(1800 / Math.max(container.clientWidth, container.clientHeight))
      renderer.render(scene, camera)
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
  const snapshot = action(toolbar, '存图', async () => {
    try {
      const blob = await capture()
      if (!signal.aborted)
        save(blob, 'OneCap.png')
    }
    catch {
      snapshot.textContent = '重试存图'
    }
  })
  snapshot.title = '当前角度另存为透明 PNG'
  canvas.title = '拖动旋转，滚轮缩放，双击复位'
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '三维预览。方向键旋转，加减键缩放，回车复位。')
  canvas.ondblclick = reset
  canvas.onkeydown = (e) => {
    if (e.key === 'Enter')
      return reset()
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
    dispose(scene)
    renderer.dispose()
    renderer.forceContextLoss()
  }, { once: true })
  if (example) {
    const tint = action(toolbar, '换色', () => {
      const swatches = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-color]'))
      const index = (Number(tint.dataset.current ?? 0) + 1) % swatches.length
      tint.dataset.current = String(index)
      for (const part of object.children) {
        if (part instanceof Mesh && ['Jacket', 'Rib'].includes(part.name)) {
          part.material.color.set(swatches[index].dataset.color)
          if (part.name === 'Rib')
            part.material.color.multiplyScalar(0.62)
        }
      }
      render()
    })
    snapshot.remove()
    container.replaceChildren(canvas, toolbar)
  }
  else {
    container.replaceChildren(canvas, modes, toolbar)
  }
  dress(outfit, true)
  resize()
  observer.observe(container)
  return { dress, capture }
}
