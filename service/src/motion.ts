import type { Channel, Pose, Take } from './pose'
import type { TrialEdits } from './samples'
import type { viewer } from './viewer'
import { trackFace } from './camera'
import { save } from './finishing'
import { calibratedPose, expressions, neutral } from './pose'
import { greeting, maxSeconds, poseAt, replay, takeRecorder, videoRecorder } from './recording'
import { button, element, note } from './request'

type Start = NonNullable<NonNullable<Awaited<ReturnType<typeof viewer>>>['perform']>

export function expressionsPanel(perform: Start, expanded: (open: boolean) => void, signal: AbortSignal, edits?: TrialEdits) {
  const panel = element('motion-panel')
  const open = button('open-pose')
  const camera = button('start-camera')
  const calibrate = button('calibrate')
  const intensity = element('intensity')
  const gain = intensity.querySelector('input')!
  const record = button('record-pose')
  const saveImage = button('save-pose')
  const shapes = button('shape-file')
  const portraits = button('open-portraits')
  const message = (text = '') => note('motion-message', text)
  const status = (text: string) => note('camera-status', text)
  const toggles = panel.querySelectorAll<HTMLButtonElement>('[data-sliders]')
  const presets = panel.querySelectorAll<HTMLButtonElement>('[data-emote]')
  const controls = Array.from(panel.querySelectorAll<HTMLInputElement>('[data-channel]'), slider => ({
    slider,
    channel: slider.dataset.channel as Channel,
    output: slider.nextElementSibling!,
    ratio: slider.max === '100' ? 100 : 1,
  }))
  let scene: ReturnType<Start> | undefined
  let tracking: AbortController | undefined
  let baseline = neutral
  let detected: Pose | undefined
  let pose = edits?.motion?.pose ?? { ...neutral }
  let presetName = edits?.motion ? '' : '自然'
  const options = element('take-options')
  const demo = button('demo-take')
  const play = button('play-take')
  const seek = element<HTMLInputElement>('take-progress')
  const time = element('take-time')
  const video = button('save-video')
  const animation = button('save-animation')
  let filming: ReturnType<typeof takeRecorder> | undefined
  let movie: ReturnType<typeof videoRecorder>
  let playing: (() => void) | undefined
  let take: Take = []
  let cursor = 0
  let example = false
  let clip: Blob | undefined
  const playLabel = play.querySelector('span')!

  function tab(index: number) {
    toggles.forEach((b, i) => b.setAttribute('aria-pressed', String(index === i)))
    panel.querySelectorAll<HTMLElement>('.pose-sliders').forEach((g, i) => g.hidden = i !== index)
  }
  toggles.forEach((b, i) => b.addEventListener('click', () => tab(i), { signal }))

  function apply(value: Pose, name = '') {
    pose = value
    presetName = name
    scene?.pose(value, !!tracking || !!playing)
    for (const preset of presets)
      preset.setAttribute('aria-pressed', String(name === preset.dataset.emote))
    for (const { channel, slider, output, ratio } of controls) {
      const n = Math.round(value[channel] * ratio)
      if (slider.valueAsNumber !== n)
        slider.valueAsNumber = n
      const label = n + (ratio === 1 ? '°' : '')
      if (output.textContent !== label)
        output.textContent = label
      slider.style.setProperty('--level', `${(n - Number(slider.min)) * 100 / (Number(slider.max) - Number(slider.min))}%`)
    }
  }
  function stopCamera(reason = '已关闭摄像头') {
    tracking?.abort()
    tracking = undefined
    detected = undefined
    baseline = neutral
    calibrate.hidden = intensity.hidden = true
    calibrate.textContent = '正脸校准'
    calibrate.setAttribute('aria-pressed', 'false')
    camera.setAttribute('aria-pressed', 'false')
    camera.querySelector('span')!.textContent = '开启摄像头跟随'
    status(reason)
    scene?.pose(pose, false)
  }
  function set(name: string) {
    stopReplay()
    if (tracking)
      stopCamera()
    apply({ ...neutral, ...expressions[name] }, name)
  }
  for (const preset of presets)
    preset.addEventListener('click', () => set(preset.dataset.emote!), { signal })
  for (const { slider, channel, ratio } of controls) {
    slider.addEventListener('input', () => {
      stopReplay()
      if (tracking)
        stopCamera()
      apply({ ...pose, [channel]: slider.valueAsNumber / ratio })
    }, { signal })
  }
  button('reset-pose').addEventListener('click', () => set('自然'), { signal })
  portraits.addEventListener('click', async () => {
    const current = scene
    if (!current || filming)
      return
    stopReplay()
    if (tracking)
      stopCamera()
    try {
      const { portraitSet } = await import('./portraits')
      if (current === scene && !filming)
        portraitSet((canvas, value) => current.portrait(canvas, value, pose), signal)
    }
    catch {
      message('未能打开表情包，请重试。')
    }
  }, { signal })
  button('close-pose').addEventListener('click', () => expanded(false), { signal })
  function follow(value?: Pose) {
    detected = value
    calibrate.disabled = !detected
    if (detected)
      apply(calibratedPose(detected, baseline, gain.valueAsNumber / 100))
  }
  calibrate.addEventListener('click', () => {
    if (!detected)
      return
    const on = baseline === neutral
    baseline = on ? detected : neutral
    calibrate.textContent = on ? '撤销校准' : '正脸校准'
    calibrate.setAttribute('aria-pressed', String(on))
    follow(detected)
  }, { signal })
  gain.addEventListener('input', () => {
    gain.nextElementSibling!.textContent = `${gain.value}%`
    follow(detected)
  }, { signal })
  camera.addEventListener('click', () => {
    stopReplay()
    if (tracking)
      return stopCamera('已保留当前表情 · 摄像头已关闭')
    if (!navigator.mediaDevices?.getUserMedia || !window.createImageBitmap || !window.Worker)
      return status('当前浏览器无法调用摄像头，可手动调整。')
    tracking = new AbortController()
    calibrate.disabled = true
    calibrate.hidden = intensity.hidden = false
    panel.querySelector('.motion-body')!.scrollTop = 0
    camera.setAttribute('aria-pressed', 'true')
    camera.querySelector('span')!.textContent = '停止跟随'
    status('正在加载本地跟随组件…')
    try {
      trackFace(tracking.signal, follow, status, stopCamera)
    }
    catch {
      stopCamera('无法启动跟随，可手动调整。')
    }
  }, { signal })

  saveImage.addEventListener('click', async () => {
    const current = scene
    if (!current)
      return
    stopReplay()
    try {
      const picture = await current.capture()
      if (current === scene)
        save(picture, 'OneCap-expression.png')
    }
    catch {
      message('未能保存画面，请重试。')
    }
  }, { signal })

  async function exportShape(motion: boolean) {
    const current = scene
    if (!current)
      return
    stopReplay()
    if (tracking)
      stopCamera('已定格当前表情 · 摄像头已关闭')
    shapes.disabled = animation.disabled = record.disabled = true
    message('正在准备 GLB…')
    try {
      const file = await current.expression(pose, motion ? take : undefined)
      if (current === scene) {
        save(file, motion ? 'OneCap-motion.glb' : 'OneCap-expression.glb')
        message(motion ? '已保存表情和头部动画' : '已保留当前姿态和 8 个面部形态键')
      }
    }
    catch {
      if (current === scene)
        message('GLB 导出失败，请重试。')
    }
    finally {
      if (current === scene)
        shapes.disabled = animation.disabled = record.disabled = false
    }
  }
  shapes.addEventListener('click', () => exportShape(false), { signal })
  animation.addEventListener('click', () => exportShape(true), { signal })
  video.addEventListener('click', () => {
    if (clip)
      save(clip, `OneCap.${clip.type.includes('mp4') ? 'mp4' : 'webm'}`)
  }, { signal })

  function position(t: number) {
    cursor = t
    const elapsed = t.toFixed(2)
    const duration = Number(seek.max)
    seek.value = String(t)
    seek.style.setProperty('--level', `${100 * t / duration}%`)
    seek.setAttribute('aria-valuetext', `${elapsed} 秒，共 ${duration.toFixed(2)} 秒`)
    time.textContent = `${elapsed} / ${duration.toFixed(2)} s`
    if (!playing)
      playLabel.textContent = t > 0 && t < duration ? '继续' : '回放'
  }

  function showTake(frames: Take, sample = false) {
    take = frames
    example = sample
    seek.max = String(take[take.length - 1].time)
    position(0)
    options.hidden = false
    play.title = sample ? '回放动作示范' : '回放录制'
    button('clear-take').setAttribute('aria-label', sample ? '关闭示范' : '清除录制')
  }

  function stopReplay() {
    if (!playing)
      return
    playing()
    playing = undefined
    play.setAttribute('aria-pressed', 'false')
    if (take.length)
      position(cursor)
    scene?.pose(pose, false)
  }
  function playTake() {
    if (playing)
      return stopReplay()
    if (tracking)
      stopCamera()
    play.setAttribute('aria-pressed', 'true')
    playLabel.textContent = '暂停'
    const start = cursor >= Number(seek.max) ? 0 : cursor
    playing = replay(take, start, (value, t) => {
      position(t)
      apply(value)
    }, stopReplay)
  }
  play.addEventListener('click', playTake, { signal })
  seek.addEventListener('pointerdown', stopReplay, { signal })
  seek.addEventListener('input', () => {
    const target = seek.valueAsNumber
    if (tracking)
      stopCamera()
    stopReplay()
    position(target)
    apply(poseAt(take, cursor))
  }, { signal })
  demo.addEventListener('click', () => {
    if (filming) {
      stopReplay()
      playing = replay(greeting(), 0, value => apply(value), stopReplay)
      return
    }
    showTake(greeting(), true)
    playTake()
  }, { signal })

  function clearTake() {
    stopReplay()
    clip = undefined
    video.hidden = true
    options.hidden = true
    take = []
    cursor = 0
    example = false
    playLabel.textContent = '回放'
    message()
  }
  button('clear-take').addEventListener('click', clearTake, { signal })

  function stopRecording(discard = false) {
    if (!filming)
      return
    stopReplay()
    const done = filming()
    const result = movie?.()
    movie = filming = undefined
    record.querySelector('span')!.textContent = '录制短片'
    record.setAttribute('aria-pressed', 'false')
    saveImage.disabled = shapes.disabled = portraits.disabled = false
    message()
    if (discard)
      return
    if (done[done.length - 1].time < 0.2)
      return message('录制时间太短，请重试。')
    showTake(done)
    void result?.then((blob) => {
      if (take === done && blob) {
        clip = blob
        video.hidden = false
      }
    })
  }

  record.addEventListener('click', () => {
    if (filming)
      return stopRecording()
    if (!scene)
      return
    const recordExample = example && !!playing
    clearTake()
    if (recordExample)
      apply(neutral)
    try {
      movie = videoRecorder(scene.canvas, scene.film)
    }
    catch {
      movie = undefined
    }
    saveImage.disabled = shapes.disabled = portraits.disabled = true
    record.setAttribute('aria-pressed', 'true')
    const label = record.querySelector('span')!
    filming = takeRecorder(() => pose, (n) => {
      label.textContent = `停止 ${n} s`
    }, stopRecording)
    if (recordExample)
      demo.click()
    message(`${movie ? '仅录模型 · 无声' : '仅录模型动作'} · 最长 ${maxSeconds} 秒`)
  }, { signal })

  function pause() {
    stopReplay()
    if (tracking)
      stopCamera()
    if (filming)
      stopRecording(signal.aborted)
  }
  function close() {
    if (!scene)
      return
    pause()
    panel.hidden = true
    scene.end()
    scene = undefined
    message()
  }
  open.hidden = false
  if (edits?.motion?.take.length) {
    const saved = edits.motion
    showTake(saved.take, saved.example)
    position(saved.cursor)
    clip = saved.clip
    video.hidden = !clip
  }
  if (edits)
    edits.motion = undefined
  open.addEventListener('click', () => {
    record.disabled = shapes.disabled = animation.disabled = false
    panel.hidden = false
    expanded(true)
    scene = perform()
    status('画面只在本机处理')
    tab(0)
    apply(pose, presetName)
    element('motion-panel').querySelector('.motion-body')!.scrollTop = 0
    camera.focus({ preventScroll: true })
  }, { signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden)
      pause()
  }, { signal })
  // Opening a sheet or a material hides the live model and camera switch.
  // Stop capture before either dialog takes over the viewer.
  for (const button of element('display').querySelectorAll('.sheet, .texture'))
    button.addEventListener('click', pause, { signal, capture: true })
  window.addEventListener('pagehide', pause, { signal })
  signal.addEventListener('abort', () => {
    close()
    if (edits)
      edits.motion = { take, cursor, example, pose, clip }
    clearTake()
    open.hidden = true
  }, { once: true })
  return close
}
