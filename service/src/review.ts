import { gazeZoom } from './gaze-zoom'
import { button, element, input, note } from './request'

function clock(value: number) {
  const t = Math.floor(value || 0)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

export function gazePlayer(clip: HTMLVideoElement, kind: 'input' | 'example' | 'result', signal: AbortSignal) {
  const example = kind === 'example'
  const original = kind === 'input'
  const title = original ? '待提交的原视频' : '双眼视线估计'
  const playbackError = original ? '此浏览器无法预览，提交后会检查视频格式。' : '浏览器无法播放这段视频，请下载后查看。'
  const panel = element('gaze-player')
  const play = button('gaze-play')
  const timeline = input('gaze-timeline')
  const speed = element<HTMLSelectElement>('gaze-speed')
  const credit = element<HTMLDialogElement>('credit-info')
  const display = element('display')
  const center = document.createElement('button')
  center.type = 'button'
  center.className = 'play-overlay'
  center.append(play.querySelector('.icon-play')!.cloneNode(true))
  center.setAttribute('aria-label', original ? '播放原视频' : '播放视线视频')
  // Keep the eye region unobstructed at every gaze angle, including on phones.
  panel.querySelector('.gaze-controls')!.append(button('expand-result'))
  panel.hidden = false
  panel.querySelector<HTMLElement>('.sample-source')!.hidden = original
  button('source-credit').hidden = !example
  button('source-credit').onclick = () => credit.showModal()
  if (example)
    clip.poster = panel.dataset.poster!
  if (original)
    clip.id = 'clip'
  clip.playsInline = true
  clip.muted = true
  clip.tabIndex = 0
  clip.onerror = () => {
    if (!signal.aborted)
      note('view-hint', playbackError)
  }
  clip.preload = 'metadata'
  clip.setAttribute('aria-label', `${title}，空格播放或暂停，左右方向键微调进度`)
  clip.setAttribute('aria-keyshortcuts', 'Space ArrowLeft ArrowRight')
  display.replaceChildren(clip, center)
  gazeZoom(clip, signal)
  display.classList.toggle('sample-video', example)
  speed.value = '1'
  timeline.disabled = true
  note('gaze-duration', '0:00')
  note('gaze-elapsed', '0:00')
  timeline.value = '0'
  timeline.style.setProperty('--played', '0%')
  timeline.removeAttribute('aria-valuetext')
  let videoFrame = 0
  let elapsed = ''
  let duration = ''
  function state() {
    center.hidden = !clip.paused || (!!clip.currentTime && !clip.ended)
    panel.classList.toggle('playing', !clip.paused)
    play.setAttribute('aria-label', clip.paused ? '播放' : '暂停')
  }
  function position() {
    const total = clip.duration
    if (Number.isFinite(total) && total > 0) {
      timeline.disabled = false
      timeline.max = String(total)
      timeline.value = String(clip.currentTime)
      timeline.style.setProperty('--played', `${100 * clip.currentTime / total}%`)
      const current = clock(clip.currentTime)
      const end = clock(total)
      if (current !== elapsed || end !== duration) {
        elapsed = current
        duration = end
        note('gaze-duration', end)
        note('gaze-elapsed', current)
        timeline.setAttribute('aria-valuetext', `${current} / ${end}`)
      }
    }
    cancelAnimationFrame(videoFrame)
    if (!clip.paused)
      videoFrame = requestAnimationFrame(position)
  }
  function toggle() {
    if (clip.paused) {
      void clip.play().catch(() => {
        if (!signal.aborted && clip.error)
          note('view-hint', playbackError)
      })
    }
    else {
      clip.pause()
    }
  }
  play.onclick = clip.onclick = center.onclick = toggle
  clip.onkeydown = (event) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      toggle()
    }
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && Number.isFinite(clip.duration)) {
      event.preventDefault()
      clip.pause()
      clip.currentTime = Math.max(0, Math.min(clip.duration, clip.currentTime + (event.key === 'ArrowLeft' ? -0.1 : 0.1)))
    }
  }
  clip.onplay = clip.onpause = clip.onended = () => {
    state()
    position()
  }
  clip.onloadedmetadata = () => {
    display.classList.toggle('portrait-video', clip.videoHeight > clip.videoWidth)
    position()
  }
  clip.ondurationchange = position
  clip.onseeked = () => {
    state()
    position()
  }
  timeline.oninput = () => {
    clip.currentTime = timeline.valueAsNumber
    position()
  }
  speed.onchange = () => {
    clip.playbackRate = Number(speed.value)
  }
  state()
  position()

  document.addEventListener('visibilitychange', () => {
    if (document.hidden)
      clip.pause()
  }, { signal })
  signal.addEventListener('abort', () => {
    clip.pause()
    cancelAnimationFrame(videoFrame)
    clip.onerror = clip.onplay = clip.onpause = clip.onended = clip.onseeked = null
    clip.onloadedmetadata = clip.ondurationchange = null
    play.onclick = timeline.oninput = speed.onchange = null
    display.classList.remove('sample-video', 'portrait-video')
    credit.close()
    panel.hidden = true
    clip.removeAttribute('src')
    clip.load()
  }, { once: true })
}
