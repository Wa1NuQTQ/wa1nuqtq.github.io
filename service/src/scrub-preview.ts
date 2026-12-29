import { element } from './request'

// Only hover needs another decoder. While dragging, the main player already
// shows the requested frame. Local clips and results reuse the existing blob.
export function scrubPreview(clip: HTMLVideoElement, slider: HTMLInputElement, signal: AbortSignal) {
  const panel = element('gaze-peek')
  const label = panel.querySelector('time')!
  const image = panel.querySelector('canvas')!
  let decoder: HTMLVideoElement | undefined
  let hover = -1
  let requested = -1
  let release: number | undefined
  let pointer: number | undefined
  let resume = false

  function cue() {
    if (!decoder || decoder.seeking || !decoder.videoWidth || hover < 0)
      return
    // Media time can be rounded to frames. Only seek when the desired time
    // changes, even when the last decoded frame is slightly earlier.
    if (Math.abs(requested - hover) >= 0.01) {
      requested = hover
      decoder.currentTime = hover
      return
    }
    if (decoder.readyState < 2)
      return
    const scale = Math.min(320 / decoder.videoWidth, 196 / decoder.videoHeight)
    image.width = Math.round(decoder.videoWidth * scale)
    image.height = Math.round(decoder.videoHeight * scale)
    image.getContext('2d')?.drawImage(decoder, 0, 0, image.width, image.height)
    image.hidden = false
  }

  function show(ratio: number, preview: boolean) {
    window.clearTimeout(release)
    const time = Math.min(1, Math.max(0, ratio)) * clip.duration
    const cs = Math.round(time * 100)
    label.textContent = `${Math.floor(cs / 6000)}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`
    // Keep the pointer over the active part of the track, inside its thumb.
    const inset = slider.clientWidth > 16 ? 8 : 0
    panel.style.left = `${inset + (slider.clientWidth - 2 * inset) * (time / clip.duration)}px`
    panel.hidden = false
    if (!preview) {
      image.hidden = true
      hover = -1
      return
    }
    hover = Math.min(time, Math.max(0, clip.duration - 0.01))
    if (!decoder) {
      decoder = document.createElement('video')
      decoder.muted = decoder.playsInline = true
      decoder.onloadedmetadata = decoder.onloadeddata = decoder.onseeked = cue
      decoder.src = clip.currentSrc || clip.src
    }
    cue()
  }
  function hide() {
    hover = -1
    panel.hidden = image.hidden = true
    window.clearTimeout(release)
    if (decoder)
      release = window.setTimeout(dispose, 12000)
  }
  function valid() {
    return !slider.disabled && Number.isFinite(clip.duration) && clip.duration > 0
  }
  function drag() {
    if (valid() && pointer !== undefined)
      show(slider.valueAsNumber / clip.duration, false)
  }
  slider.addEventListener('pointermove', (event) => {
    if (!valid() || pointer !== undefined || event.pointerType === 'touch')
      return
    const rect = slider.getBoundingClientRect()
    show((event.clientX - rect.left - 8) / Math.max(1, rect.width - 16), true)
  }, { signal })
  slider.addEventListener('pointerleave', () => {
    if (pointer === undefined)
      hide()
  }, { signal })
  slider.addEventListener('pointerdown', (event) => {
    if (!valid() || !event.isPrimary || event.button)
      return
    pointer = event.pointerId
    resume = !clip.paused
    clip.pause()
    drag()
  }, { signal })
  slider.addEventListener('input', drag, { signal })
  function end(event: PointerEvent) {
    if (event.pointerId !== pointer)
      return
    pointer = undefined
    hide()
    if (resume && !document.hidden)
      void clip.play().catch(() => {})
    resume = false
  }
  window.addEventListener('pointerup', end, { signal })
  window.addEventListener('pointercancel', end, { signal })
  window.addEventListener('blur', () => {
    pointer = undefined
    resume = false
    hide()
  }, { signal })
  function dispose() {
    window.clearTimeout(release)
    pointer = undefined
    resume = false
    hover = requested = -1
    panel.hidden = image.hidden = true
    if (decoder) {
      decoder.onloadedmetadata = decoder.onloadeddata = decoder.onseeked = null
      decoder.removeAttribute('src')
      decoder.load()
      decoder = undefined
    }
    image.width = image.height = 1
  }
  clip.addEventListener('emptied', dispose, { signal })
  signal.addEventListener('abort', dispose, { once: true })
}
