import type { Vector3 } from 'three'

// Dragging uses relative angles, so the far side of the rig is reachable
// without hiding the handle behind the sphere. The sliders remain precise.
export function lightControl(panel: HTMLElement, apply: (heading: number, strength: number, original: boolean, pitch: number) => Vector3, render: () => void) {
  const grip = panel.querySelector<HTMLButtonElement>('.light-ball')!
  const heading = panel.querySelector<HTMLInputElement>('[data-light-direction]')!
  const pitch = panel.querySelector<HTMLInputElement>('[data-light-pitch]')!
  const strength = panel.querySelector<HTMLInputElement>('[data-intensity]')!
  const presets = panel.querySelectorAll<HTMLButtonElement>('[data-light]')
  let original = false
  let drag: { x: number, y: number, heading: number, pitch: number, moved: boolean } | undefined

  function update() {
    const direction = apply(heading.valueAsNumber, strength.valueAsNumber / 100, original, pitch.valueAsNumber)
    const length = direction.length()
    const { x, y, z } = direction
    grip.style.setProperty('--beam-x', `${50 + 62 * x / length}%`)
    grip.style.setProperty('--beam-y', `${50 - 62 * y / length}%`)
    grip.style.setProperty('--beam-size', `${73 + 30 * z / length}%`)
    grip.style.setProperty('--beam-power', String((0.6 + 0.4 * strength.valueAsNumber / 100) * (0.7 + 0.3 * z / length)))
    for (const range of [heading, pitch, strength])
      range.nextElementSibling!.textContent = range.value + (range === strength ? '%' : '°')
    for (const item of presets) {
      const current = original ? item.dataset.light === 'original' : +pitch.value === 0 && item.dataset.light === heading.value
      item.setAttribute('aria-pressed', String(current))
    }
    render()
  }

  function move(x: number, y: number) {
    heading.valueAsNumber = x > 180 || x < -180 ? ((Math.round(x) + 180) % 360 + 360) % 360 - 180 : Math.round(x)
    pitch.valueAsNumber = Math.round(y)
    update()
  }

  grip.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0)
      return
    grip.setPointerCapture(event.pointerId)
    drag = { x: event.clientX, y: event.clientY, heading: heading.valueAsNumber, pitch: pitch.valueAsNumber, moved: false }
  }
  grip.onpointermove = (event) => {
    if (!drag || !grip.hasPointerCapture(event.pointerId))
      return
    const x = event.clientX - drag.x
    const y = drag.y - event.clientY
    if (!drag.moved && Math.hypot(x, y) < 3)
      return
    drag.moved = true
    move(drag.heading + x * 1.6, drag.pitch + y)
  }
  grip.onpointercancel = () => {
    drag = undefined
  }
  grip.onclick = (event) => {
    if (!event.detail || !drag?.moved)
      move(0, 0)
    drag = undefined
  }
  grip.onkeydown = (event) => {
    const delta = event.shiftKey ? 1 : 5
    const x = event.key === 'ArrowLeft' ? -delta : event.key === 'ArrowRight' ? delta : 0
    const y = event.key === 'ArrowDown' ? -delta : event.key === 'ArrowUp' ? delta : 0
    if (x || y) {
      event.preventDefault()
      move(heading.valueAsNumber + x, pitch.valueAsNumber + y)
    }
  }
  for (const preset of presets) {
    preset.onclick = () => {
      original = preset.dataset.light === 'original'
      strength.value = strength.defaultValue
      move(original ? 0 : Number(preset.dataset.light), 0)
    }
  }
  strength.oninput = heading.oninput = pitch.oninput = update
  update()
  return (disabled: boolean) => {
    for (const control of [grip, heading, pitch, strength, ...presets])
      control.disabled = disabled
  }
}
