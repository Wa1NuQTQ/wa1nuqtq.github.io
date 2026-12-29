import { button, element } from './request'

interface Point { x: number, y: number }
const center = { x: 0, y: 0 }

function midpoint(a: Point, b: Point) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

// Magnify the local view only. Image and video pixels stay untouched.
export function mediaZoom(media: HTMLVideoElement | HTMLImageElement, signal?: AbortSignal) {
  const still = media instanceof HTMLImageElement
  const prefix = still ? 'photo' : 'gaze'
  const panel = element<HTMLDialogElement>(still ? 'batch-editor' : 'full-preview')
  const display = still ? media.closest<HTMLElement>('.proof-frame')! : element('display')
  const content = still ? media.parentElement! : media
  const surface: HTMLElement = still ? display : media
  const fit = button(`${prefix}-fit`)
  const plus = button(`${prefix}-in`)
  const minus = button(`${prefix}-out`)
  const touches = new Map<number, Point>()
  let scale = 1
  let offset = center
  let dragged = false

  function point(e: MouseEvent) {
    const rect = display.getBoundingClientRect()
    return { x: e.clientX - rect.x - rect.width / 2, y: e.clientY - rect.y - rect.height / 2 }
  }

  function adjust(value: number, from = center, to = from) {
    const zoom = Math.min(6, Math.max(1, value))
    const { clientWidth: w, clientHeight: h } = display
    const width = still ? media.naturalWidth : media.videoWidth
    const height = still ? media.naturalHeight : media.videoHeight
    const ratio = width && height ? Math.min(w / width, h / height) : 0
    // Keep the detail under the pointer fixed. Exclude the bars around a
    // portrait, and only pan an axis when its image exceeds the viewport.
    function move(axis: keyof Point, pixels: number, viewport: number) {
      const bound = Math.max(0, (pixels * ratio * zoom - viewport) / 2)
      const next = to[axis] + (offset[axis] - from[axis]) * zoom / scale
      return Math.max(-bound, Math.min(bound, next))
    }
    const x = move('x', width, w)
    const y = move('y', height, h)
    offset = { x, y }
    scale = zoom
    content.style.transform = scale === 1 ? '' : `translate(${x}px,${y}px) scale(${scale})`
    surface.toggleAttribute('data-zoomed', scale > 1)
    fit.textContent = `${Math.round(scale * 100)}%`
    minus.disabled = scale === 1
    plus.disabled = scale === 6
  }

  function reset() {
    touches.clear()
    dragged = false
    adjust(1)
  }

  reset()
  fit.addEventListener('click', reset, { signal })
  plus.addEventListener('click', () => adjust(scale * 1.5), { signal })
  minus.addEventListener('click', () => adjust(scale / 1.5), { signal })
  panel.addEventListener('close', reset, { signal })
  surface.addEventListener('keydown', (event) => {
    if (!panel.open || event.ctrlKey || event.metaKey || event.altKey)
      return
    if (event.key === '+' || event.key === '=')
      adjust(scale * 1.5)
    if (event.key === '-')
      adjust(scale / 1.5)
    if (event.key === '0')
      reset()
  }, { signal })
  surface.addEventListener('wheel', (event) => {
    if (!panel.open)
      return
    event.preventDefault()
    const delta = event.deltaMode ? event.deltaY * 18 : event.deltaY
    adjust(scale * Math.exp(-delta / 360), point(event))
  }, { passive: false, signal })
  surface.addEventListener('pointerdown', (event) => {
    if (!panel.open || event.button !== 0 || touches.size >= 2 || (event.target as Element).closest('button'))
      return
    surface.setPointerCapture(event.pointerId)
    touches.set(event.pointerId, point(event))
    dragged = touches.size === 2
  }, { signal })
  surface.addEventListener('pointermove', (event) => {
    const last = touches.get(event.pointerId)
    if (!last)
      return
    const current = point(event)
    const other = Array.from(touches.values()).find(p => p !== last)
    if (other) {
      const change = distance(current, other) / Math.max(distance(last, other), 1)
      adjust(scale * change, midpoint(last, other), midpoint(current, other))
    }
    else {
      if (!dragged && distance(current, last) < 4)
        return
      adjust(scale, last, current)
    }
    dragged = true
    touches.set(event.pointerId, current)
  }, { signal })
  surface.addEventListener('lostpointercapture', event => touches.delete(event.pointerId), { signal })
  surface.addEventListener('click', (event) => {
    if (!still && dragged && event.detail)
      event.stopImmediatePropagation()
  }, { capture: true, signal })
  const bounds = new ResizeObserver(() => adjust(scale))
  bounds.observe(display)
  if (still) {
    surface.addEventListener('dblclick', (event) => {
      if (panel.open && !(event.target as Element).closest('button'))
        adjust(scale > 1 ? 1 : 2, point(event))
    })
  }
  signal?.addEventListener('abort', () => bounds.disconnect(), { once: true })
  return reset
}
