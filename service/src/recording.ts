import type { Pose, Take } from './pose'
import { channels, neutral } from './pose.ts'

export const maxSeconds = 15

// Use a separate render surface for the silent video. Never call
// captureStream on the camera video element or on the browser tab.
export function videoRecorder(canvas: HTMLCanvasElement, film: (ctx?: CanvasRenderingContext2D) => void) {
  if (!window.MediaRecorder?.isTypeSupported || !HTMLCanvasElement.prototype.captureStream)
    return
  const format = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type))
  if (!format)
    return
  const output = document.createElement('canvas')
  const scale = Math.min(1, 1280 / Math.max(canvas.width, canvas.height))
  output.width = 2 * Math.round(canvas.width * scale / 2)
  output.height = 2 * Math.round(canvas.height * scale / 2)
  const ctx = output.getContext('2d', { alpha: false })!
  const stream = output.captureStream(24)
  const stopTracks = () => stream.getTracks().forEach(track => track.stop())
  try {
    const recorder = new MediaRecorder(stream, { mimeType: format, videoBitsPerSecond: 4800000 })
    const chunks: Blob[] = []
    const result = new Promise<Blob | undefined>((resolve) => {
      recorder.ondataavailable = e => e.data.size && chunks.push(e.data)
      recorder.onstop = () => resolve(chunks.length ? new Blob(chunks, { type: format }) : undefined)
      recorder.onerror = () => {
        stopTracks()
        film()
        resolve(undefined)
      }
    })
    recorder.start()
    film(ctx)
    return () => {
      film()
      if (recorder.state !== 'inactive')
        recorder.stop()
      stopTracks()
      return result
    }
  }
  catch {
    stopTracks()
  }
}

export function takeRecorder(current: () => Pose, elapsed: (n: number) => void, end: () => void) {
  const start = performance.now()
  const take: Take = [{ time: 0, pose: current() }]
  function sample() {
    const time = Math.min(maxSeconds, (performance.now() - start) / 1000)
    if (time - take[take.length - 1].time >= 0.001)
      take.push({ time, pose: current() })
    return time
  }
  elapsed(0)
  const tick = window.setInterval(() => {
    const t = sample()
    if (Math.floor(t) !== Math.floor(take[take.length - 2]?.time ?? 0))
      elapsed(Math.floor(t))
    if (t >= maxSeconds)
      end()
  }, 1000 / 30)
  return () => {
    clearInterval(tick)
    sample()
    return take
  }
}

// Let the eyes lead each glance and settle before the head. Keeping this
// take in the same units as a recording makes the example editable.
export function greeting(): Take {
  return Array.from({ length: 181 }, (_, index) => {
    const time = index / 30
    function ease(a: number, b: number) {
      const u = Math.min(1, Math.max(0, (time - a) / (b - a)))
      return u * u * (3 - 2 * u)
    }
    const move = (a: number, b: number, c: number, d: number) => ease(a, b) - ease(c, d)
    const glance = move(0.42, 1.16, 1.47, 2.38)
    const tilt = move(1.88, 2.82, 3.4, 4.38)
    const smile = move(1.59, 2.68, 4.47, 5.95)
    const nod = move(3.7, 4.05, 4.09, 4.57)
    const blink = move(0.31, 0.4, 0.42, 0.56) + move(3.81, 3.9, 3.93, 4.08) + move(5.13, 5.2, 5.23, 5.4)
    const pose = {
      ...neutral,
      yaw: 21 * glance - 9 * tilt + 4 * move(4.08, 4.8, 5.02, 5.9),
      tilt: -3 * glance + 7 * tilt,
      pitch: 3.5 * glance - 8 * nod + 2 * move(4.27, 4.67, 4.86, 5.6),
      gazeX: 0.56 * move(0.24, 0.37, 0.64, 1.12) - 0.65 * move(1.31, 1.5, 1.65, 2.3) + 0.33 * tilt,
      gazeY: 0.16 * move(0.25, 0.39, 0.77, 1.12) - 0.14 * glance + 0.28 * nod,
      brows: 0.57 * move(0.59, 0.98, 1.36, 1.92) + 0.16 * smile - 0.22 * nod,
      jaw: 0.15 * move(0.78, 1.11, 1.37, 1.83) + 0.1 * move(1.86, 2.23, 2.47, 2.87),
      smile: 0.82 * smile,
      blinkL: Math.max(blink, move(2.69, 2.83, 3.08, 3.29), 0.12 * smile),
      blinkR: Math.max(blink, 0.1 * smile),
    }
    return { time, pose }
  })
}

export function poseAt(take: Take, time: number) {
  const i = take.findIndex(key => key.time >= time)
  if (i < 0)
    return take[take.length - 1].pose
  if (i === 0 || take[i].time === time)
    return take[i].pose
  const a = take[i - 1]
  const b = take[i]
  const ratio = (time - a.time) / (b.time - a.time)
  const next = { ...a.pose }
  for (const key of channels)
    next[key] += (b.pose[key] - a.pose[key]) * ratio
  return next
}

export function replay(take: Take, from: number, apply: (p: Pose, t: number) => void, end: () => void) {
  const duration = take[take.length - 1].time
  const start = performance.now() - from * 1000
  let frame = requestAnimationFrame(play)
  function play(now: number) {
    const t = Math.min(duration, Math.max(0, (now - start) / 1000))
    apply(poseAt(take, t), t)
    if (t === duration)
      end()
    else
      frame = requestAnimationFrame(play)
  }
  return () => cancelAnimationFrame(frame)
}
