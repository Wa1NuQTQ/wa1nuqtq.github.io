// The page never runs WebAssembly. Browsers without worker WebGL get
// the same detector in a private same-origin document, with a single
// MessagePort for images. The helper has no camera permission of its own.
export function faceDetector(mode: 'photo' | 'video') {
  const worker = new Worker(new URL('./tracking.worker.ts', import.meta.url), { type: 'module' })
  const { port1: port, port2: input } = new MessageChannel()
  const fail = () => port.dispatchEvent(new MessageEvent('message', { data: { error: true } }))
  let frame: HTMLIFrameElement | undefined
  worker.onerror = (error) => {
    error.preventDefault()
    fail()
  }
  worker.onmessage = ({ data }) => {
    if (!data.frame) {
      worker.postMessage(mode, [input])
      return
    }
    worker.terminate()
    frame = document.createElement('iframe')
    frame.hidden = true
    frame.title = '本地人脸对齐'
    frame.src = data.frame
    frame.onerror = fail
    frame.onload = () => {
      const doc = frame?.contentDocument
      if (!doc)
        return fail()
      doc.dispatchEvent(new CustomEvent('start-detector', { detail: { port: input, mode } }))
    }
    document.body.append(frame)
  }
  function close() {
    worker.onmessage = worker.onerror = null
    worker.terminate()
    frame?.remove()
    frame = undefined
    port.close()
    input.close()
  }
  return { port, close }
}
