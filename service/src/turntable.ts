import { button, element, note } from './request'

const rate = 24
const count = 8 * rate
export const faceSweep = 72

type Rig = (width: number, height: number) => {
  draw: (angle: number) => HTMLCanvasElement
  restore: () => void
}

// The encoder consumes a fixed number of frames, not a recording of the
// screen. Even if a strand-heavy frame takes > 1/24 s, no angles are lost.
async function encode(canvas: HTMLCanvasElement, rig: Rig, background: string | undefined, faceOnly: boolean, stop: AbortSignal) {
  const { Output, BufferTarget, Mp4OutputFormat, WebMOutputFormat, CanvasSource, getFirstEncodableVideoCodec, QUALITY_HIGH } = await import('mediabunny')
  const { width, height } = canvas
  // Negotiate playback before opening the encoder, including on WebKit
  // builds whose media pipeline initializes on the first playback query.
  const player = element<HTMLVideoElement>('movie-preview')
  const types = { avc: 'video/mp4; codecs="avc1.640028"', vp9: 'video/webm; codecs="vp9"', vp8: 'video/webm; codecs="vp8"' }
  const playable = (['avc', 'vp9', 'vp8'] as const).filter(codec => player.canPlayType(types[codec]))
  const codec = await getFirstEncodableVideoCodec(playable, { width, height, frameRate: rate })
  stop.throwIfAborted()
  if (!codec)
    return
  const mp4 = codec === 'avc'
  const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target: new BufferTarget() })
  const source = new CanvasSource(canvas, { codec, quality: QUALITY_HIGH, keyFrameInterval: 1 })
  output.addVideoTrack(source, { frameRate: rate })
  const ctx = canvas.getContext('2d', { alpha: false })!
  const backdrop = ctx.createRadialGradient(width / 2, height * 0.38, 0, width / 2, height / 2, height * 0.74)
  backdrop.addColorStop(0, '#394455')
  backdrop.addColorStop(1, '#1b2330')
  ctx.fillStyle = background === 'mist' ? '#f0f0ed' : background === 'black' ? '#050607' : backdrop
  const progress = element<HTMLProgressElement>('movie-progress')
  progress.max = count
  try {
    await output.start()
    stop.throwIfAborted()
    const camera = rig(width, height)
    try {
      for (let i = 0; i < count; i++) {
        stop.throwIfAborted()
        ctx.fillRect(0, 0, width, height)
        const yaw = faceOnly ? faceSweep * Math.sin(i * 2 * Math.PI / count) : i * 360 / count
        ctx.drawImage(camera.draw(yaw), 0, 0)
        await source.add(i / rate, 1 / rate)
        stop.throwIfAborted()
        progress.value = i + 1
        if (i % 4 === 0)
          note('movie-status', `本机渲染 · ${Math.floor(100 * i / count)}%`)
      }
    }
    finally {
      camera.restore()
    }
    note('movie-status', '正在打包视频…')
    source.close()
    await output.finalize()
    const format = mp4 ? 'mp4' : 'webm'
    return { format, blob: new Blob([output.target.buffer!], { type: `video/${format}` }) }
  }
  finally {
    if (output.state === 'started')
      await output.cancel()
  }
}

export async function turntable(rig: Rig, project: string, body: boolean, background: string | undefined, signal: AbortSignal) {
  const modal = element<HTMLDialogElement>('movie')
  const preview = element<HTMLVideoElement>('movie-preview')
  const canvas = element<HTMLCanvasElement>('movie-render')
  const progress = element<HTMLProgressElement>('movie-progress')
  const save = element<HTMLAnchorElement>('movie-save')
  const cancel = button('movie-cancel')
  const control = new AbortController()
  const close = () => {
    control.abort()
    modal.close()
  }
  signal.addEventListener('abort', close, { once: true })
  modal.onclose = () => {
    control.abort()
    signal.removeEventListener('abort', close)
    preview.pause()
    if (preview.src)
      URL.revokeObjectURL(preview.src)
    preview.removeAttribute('src')
    save.removeAttribute('href')
    preview.load()
    canvas.width = canvas.height = 1
  }

  canvas.width = 1080
  canvas.height = body ? 1350 : 1080
  preview.hidden = save.hidden = true
  cancel.hidden = progress.hidden = canvas.hidden = false
  progress.value = 0
  note('movie-status', '准备本机渲染…')
  modal.showModal()
  try {
    const faceOnly = project === 'SwiftCap'
    const result = await encode(canvas, rig, background, faceOnly, control.signal)
    if (!modal.open || control.signal.aborted)
      return
    if (!result) {
      note('movie-status', '此浏览器不支持视频编码，可保存四视图。')
      return
    }
    const { format, blob } = result
    preview.src = save.href = URL.createObjectURL(blob)
    save.download = `${project}-${faceOnly ? 'views' : '360'}.${format}`
    save.textContent = `保存 ${format.toUpperCase()}`
    save.hidden = preview.hidden = false
    note('movie-status', `${canvas.width} × ${canvas.height} · 8 秒`)
    void preview.play().catch(() => {})
  }
  catch {
    if (!control.signal.aborted)
      note('movie-status', '视频未完成，请关闭后重试。')
  }
  finally {
    progress.hidden = cancel.hidden = canvas.hidden = true
  }
}
