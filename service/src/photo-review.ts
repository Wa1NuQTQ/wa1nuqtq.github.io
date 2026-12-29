import { mediaZoom } from './media-zoom'
import { button, element, note } from './request'

export interface Shot { file: File, url: string, label?: string, sheet?: boolean }

// The large photograph and the tray share one local URL per input. The
// active photo follows the file, even when it is dragged to another slot.
export function photoReview(files: Shot[], replace: (index: number) => void, refresh?: () => void, select?: (index: number) => void) {
  const panel = element('photo-review')
  const stage = panel.parentElement!
  const full = element<HTMLDialogElement>('batch-editor')
  const picker = element('file-input')
  const warning = element('upload-warning')
  const tools = picker.nextElementSibling!
  const frame = panel.querySelector<HTMLElement>('.proof-frame')!
  const counter = frame.querySelector<HTMLElement>('.proof-count')!
  const expand = button('expand-photo')
  const photo = frame.querySelector('img')!
  const next = button('next-photo')
  const previous = button('prev-photo')
  const front = document.querySelector<HTMLButtonElement>('#use-front')
  const guides = frame.querySelector<HTMLElement>('.sheet-lines')
  const resetZoom = mediaZoom(photo)
  let selected: File | undefined
  photo.onload = () => frame.style.setProperty('--ratio', String(photo.naturalWidth / photo.naturalHeight))
  const change = button('replace-photo')
  const tray = Array.from(document.querySelectorAll<HTMLButtonElement>('.batch-item'))
  let current = 0

  function expanded(open: boolean) {
    if (open) {
      if (front)
        stage.style.minHeight = `${stage.offsetHeight}px`
      panel.append(picker, warning)
      full.append(panel)
      full.showModal()
    }
    else {
      full.close()
      tools.before(picker)
      tools.after(warning)
      stage.append(panel)
      stage.style.removeProperty('min-height')
    }
    expand.title = open ? '退出全屏' : '全屏查看照片'
    expand.setAttribute('aria-label', expand.title)
    expand.focus({ preventScroll: true })
  }
  expand.onclick = () => expanded(!full.open)
  full.oncancel = (event) => {
    event.preventDefault()
    expanded(false)
  }
  function show(index: number) {
    current = (index + files.length) % files.length
    const { file, url, label, sheet } = files[current]
    if (photo.src !== url) {
      resetZoom()
      photo.src = url
    }
    selected = file
    photo.alt = label ?? (current ? `待提交照片 ${current + 1}` : '正面照')
    if (guides)
      guides.hidden = !sheet
    tray.forEach((item, i) => item.setAttribute('aria-pressed', String(current === i)))
    const page = `${current + 1} / ${files.length}`
    counter.textContent = label ? files.length > 1 ? `${label} · ${page}` : label : page
    if (front) {
      front.disabled = !current || change.disabled
      front.textContent = current ? '设为正面' : '正面照 ✓'
    }
    select?.(current)
    note('photo-name', file.name)
  }

  previous.onclick = () => show(current - 1)
  next.onclick = () => show(current + 1)
  if (front && refresh) {
    front.onclick = () => {
      files.unshift(files.splice(current, 1)[0])
      refresh()
      frame.focus({ preventScroll: true })
    }
  }
  change.onclick = () => replace(current)
  panel.onkeydown = (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      show(current + (event.key === 'ArrowLeft' ? -1 : 1))
    }
  }
  let start: PointerEvent | undefined
  frame.onpointerdown = (event) => {
    if (!event.isPrimary || frame.hasAttribute('data-zoomed')) {
      start = undefined
      return
    }
    if (event.button !== 0 || (event.target as Element).closest('button'))
      return
    start = event
    frame.setPointerCapture(event.pointerId)
  }
  frame.onpointerup = (event) => {
    if (start?.pointerId !== event.pointerId)
      return
    const dx = event.clientX - start.clientX
    if (!frame.hasAttribute('data-zoomed') && Math.abs(dx) > Math.max(32, Math.abs(event.clientY - start.clientY) * 1.4))
      show(current + (dx > 0 ? -1 : 1))
    start = undefined
  }
  frame.onpointercancel = () => {
    start = undefined
  }

  return {
    show,
    inspect(index: number) {
      show(index)
      expanded(true)
    },
    sync(busy: boolean) {
      if (!files.length) {
        if (full.open)
          expanded(false)
        photo.removeAttribute('src')
        note('photo-name')
        selected = undefined
        current = 0
        return
      }
      change.disabled = busy
      previous.hidden = next.hidden = files.length < 2
      const moved = files.findIndex(item => item.file === selected)
      show(moved < 0 ? Math.min(current, files.length - 1) : moved)
    },
  }
}
