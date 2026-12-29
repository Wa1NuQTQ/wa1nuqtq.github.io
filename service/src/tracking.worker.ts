import { FaceLandmarker } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import { faceMarks } from './face-fit'
import modelAssetPath from './media/face_landmarker.task?url'
import { faceGaps } from './pose'

// Some WebKit builds expose OffscreenCanvas but only enable its 2D
// context in workers. Test before downloading the model and reuse the GL.
const embedded = typeof document !== 'undefined'
const canvas: HTMLCanvasElement | OffscreenCanvas | undefined = embedded
  ? document.createElement('canvas')
  : typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(2, 2) : undefined
if (embedded) {
  // Only the owning, same-origin page can address this document. It
  // passes one port directly, without a window-wide message listener.
  document.addEventListener('start-detector', (event) => {
    const { port, mode } = (event as CustomEvent).detail
    void start(port, mode)
  }, { once: true })
}
else {
  globalThis.onmessage = ({ data, ports }: MessageEvent) => start(ports[0], data)
  const frame = canvas?.getContext('webgl2') ? null : location.pathname.replace(/\.js$/, '.html')
  globalThis.postMessage({ frame })
}

async function start(port: MessagePort, mode: 'photo' | 'video') {
  const photo = mode === 'photo'
  try {
    // The vision loader is an ES module even in the document fallback.
    if (embedded)
      await import(/* @vite-ignore */ wasmLoaderPath)
    const detector = await FaceLandmarker.createFromOptions({ wasmLoaderPath: embedded ? '' : wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetPath },
      runningMode: photo ? 'IMAGE' : 'VIDEO',
      canvas,
      numFaces: 1,
      outputFaceBlendshapes: !photo,
      outputFacialTransformationMatrixes: true,
    })
    port.onmessage = ({ data }: MessageEvent<ImageBitmap>) => detect(detector, port, photo, data)
    port.postMessage({ ready: true })
  }
  catch {
    port.postMessage({ error: true })
  }
}

// There is only one frame in flight. Drop the pixels immediately after use.
function detect(detector: FaceLandmarker, port: MessagePort, photo: boolean, data: ImageBitmap) {
  try {
    if (photo) {
      const result = detector.detect(data)
      const points = result.faceLandmarks[0]
      // Midpoints of the eye corners are independent of the gaze.
      const eyes = points && [[33, 133], [362, 263]].map(([a, b]) => ({
        x: (points[a].x + points[b].x) / 2,
        y: (points[a].y + points[b].y) / 2,
      }))
      const anchors = points && faceMarks.map(([i]) => ({ x: points[i].x, y: points[i].y }))
      port.postMessage({ eyes, anchors, matrix: result.facialTransformationMatrixes[0]?.data, aspect: data.width / data.height })
      return
    }
    const result = detector.detectForVideo(data, performance.now())
    const scores = result.faceBlendshapes[0]?.categories
    const matrix = result.facialTransformationMatrixes[0]?.data
    const face = result.faceLandmarks[0]
    port.postMessage(scores && matrix && face
      ? { scores: Object.fromEntries(scores.map(c => [c.categoryName, c.score])), matrix, gaps: faceGaps(face, data.width, data.height) }
      : {})
  }
  catch {
    port.postMessage({ error: true })
  }
  finally {
    data.close()
  }
}
