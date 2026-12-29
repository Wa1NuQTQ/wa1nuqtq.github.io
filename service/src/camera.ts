import type { Detection, Pose } from './pose'
import { channels, trackedPose } from './pose'
import { element } from './request'

// Detection runs on-device. A frame is requested only once the preceding
// inference is complete. No video, landmarks or coefficients leave this tab.
export function trackFace(signal: AbortSignal, update: (pose?: Pose) => void, status: (message: string) => void, fail: (message: string) => void) {
  const video = element<HTMLVideoElement>('camera-feed')
  const worker = new Worker(new URL('./tracking.worker.ts', import.meta.url), { type: 'module' })
  let stream: MediaStream | undefined
  let ready = false
  let playing = false
  let frame = 0
  let last = 0
  let previous: Pose | undefined
  let visible: boolean | undefined
  let busy = false
  const invalid = () => fail('跟随组件未能加载，可重试或手动调整。')
  const timeout = window.setTimeout(invalid, 60000)
  signal.addEventListener('abort', () => {
    clearTimeout(timeout)
    cancelAnimationFrame(frame)
    worker.terminate()
    for (const track of stream?.getTracks() ?? [])
      track.stop()
    video.pause()
    video.srcObject = null
  }, { once: true })

  async function next(now: number) {
    if (signal.aborted || busy)
      return
    if (now - last < 32 || video.readyState < 2) {
      frame = requestAnimationFrame(next)
      return
    }
    busy = true
    last = now
    try {
      const bitmap = await createImageBitmap(video)
      if (signal.aborted)
        bitmap.close()
      else
        worker.postMessage(bitmap, [bitmap])
    }
    catch {
      if (!signal.aborted)
        fail('无法读取摄像头画面。')
    }
  }
  function start() {
    if (ready && playing && !signal.aborted) {
      status('正在寻找人脸…')
      frame = requestAnimationFrame(next)
    }
  }
  worker.onerror = (event) => {
    event.preventDefault()
    invalid()
  }
  worker.onmessage = ({ data }: MessageEvent<Detection & { ready?: boolean, error?: boolean }>) => {
    if (signal.aborted)
      return
    if (data.error)
      return invalid()
    if (data.ready) {
      clearTimeout(timeout)
      ready = true
      if (!stream)
        status('请允许浏览器使用摄像头')
      start()
      return
    }
    busy = false
    const face = !!data.matrix
    if (visible !== face) {
      status(face ? '跟随中 · 仅本机处理' : '请面向镜头，保持面部在画面内')
      visible = face
    }
    if (face) {
      const pose = trackedPose(data)
      if (previous) {
        for (const key of channels) {
          const speed = key.startsWith('blink') ? 0.86 : 0.53
          pose[key] = previous[key] + (pose[key] - previous[key]) * speed
        }
      }
      update(pose)
      previous = pose
    }
    else {
      if (previous)
        update()
      previous = undefined
    }
    frame = requestAnimationFrame(next)
  }
  worker.postMessage(null)
  void navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
    audio: false,
  }).then(async (device) => {
    // A browser permission prompt can outlive the panel which opened it.
    if (signal.aborted) {
      device.getTracks().forEach(t => t.stop())
      return
    }
    device.getVideoTracks()[0].addEventListener('ended', () => fail('摄像头已断开。'), { signal })
    stream = device
    video.srcObject = device
    await video.play()
    playing = true
    start()
  }).catch((error) => {
    if (!signal.aborted) {
      const message = error.name === 'NotAllowedError'
        ? '未开启摄像头权限，仍可手动调整。'
        : error.name === 'NotFoundError' ? '未找到摄像头，仍可手动调整。' : '摄像头无法使用，请检查是否被占用。'
      fail(message)
    }
  })
}
