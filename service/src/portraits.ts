import type { Pose } from './pose'
import { save } from './finishing'
import { expressions, neutral } from './pose'
import { button, element, note } from './request'

export function portraitSet(draw: (canvas: HTMLCanvasElement, pose: Pose) => void, signal: AbortSignal) {
  const dialog = element<HTMLDialogElement>('portraits')
  const tiles = Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-portrait]'))
  const all = button('save-portraits')
  const files = new Map<string, Blob>()
  const cancel = () => dialog.close()
  const status = (text: string) => note('portraits-status', text)
  const active = () => dialog.open && dialog.onclose === close && !signal.aborted
  function close() {
    signal.removeEventListener('abort', cancel)
    files.clear()
    all.onclick = null
    for (const tile of tiles) {
      tile.onclick = null
      const canvas = tile.querySelector('canvas')!
      canvas.width = canvas.height = 1
    }
  }
  signal.addEventListener('abort', cancel, { once: true })
  dialog.onclose = close
  all.disabled = true
  for (const tile of tiles)
    tile.disabled = true
  all.onclick = async () => {
    all.disabled = true
    try {
      const { zipSync } = await import('three/addons/libs/fflate.module.js')
      const entries: Record<string, Uint8Array> = {}
      for (const [name, blob] of files)
        entries[name] = new Uint8Array(await blob.arrayBuffer())
      if (active())
        save(new Blob([new Uint8Array(zipSync(entries, { level: 0 }))], { type: 'application/zip' }), 'OneCap-portraits.zip')
    }
    catch {
      status('打包失败，可单独保存')
    }
    finally {
      if (active())
        all.disabled = false
    }
  }
  async function render() {
    for (const tile of tiles) {
      await new Promise(requestAnimationFrame)
      if (!active())
        return
      const name = tile.dataset.portrait!
      const canvas = tile.querySelector('canvas')!
      canvas.width = canvas.height = 896
      draw(canvas, { ...neutral, ...expressions[name] })
      const data = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve))
      if (!active())
        return
      if (data) {
        const filename = `OneCap-${name}.png`
        files.set(filename, data)
        tile.disabled = false
        tile.onclick = () => save(data, filename)
        status(`生成中 · ${files.size} / ${tiles.length}`)
      }
    }
    status(files.size === tiles.length ? '896 × 896 · 透明 PNG' : '生成失败，请重试')
    all.disabled = files.size !== tiles.length
  }
  dialog.showModal()
  status('正在生成…')
  void render().catch(() => {
    if (active())
      status('生成失败，请重试')
  })
}
