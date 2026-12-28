import type { Object3D } from 'three'
import {
  Box3,
  BufferAttribute,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  LoadingManager,
  MathUtils,
  Mesh,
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
  const vertices = geometry.getAttribute('position').count
  const strands = vertices / 2 - source.length / 6
  const width = vertices / strands
  if (!(strands > 0) || width < 10 || width % 2 !== 0 || source[0] !== 0 || source[3 * width - 6] !== width)
    return
  const count = strands * Math.ceil((width - 2) / 8) * 6
  const indices = new Uint32Array(source.length + count)
  indices.set(source)
  let i = source.length
  for (let root = 0; root < vertices; root += width) {
    const tip = root + width - 2
    for (let j = root; j < tip; j += 8) {
      const end = Math.min(j + 8, tip)
      indices.set([j, j + 1, end, j + 1, end + 1, end], i)
      i += 6
    }
  }
  geometry.setIndex(new BufferAttribute(indices, 1))
  geometry.setDrawRange(0, source.length)
  return (moving: boolean) => geometry.setDrawRange(moving ? source.length : 0, moving ? count : source.length)
}

export async function viewer(container: HTMLElement, head: boolean, load: LoadFile, signal: AbortSignal) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context)
    throw new Error('WebGL 2')
  const object = await (head ? readHead(load) : readFace(load))
  if (signal.aborted) {
    dispose(object)
    return
  }
  const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, head ? 1.5 : 2))
  const scene = new Scene()
  scene.add(object)
  const detail = head && movingHair(object)
  if (!scene.getObjectByProperty('isLight', true)) {
    const key = new DirectionalLight(0xFFFAF4, 1.8)
    key.position.set(-3, 4, 5)
    scene.add(key, new HemisphereLight(0xFFFDF9, 0xC3CFDD, 1.95))
  }
  const box = new Box3()
  object.traverse((item) => {
    if (item instanceof Mesh)
      box.expandByObject(item)
  })
  const center = box.getCenter(new Vector3())
  const size = box.getSize(new Vector3())
  const length = size.length()
  const camera = new PerspectiveCamera(28, 1, length / 1000, length * 30)
  const controls = new OrbitControls(camera, canvas)
  controls.target.copy(center)
  controls.minDistance = length * 0.28
  controls.maxDistance = length * 5
  controls.enablePan = false
  controls.rotateSpeed = 0.72
  controls.zoomSpeed = 0.78
  // Controls can emit several changes per display frame. A dense head model
  // needs only the latest pose, and no drawing at all while the view is still.
  let frame = 0
  function render() {
    if (frame || signal.aborted)
      return
    frame = requestAnimationFrame(() => {
      frame = 0
      renderer.render(scene, camera)
    })
  }

  function distance() {
    const dim = Math.max(size.y, size.x / camera.aspect)
    return dim * 0.56 / Math.tan(MathUtils.degToRad(camera.fov / 2)) + size.z * 0.33
  }
  function reset() {
    camera.position.copy(center).add(new Vector3(0.14, 0.015, 1).normalize().multiplyScalar(distance()))
    controls.update()
    render()
  }
  const resetButton = document.createElement('button')
  resetButton.type = 'button'
  resetButton.className = 'reset-model'
  resetButton.textContent = '复位'
  resetButton.onclick = reset
  // Compare shape and texture at the same angle without a second model download.
  const clay = head ? null : new MeshStandardMaterial({ color: 0xD6D4CF, side: DoubleSide, roughness: 0.92 })
  const shape = document.createElement('button')
  shape.type = 'button'
  shape.className = 'show-geometry'
  shape.textContent = '白模'
  shape.setAttribute('aria-pressed', 'false')
  shape.onclick = () => {
    scene.overrideMaterial = scene.overrideMaterial ? null : clay
    shape.setAttribute('aria-pressed', String(!!scene.overrideMaterial))
    render()
  }
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '三维预览。方向键旋转，加减键缩放，回车复位。')
  canvas.ondblclick = reset
  canvas.onkeydown = (e) => {
    if (e.key === 'Enter')
      return reset()
    const offset = camera.position.clone().sub(center)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      offset.applyAxisAngle(camera.up, e.key === 'ArrowRight' ? 0.15 : -0.15)
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp')
      offset.applyAxisAngle(new Vector3(1, 0, 0).applyQuaternion(camera.quaternion), e.key === 'ArrowDown' ? 0.1 : -0.1)
    else if (['+', '=', '-'].includes(e.key))
      offset.multiplyScalar(e.key === '-' ? 1.12 : 0.89)
    else
      return
    e.preventDefault()
    camera.position.copy(center).add(offset)
    controls.update()
  }
  let lastW = 0
  let lastH = 0
  function resize() {
    const { clientWidth: w, clientHeight: h } = container
    if (w && h && (w !== lastW || h !== lastH)) {
      lastW = w
      lastH = h
      renderer.setSize(w, h, false)
      const previous = distance()
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      camera.position.sub(center).multiplyScalar(distance() / previous).add(center)
      controls.update()
      render()
    }
  }
  const observer = new ResizeObserver(resize)
  let refine: number
  if (detail) {
    controls.addEventListener('start', () => {
      clearTimeout(refine)
      detail(true)
    })
    controls.addEventListener('end', () => {
      refine = window.setTimeout(() => {
        detail(false)
        render()
      }, 120)
    })
  }
  controls.addEventListener('change', render)
  signal.addEventListener('abort', () => {
    clearTimeout(refine)
    cancelAnimationFrame(frame)
    observer.disconnect()
    controls.removeEventListener('change', render)
    controls.dispose()
    clay?.dispose()
    dispose(scene)
    renderer.dispose()
    renderer.forceContextLoss()
  }, { once: true })
  container.replaceChildren(canvas, resetButton)
  if (clay)
    container.append(shape)
  resize()
  reset()
  observer.observe(container)
}
