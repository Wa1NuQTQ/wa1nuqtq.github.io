export interface Point { x: number, y: number }

// Two points fix translation, rotation and uniform scale. The original
// picture stays untouched, including its aspect ratio.
export function matchEyes(photo: Point[], projected: Point[], width: number, height: number, naturalWidth: number, naturalHeight: number) {
  const fit = Math.min(width / naturalWidth, height / naturalHeight)
  const [l, r] = photo.map(p => ({
    x: width / 2 + (p.x - 0.5) * naturalWidth * fit,
    y: height / 2 + (p.y - 0.5) * naturalHeight * fit,
  }))
  const [left, right] = projected
  const dx = r.x - l.x
  const dy = r.y - l.y
  const dx2 = right.x - left.x
  const dy2 = right.y - left.y
  const length = dx * dx + dy * dy
  if (length < 4)
    return
  const a = (dx * dx2 + dy * dy2) / length
  const b = (dx * dy2 - dy * dx2) / length
  if (Math.abs(a) < 0.08 || Math.hypot(a, b) > 12)
    return
  return [a, b, -b, a, left.x - l.x * a + l.y * b, left.y - l.x * b - l.y * a]
}

// Same local detector as the camera, but a still photo never requests
// video permission. The worker is released after this single frame.
export async function locateEyes(image: HTMLImageElement, signal: AbortSignal) {
  await image.decode()
  if (signal.aborted)
    return
  const worker = new Worker(new URL('./tracking.worker.ts', import.meta.url), { type: 'module' })
  let timeout = 0
  try {
    return await new Promise<Point[] | undefined>((resolve) => {
      const stop = () => resolve(undefined)
      signal.addEventListener('abort', stop, { once: true })
      timeout = window.setTimeout(stop, 45000)
      worker.onerror = stop
      worker.onmessage = async ({ data }) => {
        if (!data.ready)
          return resolve(data.eyes)
        const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight))
        try {
          const bitmap = await createImageBitmap(image, {
            resizeWidth: Math.round(image.naturalWidth * scale),
            resizeHeight: Math.round(image.naturalHeight * scale),
          })
          if (signal.aborted)
            bitmap.close()
          else
            worker.postMessage(bitmap, [bitmap])
        }
        catch {
          stop()
        }
      }
      worker.postMessage('photo')
    })
  }
  finally {
    clearTimeout(timeout)
    worker.terminate()
  }
}
