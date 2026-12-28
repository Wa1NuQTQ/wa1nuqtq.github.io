import type { ExportFormat } from './deliverables'

export type { ExportFormat }
export type ExtraFiles = Partial<Record<'png' | 'blend' | 'fbx', Blob>>

// A head can have millions of hair vertices. Keep conversion off the render
// thread and drop its entire working set on completion or when changing jobs.
export async function exportModel(glb: Blob, formats: ExportFormat[], stem = 'OneCap', signal?: AbortSignal, extras: ExtraFiles = {}): Promise<Blob> {
  signal?.throwIfAborted()
  const worker = new Worker(new URL('./exports.worker.ts', import.meta.url), { type: 'module' })
  const controller = new AbortController()
  try {
    return await new Promise<Blob>((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason), { signal: controller.signal })
      worker.onmessage = ({ data }) => data instanceof Blob ? resolve(data) : reject(new Error(data))
      worker.onerror = () => reject(new Error('导出失败，请下载原始 GLB。'))
      worker.postMessage({ glb, formats, stem, ...extras })
    })
  }
  finally {
    controller.abort()
    worker.terminate()
  }
}
