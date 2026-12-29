import type { Point } from './alignment'
import type { ReferencePhoto } from './upload'
import { locateEyes, matchEyes } from './alignment'
import { button, element, input, note } from './request'
import { checkPhoto } from './upload'

// Only the active visit owns the File objects. Nothing is saved with the
// usage code and no reference picker has a network path.
export function comparePhotos(
  originals: ReferencePhoto[],
  expand: () => void,
  snap: (angle: number) => void,
  projectedEyes: () => Point[] | undefined,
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
  const eyes = new WeakMap<File, Point[]>()
  let alignment: AbortController | undefined
  let photos = originals
  let current = 0
  let revision = 0
  let url = ''
  function resetAlignment() {
    alignment?.abort()
    alignment = undefined
    image.style.removeProperty('transform')
    align.textContent = '对齐双眼'
    align.disabled = false
  }
  async function position() {
    if (mix.hidden)
      return
    const photo = photos[current].file
    alignment?.abort()
    const job = alignment = new AbortController()
    align.disabled = true
    align.textContent = '对齐中…'
    const points = eyes.get(photo) ?? await locateEyes(image, job.signal).catch(() => undefined)
    if (job.signal.aborted)
      return
    align.disabled = false
    const target = projectedEyes()
    if (points)
      eyes.set(photo, points)
    const matrix = points && target && matchEyes(points, target, image.clientWidth, image.clientHeight, image.naturalWidth, image.naturalHeight)
    if (matrix) {
      image.style.transform = `matrix(${matrix.join(',')})`
      align.textContent = '重新对齐'
    }
    else {
      align.textContent = '重试对齐'
    }
  }
  align.onclick = position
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
      if (!photos[current].angle)
        void position()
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
    URL.revokeObjectURL(url)
    url = ''
  }

  function hide() {
    revision++
    overlay(false)
    release()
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
    url = URL.createObjectURL(photo.file)
    image.src = url
    image.alt = photo.label
    choices.hidden = photos.length < 2
    choices.replaceChildren()
    if (photos.length > 1) {
      photos.forEach(({ label }, i) => {
        const option = document.createElement('button')
        option.type = 'button'
        option.textContent = label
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
    if (photos === originals)
      snap(photo.angle)
    if (!mix.hidden && !photo.angle)
      void position()
  }

  toggle.title = photos.length ? '对照本次提交的照片' : '从本机选择对照图，仅供预览'
  toggle.hidden = false
  toggle.onclick = () => photos.length ? show(current) : file.click()
  const replace = button('change-reference')
  replace.textContent = '更换'
  replace.onclick = () => {
    if (!originals.length || photos === originals)
      return file.click()
    photos = originals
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
      photos = [{ file: photo, label: '本地对照图', angle: 0 }]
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
