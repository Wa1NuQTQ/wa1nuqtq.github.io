import { canPreview3D, WebGLUnavailable } from './model'
import { element } from './request'

// Each tile is rendered by the same camera, body and light as the 3D scene.
// Rotate immediately, keeping the current angle when the mesh takes over.
export function bodyPreview(display: HTMLElement, signal: AbortSignal) {
  display.replaceChildren(element<HTMLTemplateElement>('body-preview').content.cloneNode(true))
  const area = display.querySelector<HTMLElement>('.body-orbit')!
  const sheet = area.querySelector('img')!
  const [left, load, right] = display.querySelectorAll('button')
  let angle = 0
  let start = 0

  function turn(value: number) {
    const frame = (Math.round(value / 10) % 36 + 36) % 36
    angle = frame * 10
    sheet.style.transform = `translate(${-(frame % 6) * 100 / 6}%,${-Math.floor(frame / 6) * 100 / 6}%)`
  }
  left.onclick = () => turn(angle - 30)
  right.onclick = () => turn(angle + 30)
  area.onpointerdown = (event) => {
    if (event.button || !event.isPrimary)
      return
    start = angle + 360 * event.clientX / area.clientWidth
    area.setPointerCapture(event.pointerId)
  }
  area.onpointermove = (event) => {
    if (area.hasPointerCapture(event.pointerId))
      turn(start - 360 * event.clientX / area.clientWidth)
  }
  area.ondblclick = () => turn(0)

  function progress(value: number) {
    load.style.setProperty('--done', `${value}%`)
    load.textContent = value === 100 ? '准备 3D' : value ? `3D · ${value}%` : '载入 3D'
  }
  async function open() {
    load.disabled = true
    progress(0)
    try {
      if (!canPreview3D())
        throw new WebGLUnavailable()
      const { example } = await import('./viewer')
      if (signal.aborted)
        return
      const view = await example(display, signal, progress)
      view?.snap(angle)
    }
    catch (error) {
      if (signal.aborted)
        return
      load.disabled = false
      if (error instanceof WebGLUnavailable) {
        load.textContent = '回到正面'
        load.onclick = () => turn(0)
      }
      else {
        load.textContent = '重试 3D'
      }
    }
  }
  load.onclick = open
  const network = navigator as Navigator & { connection?: { saveData?: boolean } }
  if (!network.connection?.saveData)
    void open()
}
