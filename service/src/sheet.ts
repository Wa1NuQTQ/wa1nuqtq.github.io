import { save } from './finishing'
import { button, element, note } from './request'

export function contactSheet(render: (ctx: CanvasRenderingContext2D, size: number) => void, snap: (angle: number, pitch: number) => void, signal: AbortSignal, project: string) {
  const sheet = element<HTMLDialogElement>('contact-sheet')
  const photo = element<HTMLCanvasElement>('sheet-render')
  const download = button('save-sheet')
  const angles = sheet.querySelectorAll<HTMLButtonElement>('[data-inspect]')
  const size = 1024
  const cancel = () => sheet.close()
  function close() {
    photo.width = photo.height = 1
    download.onclick = null
    for (const button of angles)
      button.onclick = null
    signal.removeEventListener('abort', cancel)
  }
  signal.addEventListener('abort', cancel, { once: true })
  sheet.onclose = close
  note('sheet-status', '正在渲染…')
  download.disabled = true
  for (const button of angles)
    button.disabled = true
  sheet.showModal()
  requestAnimationFrame(() => {
    if (!sheet.open || signal.aborted)
      return
    try {
      photo.width = photo.height = size * 2
      render(photo.getContext('2d')!, size)
      note('sheet-status', '2048 × 2048')
      for (const item of angles) {
        item.disabled = false
        item.onclick = () => {
          snap(Number(item.dataset.inspect), Number(item.dataset.pitch))
          sheet.close()
        }
      }
      download.disabled = false
      download.onclick = () => {
        photo.toBlob((blob) => {
          if (blob && !signal.aborted)
            save(blob, `${project}-views.png`)
        })
      }
    }
    catch {
      note('sheet-status', '渲染失败，请关闭后重试。')
    }
  })
}
