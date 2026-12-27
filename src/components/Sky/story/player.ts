import type { View } from './film'
import type { Layer, Texture } from './sky'
import { cues, dissolveAt, draw, duration } from './film'
import { between, detailFadeMs, ease } from './ink'

const fullResolution = 2_800_000

async function artwork(folder: string, signal: AbortSignal, refresh: () => void): Promise<Texture> {
  const load = async (name: string, preview: boolean) => {
    const image = new Image()
    image.fetchPriority = preview ? 'high' : 'low'
    // In development Astro's dynamic route follows trailingSlash, unlike the built file.
    const file = preview ? `preview/${name}` : name
    image.src = `${folder}${file}.webp${preview && import.meta.env.DEV ? '/' : ''}`
    const stop = () => image.removeAttribute('src')
    signal.addEventListener('abort', stop, { once: true })
    try {
      await image.decode()
      return image
    }
    finally {
      signal.removeEventListener('abort', stop)
    }
  }
  const layer = async (name: string): Promise<Layer> => {
    const small = load(name, true)
    const large = load(name, false)
    const first = await Promise.any([small, large])
    const result: Layer = { first }
    large.then((image) => {
      if (image === first || signal.aborted)
        return
      result.detail = { image, since: performance.now() }
      window.setTimeout(() => {
        if (signal.aborted)
          return
        result.first = image
        delete result.detail
        if (result.panorama)
          result.panorama.width = 0
        refresh()
      }, detailFadeMs)
    }).catch(() => { /* The smaller texture is already playing. */ })
    return result
  }
  const [night, luna, dawn] = await Promise.all(['night', 'luna', 'dawn'].map(layer))
  return { night, luna, dawn }
}

export function runOpening(dialog: HTMLDialogElement) {
  const replay = document.querySelector<HTMLButtonElement>('#replay')
  if (!dialog.open && !replay)
    return
  const label = replay?.querySelector('span')
  const landing = document.querySelector('[data-landing]')!
  function planet(name: string) {
    const { left, top, width } = landing.querySelector(`[data-world="${name}"]`)!.getBoundingClientRect()
    return { x: left + width / 2, top, r: width / 2 }
  }
  const canvas = dialog.querySelector('canvas')!
  const pause = dialog.querySelector<HTMLButtonElement>('.pause')!
  const slider = dialog.querySelector('input')!
  const caption = dialog.querySelector<HTMLElement>('.caption')!
  const counter = dialog.querySelector('.remaining')!
  const ticks = dialog.querySelector('.ticks')!
  const theme = document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!
  const format = (value: number) => `0:${Math.ceil(value).toString().padStart(2, '0')}`

  let frame = 0
  let reset: (() => void) | undefined
  let paused = false
  let seeking = false
  let time = 0
  let last = 0
  let lastAction = 0
  let scene: { paint: () => void, resize: () => void, advance: FrameRequestCallback } | undefined

  function revealControls() {
    lastAction = performance.now()
    delete dialog.dataset.idle
  }

  function schedule() {
    cancelAnimationFrame(frame)
    if (scene && !paused && !seeking && !document.hidden && dialog.open) {
      last = performance.now()
      frame = requestAnimationFrame(scene.advance)
    }
  }

  // A paused frame can still receive sharper textures over a slow connection.
  function refresh() {
    if (scene && (paused || seeking) && dialog.open) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(scene.paint)
    }
  }

  function setPaused(value: boolean) {
    revealControls()
    paused = value
    pause.classList.toggle('paused', paused)
    pause.setAttribute('aria-label', paused ? '继续播放' : '暂停')
    scene?.resize()
    schedule()
  }

  function finish() {
    cancelAnimationFrame(frame)
    reset?.()
    reset = undefined
    scene = undefined
    canvas.width = canvas.height = 1
    dialog.style.opacity = ''
    dialog.style.removeProperty('--titles')
    dialog.style.removeProperty('--interface')
    caption.textContent = ''
    delete dialog.dataset.ready
    delete dialog.dataset.idle
  }

  async function play() {
    if (reset)
      finish()
    time = 0
    seeking = false
    setPaused(false)
    slider.value = '0'
    slider.removeAttribute('aria-valuetext')
    slider.style.setProperty('--played', '0%')
    counter.textContent = '0:30'
    if (!dialog.open) {
      dialog.showModal()
      try {
        localStorage.setItem('walnut:wave-seen', '1')
      }
      catch { /* A manual replay also works without storage. */ }
    }

    // A second tab or a system setting can change the page's theme during playback.
    let originalColor = theme.content
    const signal = new AbortController()
    for (const name of ['pointermove', 'pointerdown', 'keydown', 'focusin'])
      dialog.addEventListener(name, revealControls, { signal: signal.signal, passive: true })
    // Leave the range thumb's drag capture to the browser, including WebKit.
    for (const name of ['pointerup', 'pointercancel', 'blur'])
      window.addEventListener(name, release, { signal: signal.signal })
    document.addEventListener('theme-changed', () => {
      originalColor = theme.content
      theme.content = '#0b1326'
    }, { signal: signal.signal })
    theme.content = '#0b1326'
    reset = () => {
      signal.abort()
      theme.content = originalColor
    }

    try {
      const art = await artwork(dialog.dataset.art!, signal.signal, refresh)
      if (!dialog.open || signal.signal.aborted)
        return
      // Mark the changes of scene on the same clock used by the captions.
      ticks.replaceChildren(...[2, 3, 4, 5, 6, 9].map((index) => {
        const tick = document.createElement('i')
        tick.style.left = `${100 * cues[index][0] / duration}%`
        return tick
      }))

      const pen = canvas.getContext('2d', { alpha: false })!
      let view: View
      let pixelLimit = fullResolution
      let slowTime = 0
      let assessAt = performance.now() + 700
      function resize() {
        if (!dialog.open)
          return
        const width = dialog.clientWidth
        const height = dialog.clientHeight
        const scale = Math.min(devicePixelRatio, 2, Math.sqrt((paused ? fullResolution : pixelLimit) / (width * height)))
        view = {
          width,
          height,
          near: planet('near'),
          far: planet('far'),
          lens: dialog.dataset.manual === 'true' ? planet('lens') : undefined,
        }
        if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
          canvas.width = Math.round(width * scale)
          canvas.height = Math.round(height * scale)
        }
        pen.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
        paint()
      }

      function paint() {
        draw(pen, art, view, time)
        const cue = cues.find(([a, b]) => a <= time && time < b)
        const text = cue?.[2] ?? ''
        if (caption.textContent !== text) {
          caption.textContent = text
          caption.classList.toggle('last', cue === cues.at(-1))
        }
        caption.style.opacity = cue ? String(between(time, cue[0], cue[0] + 0.32, cue[1] - 0.28, cue[1])) : '0'
        slider.value = String(time)
        slider.style.setProperty('--played', `${100 * time / duration}%`)
        const left = format(duration - time)
        if (counter.textContent !== left || !slider.hasAttribute('aria-valuetext')) {
          counter.textContent = left
          slider.setAttribute('aria-valuetext', `已播放 ${Math.floor(time)} 秒，共 ${duration} 秒`)
        }
        // Keep playback controls usable when paused at the final frame.
        const ui = String(1 - ease(dissolveAt - 0.7, dissolveAt, time))
        dialog.style.setProperty('--titles', ui)
        dialog.style.setProperty('--interface', (paused || seeking) ? '1' : ui)
        dialog.style.opacity = (paused || seeking) ? '1' : String(1 - ease(dissolveAt, duration, time))
      }
      function advance(now: number) {
        const elapsed = Math.max(0, now - last)
        time = Math.min(duration, time + elapsed / 1000)
        last = now
        if (time >= duration) {
          dialog.close()
          return
        }
        if (now - lastAction > 2600 && !dialog.hasAttribute('data-idle') && !document.documentElement.classList.contains('reduce-motion'))
          dialog.dataset.idle = ''
        // Only step down after sustained misses at 30 fps. Ignore startup and
        // isolated stalls. Captions stay at screen resolution, as do paused frames.
        if (now > assessAt && pixelLimit > 900_000)
          slowTime = Math.max(0, slowTime + Math.min(elapsed, 62) - 34)
        if (slowTime > 125) {
          assessAt = now + 750
          slowTime = 0
          pixelLimit = Math.max(900_000, Math.min(1_480_000, canvas.width * canvas.height * 0.8))
          art.night.panorama ??= document.createElement('canvas')
          resize()
        }
        else {
          paint()
        }
        frame = requestAnimationFrame(advance)
      }
      scene = { paint, resize, advance }
      window.addEventListener('resize', resize, { signal: signal.signal })
      const observer = new ResizeObserver(resize)
      observer.observe(landing)
      signal.signal.addEventListener('abort', () => observer.disconnect(), { once: true })
      document.addEventListener('visibilitychange', schedule, { signal: signal.signal })
      matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (event) => {
        if (event.matches)
          setPaused(true)
      }, { signal: signal.signal })
      resize()
      dialog.dataset.ready = 'true'
      if (label)
        label.textContent = '重播短片'
      revealControls()
      schedule()
    }
    catch {
      // If an asset is unavailable, leave the complete home page accessible.
      if (dialog.open && !signal.signal.aborted)
        dialog.close()
    }
  }

  dialog.onclose = () => {
    if (!dialog.open)
      finish()
  }
  dialog.onkeydown = (event) => {
    if (event.code === 'Space') {
      event.preventDefault()
      if (!event.repeat)
        setPaused(!paused)
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      time = Math.min(Number(slider.max), Math.max(0, time + (event.key === 'ArrowLeft' ? -1 : 1)))
      scene?.paint()
    }
  }
  pause.onclick = () => setPaused(!paused)
  canvas.onclick = () => setPaused(!paused)
  slider.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0)
      return
    seeking = true
    scene?.paint()
    schedule()
  }
  function release() {
    if (!seeking)
      return
    seeking = false
    schedule()
  }
  slider.oninput = () => {
    time = slider.valueAsNumber
    scene?.paint()
  }
  window.addEventListener('pagehide', () => {
    if (dialog.open) {
      dialog.close()
      finish()
    }
  })
  if (replay) {
    try {
      if (label && localStorage.getItem('walnut:wave-seen'))
        label.textContent = '重播短片'
    }
    catch { /* The first play is always available. */ }
    replay.hidden = false
    replay.onclick = play
  }
  if (dialog.open)
    play()
}
