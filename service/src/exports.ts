import type { ExportFormat } from './deliverables'

export type { ExportFormat }
export type ExtraFiles = Partial<Record<'png' | 'blend' | 'fbx' | 'hdr', Blob>>
export interface MapFile { path: string, blob: Blob }

// A head can have millions of hair vertices. Keep conversion off the render
// thread and drop its entire working set on completion or when changing jobs.
async function prepare<T extends Blob | MapFile[]>(message: object, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted()
  const worker = new Worker(new URL('./exports.worker.ts', import.meta.url), { type: 'module' })
  const controller = new AbortController()
  try {
    return await new Promise<T>((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason), { signal: controller.signal })
      worker.onmessage = ({ data }) => typeof data === 'string' ? reject(new Error(data)) : resolve(data)
      worker.onerror = () => reject(new Error('导出失败，请下载原始 GLB。'))
      worker.postMessage(message)
    })
  }
  finally {
    controller.abort()
    worker.terminate()
  }
}

export function exportModel(glb: Blob, formats: ExportFormat[], stem = 'OneCap', signal?: AbortSignal, extras: ExtraFiles = {}) {
  return prepare<Blob>({ glb, formats, stem, ...extras }, signal)
}

export function previewMaps(glb: Blob, signal: AbortSignal) {
  return prepare<MapFile[]>({ glb, preview: true }, signal)
}
