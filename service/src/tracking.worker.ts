import { FaceLandmarker } from '@mediapipe/tasks-vision'
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import modelAssetPath from './media/face_landmarker.task?url'
import { faceGaps } from './pose'

// There is never more than one frame in flight. Drop the pixels as soon as
// inference finishes, returning only expression scores and head rotation.
let detector: FaceLandmarker
let photo = false
globalThis.onmessage = async ({ data }: MessageEvent<ImageBitmap | 'photo' | null>) => {
  try {
    if (!data || data === 'photo') {
      photo = data === 'photo'
      detector = await FaceLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
        baseOptions: { modelAssetPath },
        runningMode: photo ? 'IMAGE' : 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: !photo,
        outputFacialTransformationMatrixes: !photo,
      })
      globalThis.postMessage({ ready: true })
      return
    }
    if (photo) {
      const points = detector.detect(data).faceLandmarks[0]
      // Midpoints of the eye corners are independent of the gaze.
      const eyes = points && [[33, 133], [362, 263]].map(([a, b]) => ({
        x: (points[a].x + points[b].x) / 2,
        y: (points[a].y + points[b].y) / 2,
      }))
      globalThis.postMessage({ eyes })
      return
    }
    const result = detector.detectForVideo(data, performance.now())
    const scores = result.faceBlendshapes[0]?.categories
    const matrix = result.facialTransformationMatrixes[0]?.data
    const face = result.faceLandmarks[0]
    globalThis.postMessage(scores && matrix && face
      ? { scores: Object.fromEntries(scores.map(c => [c.categoryName, c.score])), matrix, gaps: faceGaps(face, data.width, data.height) }
      : {})
  }
  catch {
    globalThis.postMessage({ error: true })
  }
  finally {
    if (data && data !== 'photo')
      data.close()
  }
}
