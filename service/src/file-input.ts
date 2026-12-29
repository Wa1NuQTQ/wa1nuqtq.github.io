import { element } from './request'

export function sizeLabel(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

// A drop on a specific slot has priority. Never interpret an in-page reorder
// as a new file or let a stray drop navigate away from an active task.
export function fileInput(accept: (files: File[], target?: EventTarget | null) => void) {
  const desk = element('desk')
  const available = () => !desk.hidden && !document.querySelector('dialog[open]')
  const clear = () => desk.classList.remove('drop-ready')
  document.addEventListener('paste', (event) => {
    const files = Array.from(event.clipboardData?.files ?? [])
    if (files.length && available()) {
      event.preventDefault()
      accept(files)
    }
  })
  document.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files'))
      return
    const active = available()
    const handled = event.defaultPrevented
    event.preventDefault()
    if (!handled)
      event.dataTransfer.dropEffect = active ? 'copy' : 'none'
    desk.classList.toggle('drop-ready', active && !handled)
  })
  document.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget)
      clear()
  })
  document.addEventListener('drop', (event) => {
    clear()
    if (!event.dataTransfer?.files.length || event.defaultPrevented)
      return
    event.preventDefault()
    if (available())
      accept(Array.from(event.dataTransfer.files), event.target)
  })
  window.addEventListener('blur', clear)
  document.addEventListener('dragend', clear)
}
