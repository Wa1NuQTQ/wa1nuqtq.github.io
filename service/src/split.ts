import { icon } from './icons'

// Keep the thumb keyboard accessible. Only its handle takes pointer events so
// a drag on the actual face still orbits the camera.
export function splitter(container: HTMLElement, label: string, onChange: (ratio: number) => void) {
  const handle = document.createElement('label')
  const range = document.createElement('input')
  range.type = 'range'
  range.min = '0'
  range.max = '100'
  range.value = '50'
  range.setAttribute('aria-label', label)
  handle.append(range, icon('compare'))
  container.replaceChildren(handle)
  function set(value: number) {
    range.value = String(value)
    const ratio = range.valueAsNumber / 100
    container.style.setProperty('--split', `${ratio * 100}%`)
    onChange(ratio)
  }
  range.oninput = () => set(range.valueAsNumber)
  handle.onpointerdown = (event) => {
    if (event.button || !event.isPrimary)
      return
    event.preventDefault()
    range.focus({ preventScroll: true })
    handle.setPointerCapture(event.pointerId)
  }
  handle.onpointermove = (event) => {
    if (!handle.hasPointerCapture(event.pointerId))
      return
    const rect = container.getBoundingClientRect()
    set(Math.round(100 * (event.clientX - rect.left) / rect.width))
  }
  handle.ondblclick = () => set(50)
  set(50)
  return set
}
