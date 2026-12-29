import type { FacePhoto } from './face-fit'
import { faceDetector } from './detector.ts'
import { similarity } from './face-fit.ts'

export interface Point { x: number, y: number }

// OneCap uses the eye centres. On the SwiftCap surface more landmarks are
// available to keep side views stable even when the eyes almost overlap.
export function matchPhoto(photo: Point[], projected: Point[], width: number, height: number, naturalWidth: number, naturalHeight: number) {
  const fit = Math.min(width / naturalWidth, height / naturalHeight)
  const points = photo.map(p => ({
    x: width / 2 + (p.x - 0.5) * naturalWidth * fit,
    y: height / 2 + (p.y - 0.5) * naturalHeight * fit,
  }))
  const match = similarity(points, projected)
  if (!match || match.error > 0.04)
    return
  const [a, b] = match.matrix
  if (Math.abs(a) < 0.08 || Math.hypot(a, b) > 12)
    return
  return match.matrix
}

// Reuse a single detector while comparing a set of photos. It owns no
// camera stream. Cancelling an in-flight read also cancels its worker.
export function photoReader() {
  let worker: ReturnType<typeof faceDetector> | undefined
  function close() {
    worker?.close()
    worker = undefined
  }
  async function locate(image: HTMLImageElement, signal: AbortSignal) {
    await image.decode()
    if (signal.aborted)
      return
    const ready = !!worker
    const current = worker ??= faceDetector('photo')
    let stop: () => void
    let timeout = 0
    try {
      return await new Promise<FacePhoto | undefined>((resolve) => {
        stop = () => {
          if (worker === current)
            close()
          resolve(undefined)
        }
        signal.addEventListener('abort', stop, { once: true })
        timeout = window.setTimeout(stop, 45000)
        async function send() {
          const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight))
          try {
            const bitmap = await createImageBitmap(image, {
              resizeWidth: Math.round(image.naturalWidth * scale),
              resizeHeight: Math.round(image.naturalHeight * scale),
            })
            if (worker !== current || signal.aborted)
              bitmap.close()
            else
              current.port.postMessage(bitmap, [bitmap])
          }
          catch {
            stop()
          }
        }
        current.port.onmessage = ({ data }) => {
          if (data.ready)
            void send()
          else if (data.error)
            stop()
          else
            resolve(data.eyes ? data : undefined)
        }
        if (ready)
          void send()
      })
    }
    finally {
      clearTimeout(timeout)
      signal.removeEventListener('abort', stop!)
      current.port.onmessage = null
    }
  }
  return { locate, close }
}
