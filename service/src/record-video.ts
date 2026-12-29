import { button, element, note } from './request'

// Only the video track is requested. The user can review or discard the
// recording as a local File before the same confirmation as a file upload.
export async function recordVideo(accept: (file: File) => void) {
  const panel = element<HTMLDialogElement>('recorder')
  if (panel.open)
    return
  const stream = element<HTMLVideoElement>('camera-feed')
  const action = button('take-action')
  const chunks: Blob[] = []
  let device: MediaStream | undefined
  let recorder: MediaRecorder | undefined
  let timer = 0
  let closed = false
  let keep = false

  function release() {
    clearInterval(timer)
    device?.getTracks().forEach(track => track.stop())
    stream.srcObject = null
    document.removeEventListener('visibilitychange', hide)
    window.removeEventListener('pagehide', close)
  }
  function close() {
    if (closed)
      return
    closed = true
    if (recorder?.state === 'recording')
      recorder.stop()
    release()
    panel.close()
  }
  function hide() {
    if (document.hidden)
      close()
  }
  function finish() {
    keep = true
    close()
  }

  action.disabled = true
  note('take-action', '开始录制')
  note('take-time')
  note('take-info', '正在启动摄像头…')
  panel.onclose = close
  panel.showModal()
  window.addEventListener('pagehide', close)
  document.addEventListener('visibilitychange', hide)
  try {
    device = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: 1280, max: 1920 },
        height: { ideal: 720, max: 1080 },
        frameRate: { ideal: 25, max: 30 },
      },
    })
    if (closed)
      return release()
    stream.srcObject = device
    const encoder = recorder = new MediaRecorder(device, { mimeType: 'video/mp4;codecs=avc1.42E01E', videoBitsPerSecond: 4500000 })
    encoder.ondataavailable = event => chunks.push(event.data)
    encoder.onstop = () => {
      if (keep && chunks.length && !element('desk').hidden)
        accept(new File(chunks, 'camera.mp4', { type: 'video/mp4' }))
      close()
    }
    encoder.onerror = () => {
      keep = false
      close()
      note('upload-warning', '录制中断，请选择本地视频。')
    }
    note('take-info', '仅录画面 · 最长 59 秒')
    action.disabled = false
    action.onclick = () => {
      if (encoder.state === 'recording')
        return finish()
      try {
        encoder.start()
      }
      catch {
        close()
        note('upload-warning', '此设备无法录制 MP4，请选择本地视频。')
        return
      }
      note('take-action', '结束并预览')
      note('take-info', '正在录制')
      action.disabled = true
      const start = performance.now()
      timer = window.setInterval(() => {
        const sec = (performance.now() - start) / 1000
        note('take-time', `00:${Math.floor(sec).toString().padStart(2, '0')}`)
        action.disabled = sec < 1.15
        if (sec >= 59)
          finish()
      }, 200)
    }
  }
  catch {
    if (!closed) {
      close()
      note('upload-warning', '无法使用摄像头，请检查权限或选择本地视频。')
    }
  }
}
