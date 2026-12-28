export type ExportFormat = 'obj' | 'ply' | 'textures' | 'surface'

// A head can have millions of hair vertices. Keep conversion off the render
// thread and drop its entire working set on completion or when changing jobs.
export async function exportModel(glb: Blob, format: ExportFormat, stem = 'OneCap', signal?: AbortSignal): Promise<Blob> {
  signal?.throwIfAborted()
  const worker = new Worker(new URL('./exports.worker.ts', import.meta.url), { type: 'module' })
  const controller = new AbortController()
  try {
    return await new Promise<Blob>((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason), { signal: controller.signal })
      worker.onmessage = ({ data }) => data instanceof Blob ? resolve(data) : reject(new Error(data))
      worker.onerror = () => reject(new Error('导出失败，请下载原始 GLB。'))
      worker.postMessage({ glb, format, stem })
    })
  }
  finally {
    controller.abort()
    worker.terminate()
  }
}
