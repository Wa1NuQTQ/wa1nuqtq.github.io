import type { Point } from './alignment'
import type { FacePhoto } from './face-fit'
import type { ReferencePhoto } from './upload'
import { matchPhoto, photoReader } from './alignment'
import { button, element, input, note } from './request'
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
  },
  signal: AbortSignal,
) {
  const panel = element('reference-panel')
  const toggle = button('toggle-reference')
  const file = input('pick-reference')
  const image = element<HTMLImageElement>('reference-image')
  const choices = element('reference-angles')
  const overlap = button('overlay-reference')
  const mix = element('mix-reference')
  const opacity = input('reference-opacity')
  const align = button('align-reference')
  const swift = document.documentElement.dataset.project === 'swiftcap'
  const faces = new WeakMap<ReferencePhoto, FacePhoto>()
  const reader = photoReader()
  let alignment: AbortController | undefined
  let photos = originals
  let current = 0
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
    let face = faces.get(photo)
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
    const match = face && view.matchView(face, orient)
    if (mix.hidden)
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
  align.onclick = () => void position(swift)
  element('display').addEventListener('pointerdown', () => {
    // Don't override a manual turn while local landmark detection is in flight.
    if (align.disabled)
      resetAlignment()
  }, { signal })
  const observer = new ResizeObserver(() => {
    if (!mix.hidden && image.style.transform)
      void position()
  })
  observer.observe(image)
  function blend() {
    image.style.opacity = String(opacity.valueAsNumber / 100)
    mix.querySelector('output')!.textContent = `${opacity.value}%`
  }
  function overlay(on: boolean) {
    overlap.textContent = on ? '并排' : '叠图'
    overlap.setAttribute('aria-pressed', String(on))
    mix.hidden = !on
    align.hidden = !on
    if (on) {
      element('display').append(image)
      opacity.value = '50'
      blend()
      if (swift || !photos[current].angle)
        void position(swift && photos[current].angle === undefined)
    }
    else {
      resetAlignment()
      mix.before(image)
      image.style.removeProperty('opacity')
    }
  }
  opacity.oninput = blend
  overlap.onclick = () => overlay(!!mix.hidden)

  function release() {
    image.removeAttribute('src')
    if (url)
      URL.revokeObjectURL(url)
    url = ''
  }

  function hide() {
    revision++
    overlay(false)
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
    if (photo.angle === undefined || (!mix.hidden && (swift || !photo.angle)))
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
    align.onclick = null
    opacity.oninput = overlap.onclick = file.onchange = toggle.onclick = button('hide-reference').onclick = button('change-reference').onclick = null
  }, { once: true })
  return hide
}
