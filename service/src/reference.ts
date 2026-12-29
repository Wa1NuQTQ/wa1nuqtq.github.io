import type { ReferencePhoto } from './upload'
import { button, element, input, note } from './request'
import { checkPhoto } from './upload'

// Only the active visit owns the File objects. Nothing is saved with the
// usage code and no reference picker has a network path.
export function comparePhotos(
  originals: ReferencePhoto[],
  expand: () => void,
  snap: (angle: number) => void,
  signal: AbortSignal,
) {
  const panel = element('reference-panel')
  const toggle = button('toggle-reference')
  const file = input('pick-reference')
  const image = element<HTMLImageElement>('reference-image')
  const choices = element('reference-angles')
  let photos = originals
  let current = 0
  let revision = 0
  let url = ''

  function release() {
    image.removeAttribute('src')
    URL.revokeObjectURL(url)
    url = ''
  }

  function hide() {
    revision++
    release()
    choices.replaceChildren()
    panel.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
    toggle.hidden = signal.aborted
  }

  function show(index: number) {
    current = index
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
    file.onchange = toggle.onclick = button('hide-reference').onclick = button('change-reference').onclick = null
  }, { once: true })
  return hide
}
