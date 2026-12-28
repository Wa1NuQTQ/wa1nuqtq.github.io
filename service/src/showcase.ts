import { button, element, input } from './request'

// Both halves are from the same published turntable, so switching materials
// preserves the exact angle, including during a drag.
export function showcase() {
  const area = element('turntable')
  const video = area.querySelector('video')!
  const play = button('play-demo')
  const dial = input('angle')
  const degrees = element('degrees')
  const display = element('dress-form')
  const scrub = element('showcase').querySelector<HTMLElement>('.scrub')!
  let preview: AbortController | undefined
  function closePreview() {
    preview?.abort()
    preview = undefined
    display.replaceChildren()
  }
  async function dress() {
    const controller = new AbortController()
    preview = controller
    display.textContent = '正在载入模板…'
    try {
      const { example } = await import('./viewer')
      await example(display, controller.signal)
    }
    catch {
      if (!controller.signal.aborted)
        display.textContent = '全身预览需要 WebGL 2。'
    }
  }
  // Release the example when opening a job to leave the GPU for its model.
  new MutationObserver(() => {
    if (element('desk').hidden)
      closePreview()
    else if (!display.hidden && !preview)
      void dress()
  }).observe(element('desk'), { attributes: true, attributeFilter: ['hidden'] })
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-look]')) {
    button.onclick = () => {
      if (area.dataset.view === button.dataset.look)
        return
      area.dataset.view = button.dataset.look
      const body = button.dataset.look === 'body'
      display.hidden = !body
      area.hidden = scrub.hidden = body
      if (body) {
        pause()
        void dress()
      }
      else {
        closePreview()
      }
      for (const option of document.querySelectorAll('[data-look]'))
        option.setAttribute('aria-pressed', String(option === button))
    }
  }
  let pending: Promise<void> | undefined
  let playing = false
  let tick = 0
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
  async function prepare() {
    // One small public clip. Read it only on interaction. Blob playback lets
    // mobile Safari scrub without sending a range request for every frame.
    const response = await fetch(video.dataset.src!)
    if (!response.ok)
      throw new Error('示例暂时不可用。')
    video.src = URL.createObjectURL(await response.blob())
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve()
      video.onerror = reject
    })
    area.querySelector('img')!.hidden = true
    video.hidden = false
    video.playbackRate = 0.55
  }
  function updateAngle(value: number) {
    dial.value = String(value)
    degrees.textContent = `${value}°`
    dial.setAttribute('aria-valuetext', degrees.textContent)
  }
  function animate() {
    if (!playing)
      return
    updateAngle(Math.floor(video.currentTime / video.duration * 360) % 360)
    tick = requestAnimationFrame(animate)
  }
  let seeking = false
  async function show() {
    if (seeking)
      return
    seeking = true
    try {
      await (pending ??= prepare())
      if (playing) {
        await video.play()
        animate()
      }
      else {
        video.currentTime = video.duration * dial.valueAsNumber / 360
      }
    }
    catch {
      pause()
      pending = undefined
      play.title = '无法播放，点击重试'
      if (!video.hidden)
        return
      updateAngle(0)
      degrees.textContent = '重试'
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
  let start = 0
  area.onpointerdown = (event) => {
    if (event.button || !event.isPrimary)
      return
    pause()
    start = dial.valueAsNumber + 360 * event.clientX / area.clientWidth
    area.setPointerCapture(event.pointerId)
  }
  area.onpointermove = (event) => {
    if (!area.hasPointerCapture(event.pointerId))
      return
    const angle = Math.round(start - 360 * event.clientX / area.clientWidth)
    updateAngle(((angle % 360) + 360) % 360)
    void show()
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
