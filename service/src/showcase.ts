import { button, element, input, note } from './request'
import { splitter } from './split'

export function showcase() {
  const panel = element('showcase')
  const desk = element('desk')
  const area = element('turntable')
  const photo = area.querySelector('img')!
  const video = area.querySelector('video')!
  const play = button('play-demo')
  const dial = input('angle')
  const degrees = element('degrees')
  const display = element('dress-form')
  const overlay = element<HTMLDialogElement>('demo-large')
  const expand = button('expand-demo')
  const holder = panel.parentElement!
  const proof = element<HTMLDialogElement>('photo-compare')
  const split = element('sample-split')
  const clay = element<HTMLCanvasElement>('sample-clay')
  const angles = element<HTMLCanvasElement>('sample-angles')
  const sheet = new Image()
  let lastStep = -1
  let stepTime = 0
  const modes = Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-look]'))
  let preview: AbortController | undefined
  let pending: Promise<void> | undefined
  let playing = false
  let tick = 0
  let seeking = false
  let zoom = 1

  // Both halves of the public clip are rendered from the same camera.
  // Copy the left half only when comparing. Use a single clock for both.
  function drawClay() {
    if (clay.hidden)
      return
    const source = angles.hidden ? video.hidden ? photo : video : angles
    if ((source === video && video.readyState < 2) || (source === photo && !photo.naturalWidth))
      return
    clay.getContext('2d')?.drawImage(source, 0, 0, clay.width * 2, clay.height)
  }
  photo.onload = drawClay
  video.onseeked = drawClay
  splitter(split, '白模与材质分界', ratio => area.style.setProperty('--wipe', `${100 * ratio - 50}cqw`))
  const resetProof = splitter(element('proof-split'), '原图与重建分界', ratio => proof.style.setProperty('--wipe', `${ratio * 100}%`))
  button('source-photo').onclick = () => {
    pause()
    resetProof(50)
    proof.showModal()
  }

  const review = element('photo-review')
  const inspect = button('inspect-example')
  inspect.onclick = () => expanded(true)
  function expanded(open: boolean) {
    if (open) {
      holder.style.height = `${holder.offsetHeight}px`
      panel.hidden = false
      overlay.append(panel)
      overlay.showModal()
    }
    else {
      overlay.close()
      holder.prepend(panel)
      panel.hidden = !review.hidden
      holder.style.removeProperty('height')
    }
    expand.title = open ? '退出放大' : '放大示例'
    expand.setAttribute('aria-label', expand.title)
    const focus = panel.hidden ? inspect : expand
    focus.focus({ preventScroll: true })
  }
  expand.onclick = () => expanded(!overlay.open)
  overlay.oncancel = (event) => {
    event.preventDefault()
    expanded(false)
  }

  function closePreview() {
    preview?.abort()
    preview = undefined
    display.replaceChildren()
  }
  async function dress() {
    const controller = new AbortController()
    preview = controller
    display.textContent = '正在载入全身示例…'
    try {
      const { example } = await import('./viewer')
      await example(display, controller.signal)
    }
    catch {
      if (controller.signal.aborted)
        return
      const retry = document.createElement('button')
      retry.type = 'button'
      retry.textContent = '重新载入全身示例'
      retry.onclick = dress
      display.replaceChildren(retry)
    }
  }
  new MutationObserver(() => {
    if (panel.hidden) {
      pause()
      closePreview()
    }
    else if (!display.hidden && !preview && !desk.hidden) {
      void dress()
    }
  }).observe(panel, { attributes: true, attributeFilter: ['hidden'] })
  // Release the example when opening a job to leave the GPU for its model.
  new MutationObserver(() => {
    if (desk.hidden) {
      pause()
      if (proof.open)
        proof.close()
      if (overlay.open)
        expanded(false)
      closePreview()
    }
    else if (!panel.hidden && !display.hidden && !preview) {
      void dress()
    }
  }).observe(desk, { attributes: true, attributeFilter: ['hidden'] })
  for (const option of modes) {
    option.onclick = () => {
      const look = option.dataset.look!
      if (area.dataset.view === look)
        return
      area.dataset.view = look
      const body = look === 'body'
      display.hidden = !body
      area.hidden = element('demo-controls').hidden = body
      clay.hidden = split.hidden = look !== 'compare'
      note('demo-state')
      if (body) {
        pause()
        void dress()
      }
      else {
        closePreview()
        drawClay()
      }
      for (const current of modes)
        current.setAttribute('aria-pressed', String(current === option))
    }
  }

  function indicate() {
    play.dataset.playing = String(playing)
    play.title = playing ? '暂停旋转' : '播放旋转示例'
    play.setAttribute('aria-label', play.title)
  }
  function pause() {
    playing = false
    video.pause()
    cancelAnimationFrame(tick)
    indicate()
  }
  async function loadClip() {
    const response = await fetch(video.dataset.src!, { signal: AbortSignal.timeout(15000) })
    if (!response.ok)
      throw new Error('示例暂时不可用。')
    const url = URL.createObjectURL(await response.blob())
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(reject, 10000, new Error('示例加载超时。'))
        video.onloadeddata = () => {
          clearTimeout(timer)
          resolve()
        }
        video.onerror = () => {
          clearTimeout(timer)
          reject(new Error('无法播放示例。'))
        }
        video.src = url
        video.load()
      })
      video.playbackRate = 0.5
    }
    catch (error) {
      URL.revokeObjectURL(url)
      video.removeAttribute('src')
      throw error
    }
  }

  // 4 × 9 tiles. Each contains both renders at a 10° interval. Phones
  // requesting less data and browsers without H.264 can still scrub.
  function showStep(value: number) {
    const index = (Math.round(value / 10) + 36) % 36
    if (dial.step === '10')
      updateAngle(index > 18 || (index === 18 && value < 0) ? index * 10 - 360 : index * 10)
    else
      updateAngle((value + 540) % 360 - 180)
    if (index === lastStep)
      return
    lastStep = index
    const { width, height } = angles
    angles.getContext('2d')!.drawImage(sheet, index % 4 * width, Math.floor(index / 4) * height, width, height, 0, 0, width, height)
    drawClay()
  }

  async function prepare() {
    const slow = window.setTimeout(() => {
      if (!area.hidden)
        note('demo-state', '正在加载旋转示例…')
    }, 450)
    try {
      const network = navigator as Navigator & { connection?: { saveData?: boolean } }
      const hd = !network.connection?.saveData && video.canPlayType('video/mp4; codecs="avc1.42E01E"')
      sheet.fetchPriority = 'high'
      sheet.src = angles.dataset.src!
      const strip = sheet.decode().then(() => 'strip')
      const movie = hd ? loadClip().then(() => 'movie') : undefined

      // Start from whichever can paint first. A drag on a slow connection
      // uses the small strip immediately, then catches up at the same angle.
      if (movie && await Promise.any([strip, movie]) === 'movie') {
        video.hidden = false
        photo.hidden = true
        return
      }
      await strip
      if (!movie)
        dial.step = '10'
      angles.hidden = false
      photo.hidden = true
      showStep(dial.valueAsNumber)
      if (movie) {
        void movie.then(() => {
          cancelAnimationFrame(tick)
          video.hidden = false
          video.onseeked = () => {
            angles.hidden = true
            drawClay()
          }
          video.currentTime = video.duration * ((dial.valueAsNumber + 360) % 360) / 360
          if (playing)
            void show()
        }).catch(() => {
          dial.step = '10'
          showStep(dial.valueAsNumber)
        })
      }
    }
    finally {
      clearTimeout(slow)
      note('demo-state')
    }
  }
  function updateAngle(value: number) {
    dial.value = String(value)
    degrees.textContent = `${value}°`
    dial.setAttribute('aria-valuetext', degrees.textContent)
  }
  function animate(now = performance.now()) {
    if (!playing)
      return
    if (video.hidden) {
      if (now - stepTime > 330) {
        stepTime = now
        showStep(dial.valueAsNumber + 10)
      }
    }
    else {
      const angle = Math.floor(video.currentTime / video.duration * 360)
      updateAngle(angle > 180 ? angle - 360 : angle)
      drawClay()
    }
    tick = requestAnimationFrame(animate)
  }
  async function show() {
    if (seeking || (!playing && !pending && dial.valueAsNumber === 0))
      return
    seeking = true
    try {
      await (pending ??= prepare())
      if (playing) {
        if (!video.hidden)
          await video.play()
        animate()
      }
      else if (video.hidden) {
        showStep(dial.valueAsNumber)
      }
      else {
        video.currentTime = video.duration * ((dial.valueAsNumber + 360) % 360) / 360
      }
    }
    catch {
      if (video.hidden && angles.hidden) {
        pending = undefined
        updateAngle(0)
        note('demo-state', '旋转示例加载失败，请重试。')
      }
      pause()
    }
    finally {
      seeking = false
    }
  }
  play.onclick = () => {
    if (playing)
      return pause()
    playing = true
    indicate()
    void show()
  }
  dial.oninput = () => {
    pause()
    updateAngle(dial.valueAsNumber)
    void show()
  }
  const smaller = button('zoom-out')
  const larger = button('zoom-in')
  function magnify(level: number) {
    zoom = Math.max(0.75, Math.min(level, 2))
    area.style.setProperty('--zoom', String(zoom))
    smaller.disabled = zoom === 0.75
    larger.disabled = zoom === 2
  }
  smaller.onclick = () => magnify(zoom - 0.25)
  larger.onclick = () => magnify(zoom + 0.25)
  button('reset-demo').onclick = area.ondblclick = () => {
    pause()
    magnify(1)
    updateAngle(0)
    void show()
  }
  let start = 0
  let pinching = false
  const touches = new Map<number, PointerEvent>()
  let initialZoom = 1
  let gap = 1
  function span() {
    const [a, b] = touches.values()
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  }
  area.onpointerdown = (event) => {
    if (event.button || touches.size >= 2)
      return
    pause()
    touches.set(event.pointerId, event)
    if (touches.size === 2) {
      pinching = true
      initialZoom = zoom
      gap = Math.max(1, span())
    }
    else {
      start = dial.valueAsNumber + 360 * event.clientX / area.clientWidth
    }
    area.setPointerCapture(event.pointerId)
  }
  area.onlostpointercapture = (event) => {
    touches.delete(event.pointerId)
    if (!touches.size)
      pinching = false
  }
  area.onpointermove = (event) => {
    if (!touches.has(event.pointerId))
      return
    touches.set(event.pointerId, event)
    if (pinching) {
      if (touches.size === 2)
        magnify(initialZoom * span() / gap)
      return
    }
    const angle = Math.round(start - 360 * event.clientX / area.clientWidth)
    updateAngle(((angle + 540) % 360 + 360) % 360 - 180)
    void show()
  }
  area.onwheel = (event) => {
    if (!overlay.open || event.ctrlKey)
      return
    event.preventDefault()
    magnify(zoom + (event.deltaY < 0 ? 0.1 : -0.1))
  }
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting)
      pause()
  }).observe(area)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden)
      pause()
  })
}
