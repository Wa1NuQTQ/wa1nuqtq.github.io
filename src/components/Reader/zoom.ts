interface Point {
  x: number
  y: number
}
const min = 1
const max = 6

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function setupZoom(dialog: HTMLDialogElement) {
  const media = Array.from(document.querySelectorAll<HTMLElement>('#post-content :is(img, pre.mermaid, walnut-compare), .result > img'))
    .filter(el => !el.closest('a, button, .mermaid img, walnut-compare img, [data-no-zoom], [aria-hidden="true"]'))
  let images: HTMLElement[] = []
  const stage = dialog.querySelector<HTMLElement>('.zoom-stage')!
  const count = dialog.querySelector<HTMLElement>('.position')!
  const legend = dialog.querySelector<HTMLElement>('.legend')!
  const button = (name: string) => dialog.querySelector<HTMLButtonElement>(`.${name}`)!
  const close = button('close')
  const prev = button('prev')
  const next = button('next')
  const smaller = button('out')
  const larger = button('in')
  const fit = button('fit')
  const center = { x: 0, y: 0 }
  const pointers = new Map<number, Point>()
  let origin: Point | undefined
  let tap: { position: Point, time: number } | undefined
  let index = 0
  let photo: HTMLImageElement | SVGSVGElement | undefined
  let comparison: HTMLElement | undefined
  let restoreDiagram: (() => void) | undefined
  let restorePosition: (() => void) | undefined
  let frame: DOMRect
  let scale = 1
  let size = { w: 0, h: 0 }
  let x = 0
  let y = 0

  function paint() {
    if (!photo?.isConnected)
      return
    const limit = (value: number, delta: number) => delta <= 0 ? 0 : Math.max(-delta / 2, Math.min(delta / 2, value))
    x = limit(x, size.w * scale - frame.width)
    y = limit(y, size.h * scale - frame.height)
    // The two thin tracks show which part of an enlarged figure is visible.
    function track(axis: string, length: number, visible: number, offset: number) {
      const extent = length * scale
      const shown = extent > visible + 1 ? visible / extent : 0
      stage.style.setProperty(`--${axis}-size`, `${100 * shown}%`)
      stage.style.setProperty(`--${axis}-start`, shown ? `${100 * (0.5 - shown / 2 - offset / extent)}%` : '0%')
    }
    track('x', size.w, frame.width, x)
    track('y', size.h, frame.height, y)
    // Lay out the vector at the new scale so even small labels stay sharp.
    if (photo instanceof SVGSVGElement) {
      photo.style.width = `${size.w * scale}px`
      photo.style.height = `${size.h * scale}px`
      photo.style.transform = `translate(${x}px, ${y}px)`
    }
    else if (comparison) {
      // Both photographs move under a single divider fixed to the visible crop.
      comparison.style.width = `${Math.min(frame.width, size.w * scale)}px`
      comparison.style.height = `${Math.min(frame.height, size.h * scale)}px`
      comparison.style.setProperty('--width', `${size.w * scale}px`)
      comparison.style.setProperty('--pan', `translate(${x}px, ${y}px)`)
    }
    else {
      photo.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
    }
    stage.classList.toggle('enlarged', scale > min)
    const label = `${Math.round(scale * 100)}%`
    if (fit.textContent !== label) {
      fit.textContent = label
      fit.setAttribute('aria-label', `${label}，适应窗口`)
    }
    smaller.disabled = scale === min
    larger.disabled = scale === max
  }

  function resize() {
    frame = stage.getBoundingClientRect()
    // A resize can arrive while the first half of a comparison is decoding.
    if (!photo?.isConnected)
      return
    if (photo instanceof SVGSVGElement) {
      const { width, height } = photo.viewBox.baseVal
      const factor = Math.min(frame.width / width, frame.height / height)
      size = { w: width * factor, h: height * factor }
    }
    else {
      if (!photo.naturalWidth)
        return
      const [w, h] = images[index].dataset.originalSize?.split('x').map(Number) ?? [photo.naturalWidth, photo.naturalHeight]
      const factor = Math.min(1.5, frame.width / w, frame.height / h)
      size = { w: w * factor, h: h * factor }
      if (!comparison) {
        photo.style.width = `${size.w}px`
        photo.style.height = `${size.h}px`
      }
    }
    paint()
  }

  // Keep the point under the cursor (or between both fingers) in the same place.
  function zoom(value: number, anchor = center, target = anchor) {
    const old = scale
    scale = Math.max(min, Math.min(max, value))
    x = target.x - (anchor.x - x) * scale / old
    y = target.y - (anchor.y - y) * scale / old
    paint()
  }

  const resizeObserver = new ResizeObserver(resize)
  const reset = () => {
    pointers.clear()
    origin = tap = undefined
    scale = 1
    x = y = 0
    restoreDiagram?.()
    restoreDiagram = undefined
    comparison = undefined
    photo = undefined
    stage.replaceChildren()
  }

  // Move, don't clone, the SVG. Its arrows and styles refer to document-wide IDs.
  // The empty viewBox preserves the exact footprint in the article, even on rotation.
  function showDiagram(source: HTMLElement) {
    const svg = source.querySelector<SVGSVGElement>(':scope > svg[viewBox]')!
    const placeholder = svg.cloneNode(false) as SVGSVGElement
    placeholder.removeAttribute('id')
    placeholder.setAttribute('aria-hidden', 'true')
    const style = svg.style.cssText
    svg.replaceWith(placeholder)
    stage.classList.toggle('diagram-steps', !!source.closest('.diagram-steps'))
    stage.append(svg)
    photo = svg
    restoreDiagram = () => {
      svg.style.cssText = style
      placeholder.replaceWith(svg)
      stage.classList.remove('diagram-steps')
    }
    resize()
  }

  function describe(image: HTMLElement) {
    if (image.matches('pre.mermaid'))
      return image.querySelector('svg > title')?.textContent || '流程图'
    const caption = image.closest('figure')?.querySelector('figcaption')?.cloneNode(true) as HTMLElement | undefined
    caption?.querySelectorAll('a').forEach(link => link.remove())
    return caption?.textContent?.trim() || image.getAttribute('alt') || image.getAttribute('aria-label') || ''
  }

  async function show(at: number) {
    const image = images[at]
    if (!image)
      return
    reset()
    index = at
    prev.hidden = next.hidden = images.length === 1
    prev.disabled = index === 0
    next.disabled = index === images.length - 1
    count.textContent = `${index + 1} / ${images.length}`
    const text = document.createElement('span')
    text.textContent = describe(image)
    legend.replaceChildren(text)
    if (image.matches('pre.mermaid')) {
      stage.removeAttribute('aria-busy')
      showDiagram(image)
      return
    }
    fit.textContent = '100%'
    fit.setAttribute('aria-label', '100%，适应窗口')
    smaller.disabled = larger.disabled = true
    stage.setAttribute('aria-busy', 'true')
    const sources = image instanceof HTMLImageElement ? [image] : [...image.querySelectorAll('img')]
    const frames = sources.map((source) => {
      const frame = new Image()
      frame.src = sources.length > 1 ? source.src : source.currentSrc || source.src
      frame.alt = source.alt
      frame.draggable = false
      return frame
    })
    const [current] = frames
    photo = current
    try {
      await Promise.all(frames.map(frame => frame.decode()))
    }
    catch {
      if (photo === current) {
        stage.removeAttribute('aria-busy')
        stage.textContent = '图片加载失败'
      }
      return
    }
    // A second arrow key or a closed dialog may have superseded this request.
    if (photo !== current || !dialog.open)
      return
    stage.removeAttribute('aria-busy')
    if (frames.length > 1) {
      comparison = image.cloneNode(false) as HTMLElement
      for (const frame of frames) {
        const layer = document.createElement('span')
        layer.append(frame)
        comparison.append(layer)
      }
      stage.append(comparison)
      resize()
      return
    }
    stage.append(current)
    resize()

    // Keep the already visible preview under the user's fingers until the original decodes.
    if (sources[0].dataset.originalSize && current.src !== sources[0].src) {
      const full = new Image()
      full.src = sources[0].src
      full.alt = current.alt
      full.draggable = false
      try {
        await full.decode()
      }
      catch {
        return
      }
      if (photo === current && dialog.open) {
        full.style.animation = 'none'
        current.replaceWith(full)
        photo = full
        resize()
      }
    }
  }

  close.onclick = () => dialog.close()
  prev.onclick = () => show(index - 1)
  next.onclick = () => show(index + 1)
  smaller.onclick = () => zoom(scale / 1.5)
  larger.onclick = () => zoom(scale * 1.5)
  fit.onclick = () => zoom(1)
  const shortcuts = new Map([['ArrowLeft', prev], ['ArrowRight', next], ['+', larger], ['=', larger], ['-', smaller], ['0', fit]])
  dialog.onkeydown = (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey)
      return
    if (event.target instanceof HTMLInputElement && !event.shiftKey && event.key.startsWith('Arrow'))
      return
    if (scale > min && !event.shiftKey && event.key.startsWith('Arrow')) {
      event.preventDefault()
      if (event.key === 'ArrowLeft')
        x += frame.width / 5
      if (event.key === 'ArrowRight')
        x -= frame.width / 5
      if (event.key === 'ArrowUp')
        y += frame.height / 5
      if (event.key === 'ArrowDown')
        y -= frame.height / 5
      paint()
      return
    }
    const action = shortcuts.get(event.key)
    if (action) {
      event.preventDefault()
      action.click()
    }
  }

  const point = (event: MouseEvent) => ({
    x: event.clientX - frame.left - frame.width / 2,
    y: event.clientY - frame.top - frame.height / 2,
  })
  stage.addEventListener('wheel', (event) => {
    event.preventDefault()
    const delta = event.deltaY * (event.deltaMode === 0 ? 1 : 24)
    zoom(scale * Math.exp(-delta * 0.003), point(event))
  }, { passive: false })

  stage.onpointerdown = (event) => {
    if (event.target instanceof HTMLInputElement || event.button !== 0 || pointers.size >= 2)
      return
    const here = point(event)
    origin = pointers.size ? undefined : here
    pointers.set(event.pointerId, here)
    stage.setPointerCapture(event.pointerId)
  }
  stage.onpointermove = (event) => {
    const from = pointers.get(event.pointerId)
    if (!from)
      return
    const here = point(event)
    pointers.set(event.pointerId, here)
    if (pointers.size === 2) {
      const other = Array.from(pointers.values()).find(p => p !== here)!
      const factor = distance(here, other) / Math.max(1, distance(from, other))
      zoom(scale * factor, midpoint(from, other), midpoint(here, other))
    }
    else if (scale > min) {
      zoom(scale, from, here)
    }
  }
  stage.onlostpointercapture = event => pointers.delete(event.pointerId)
  stage.onpointerup = (event) => {
    if (!pointers.delete(event.pointerId) || !origin)
      return
    const here = point(event)
    const dx = here.x - origin.x
    if (scale === min && Math.abs(dx) > Math.max(52, 1.5 * Math.abs(here.y - origin.y))) {
      show(index + (dx > 0 ? -1 : 1))
    }
    else if (distance(origin, here) < 7) {
      if (Math.abs(here.x - x) > size.w * scale / 2 || Math.abs(here.y - y) > size.h * scale / 2) {
        dialog.close()
      }
      else if (event.pointerType === 'mouse' || (tap && event.timeStamp - tap.time < 340 && distance(here, tap.position) < 30)) {
        // Keep an entire column of a tall flow chart in view on a phone.
        const width = frame.width / size.w
        zoom(scale > min ? 1 : width > 1.5 ? Math.min(width, 2.5) : 2.5, here)
        tap = undefined
      }
      else {
        tap = { position: here, time: event.timeStamp }
      }
    }
  }

  dialog.onclose = () => {
    if (dialog.open)
      return
    resizeObserver.disconnect()
    reset()
    restorePosition?.()
    restorePosition = undefined
  }
  window.addEventListener('pagehide', () => dialog.close())
  function enable(image: HTMLElement) {
    const label = describe(image)
    let trigger: HTMLElement
    if (image instanceof HTMLImageElement) {
      trigger = image
      image.tabIndex = 0
      image.setAttribute('role', 'button')
      image.onkeydown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          image.click()
        }
      }
    }
    else {
      // Keep the SVG title and node labels readable outside the zoom button.
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'expand-figure'
      image.removeAttribute('tabindex')
      image.append(button)
      trigger = button
    }
    trigger.setAttribute('aria-haspopup', 'dialog')
    trigger.setAttribute('aria-label', label ? `查看大图，${label}` : '查看大图')
    image.onclick = (event) => {
      if (image.matches('walnut-compare') && event.target !== trigger)
        return
      // Freeze the order for this visit, even if another diagram finishes rendering.
      images = media.filter(el => el.onclick)
      // Restore the visible point of the original figure after a phone rotation.
      const rect = image.getBoundingClientRect()
      const pivot = Math.max(0, Math.min(1, (innerHeight / 2 - rect.top) / rect.height))
      const line = (rect.top + pivot * rect.height) / innerHeight
      restorePosition = () => {
        const current = image.getBoundingClientRect()
        const shift = current.top + pivot * current.height - innerHeight * line
        if (Math.abs(shift) > 1)
          window.scrollBy({ top: shift, behavior: 'instant' })
      }
      trigger.focus({ preventScroll: true })
      dialog.showModal()
      close.focus()
      resizeObserver.observe(stage)
      show(images.indexOf(image))
    }
  }
  function enableReadyMedia() {
    for (const el of media) {
      if (!el.onclick && (!el.matches('pre.mermaid') || el.querySelector(':scope > svg[viewBox]')))
        enable(el)
    }
  }
  enableReadyMedia()
  document.addEventListener('diagrams-ready', enableReadyMedia, { once: true })
}
