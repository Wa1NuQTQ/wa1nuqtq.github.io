import type { Point } from './alignment'
import type { FacePhoto } from './face-fit'
import type { ReferencePhoto } from './upload'
import { matchPhoto, photoReader } from './alignment'
import { button, element, input, note } from './request'
import { splitter } from './split'
import { checkPhoto } from './upload'

// Only the active visit owns the File objects. Nothing is saved with the
// usage code and no reference picker has a network path.
export function comparePhotos(
  originals: ReferencePhoto[],
  expand: () => void,
  view: {
    snap: (angle?: number, pitch?: number) => void
    activePhoto?: () => number
    matchView: (photo: FacePhoto, orient: boolean) => { points: Point[], target: Point[] } | undefined
    watchZoom: (update: () => void) => void
  },
  signal: AbortSignal,
) {
  const panel = element('reference-panel')
  const toggle = button('toggle-reference')
  const file = input('pick-reference')
  const image = element<HTMLImageElement>('reference-image')
  const choices = element('reference-angles')
  const display = element('display')
  const paired = button('paired-reference')
  const overlap = button('overlay-reference')
  const slide = button('slide-reference')
  const layer = document.createElement('div')
  layer.className = 'reference-layer'
  const divider = document.createElement('div')
  divider.className = 'split reference-split'
  const setDivider = splitter(divider, '左侧原图，右侧模型。拖动分界线对照', (ratio) => {
    layer.style.clipPath = `inset(0 ${100 - ratio * 100}% 0 0)`
  })
  const mix = element('mix-reference')
  const opacity = input('reference-opacity')
  const align = button('align-reference')
  const swift = document.documentElement.dataset.project === 'swiftcap'
  const faces = new WeakMap<ReferencePhoto, FacePhoto>()
  const reader = photoReader()
  let alignment: AbortController | undefined
  let photos = originals
  let current = 0
  let restoreCompare = false
  let revision = 0
  let url = ''
  function resetAlignment() {
    alignment?.abort()
    alignment = undefined
    image.style.removeProperty('transform')
    choices.removeAttribute('aria-busy')
    align.textContent = swift ? '对齐照片' : '对齐双眼'
    align.disabled = false
  }
  async function position(orient = false) {
    const photo = photos[current]
    alignment?.abort()
    const job = alignment = new AbortController()
    align.disabled = true
    align.textContent = '对齐中…'
    choices.setAttribute('aria-busy', 'true')
    let face = photo.marks ?? faces.get(photo)
    if (face)
      await image.decode().catch(() => undefined)
    else
      face = await reader.locate(image, job.signal).catch(() => undefined)
    if (job.signal.aborted)
      return
    choices.removeAttribute('aria-busy')
    align.disabled = false
    if (face)
      faces.set(photo, face)
    fit(face, orient)
  }
  function fit(face: FacePhoto | undefined, orient = false) {
    const match = face && view.matchView(face, orient)
    if (align.hidden)
      return
    const matrix = match && matchPhoto(match.points, match.target, image.clientWidth, image.clientHeight, image.naturalWidth, image.naturalHeight)
    if (matrix) {
      image.style.transform = `matrix(${matrix.join(',')})`
      align.textContent = '重新对齐'
    }
    else {
      align.textContent = '重试对齐'
    }
  }
  align.onclick = () => {
    const photo = photos[current]
    if (photo.marks)
      view.snap(photo.angle!, photo.pitch)
    void position(swift && !photo.marks)
  }
  display.addEventListener('pointerdown', (event) => {
    // Don't override a manual turn while local landmark detection is in flight.
    if (align.disabled && event.target instanceof HTMLCanvasElement)
      resetAlignment()
  }, { signal })
  // Keep the photo in register on a pinch, wheel zoom or resize. The
  // original landmarks stay local and don't require a second detection.
  function refit() {
    if (!align.hidden && !align.disabled && image.style.transform)
      fit(faces.get(photos[current]))
  }
  view.watchZoom(refit)
  const observer = new ResizeObserver(refit)
  observer.observe(image)
  function blend() {
    image.style.opacity = String(opacity.valueAsNumber / 100)
    mix.querySelector('output')!.textContent = `${opacity.value}%`
  }
  function mode(selected: HTMLButtonElement) {
    const wasPaired = align.hidden
    for (const option of [paired, slide, overlap])
      option.setAttribute('aria-pressed', String(selected === option))
    mix.hidden = selected !== overlap
    align.hidden = selected === paired
    image.style.removeProperty('opacity')
    divider.remove()
    layer.style.removeProperty('clip-path')
    if (selected !== slide && restoreCompare) {
      if (!signal.aborted && display.querySelector('[data-mode="material"][aria-pressed="true"]'))
        display.querySelector<HTMLButtonElement>('[data-mode="compare"]')!.click()
      restoreCompare = false
    }
    if (selected !== paired) {
      if (wasPaired) {
        display.append(layer)
        layer.append(image)
      }
      if (selected === slide) {
        // Only one divider should be active on the face at a time.
        if (display.querySelector('[data-mode="compare"][aria-pressed="true"]')) {
          restoreCompare = true
          display.querySelector<HTMLButtonElement>('[data-mode="material"]')!.click()
        }
        display.append(divider)
        setDivider(50)
      }
      else {
        blend()
      }
      if (wasPaired && (swift || !photos[current].angle))
        void position(swift && photos[current].angle === undefined)
    }
    else {
      resetAlignment()
      mix.before(image)
      layer.remove()
      opacity.value = '50'
    }
  }
  opacity.oninput = blend
  paired.onclick = () => mode(paired)
  overlap.onclick = () => mode(overlap)
  slide.onclick = () => mode(slide)

  function release() {
    image.removeAttribute('src')
    if (url)
      URL.revokeObjectURL(url)
    url = ''
  }

  function hide() {
    revision++
    mode(paired)
    release()
    reader.close()
    choices.replaceChildren()
    panel.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
    toggle.hidden = signal.aborted
  }

  function show(index: number) {
    current = index
    resetAlignment()
    release()
    const photo = photos[index]
    if (typeof photo.file === 'string') {
      image.src = photo.file
    }
    else {
      url = URL.createObjectURL(photo.file)
      image.src = url
    }
    image.alt = photo.label
    choices.hidden = photos.length < 2
    choices.replaceChildren()
    if (photos.length > 1) {
      photos.forEach(({ label }, i) => {
        const option = document.createElement('button')
        option.type = 'button'
        option.textContent = photos.length > 3 ? String(i + 1) : label
        option.setAttribute('aria-label', label)
        option.setAttribute('aria-pressed', String(i === index))
        option.onclick = () => {
          show(i)
          choices.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!.focus({ preventScroll: true })
        }
        choices.append(option)
      })
    }
    toggle.hidden = true
    toggle.setAttribute('aria-expanded', 'true')
    panel.hidden = false
    expand()
    if (photos === originals && photo.angle !== undefined)
      view.snap(photo.angle, photo.pitch)
    if (photo.angle === undefined || (!align.hidden && (swift || !photo.angle)))
      void position(photo.angle === undefined)
  }

  const initialTitle = typeof originals[0]?.file === 'string' ? '对照示例照片' : photos.length ? '对照本次提交的照片' : '从本机选择对照图，仅供预览'
  toggle.title = initialTitle
  toggle.hidden = false
  toggle.onclick = () => {
    if (!photos.length)
      return file.click()
    const active = photos === originals && view.activePhoto ? view.activePhoto() : -1
    show(active < 0 ? current : active)
  }
  const replace = button('change-reference')
  replace.textContent = '更换'
  replace.onclick = () => {
    if (!originals.length || photos === originals)
      return file.click()
    photos = originals
    toggle.title = initialTitle
    replace.textContent = '更换'
    show(0)
  }
  button('hide-reference').onclick = () => {
    hide()
    toggle.focus({ preventScroll: true })
  }
  file.onchange = async () => {
    const photo = file.files?.[0]
    file.value = ''
    if (!photo)
      return
    const version = ++revision
    try {
      await checkPhoto(photo, false)
      if (version !== revision || signal.aborted)
        return
      note('view-hint')
      photos = [{ file: photo, label: '本地对照图', angle: swift ? undefined : 0 }]
      if (originals.length)
        replace.textContent = '还原'
      toggle.title = '对照本地照片'
      show(0)
    }
    catch (error) {
      if (version === revision && !signal.aborted && error instanceof Error)
        note('view-hint', error.message)
    }
  }
  signal.addEventListener('abort', () => {
    hide()
    observer.disconnect()
    paired.onclick = slide.onclick = null
    align.onclick = null
    opacity.oninput = overlap.onclick = file.onchange = toggle.onclick = button('hide-reference').onclick = button('change-reference').onclick = null
  }, { once: true })
  return hide
}
