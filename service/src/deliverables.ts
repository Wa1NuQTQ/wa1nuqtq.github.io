// The download extension can differ from the model format for bundled files.
export const deliverables = {
  glb: { file: 'GLB', ext: 'glb' },
  blend: { file: 'BLEND', ext: 'blend' },
  obj: { file: 'OBJ + MTL', ext: 'zip' },
  surface: { file: '皮肤 OBJ', ext: 'obj' },
  fit: { file: '去发 OBJ', ext: 'zip' },
  fbx: { file: 'FBX', ext: 'zip' },
  textures: { file: 'PBR 贴图', ext: 'zip' },
  ply: { file: 'PLY', ext: 'ply' },
  png: { file: 'PNG', ext: 'png' },
} as const

export type ExportFormat = keyof typeof deliverables
export const nativeAvailable = () => document.documentElement.dataset.native === 'yes'

export function picker(group: HTMLElement, all: HTMLButtonElement, changed: () => void) {
  const boxes = Array.from(group.querySelectorAll<HTMLInputElement>('input'))
  const selected = () => boxes.filter(box => box.checked && !box.disabled).map(box => box.value as ExportFormat)

  function update() {
    all.textContent = boxes.every(box => box.disabled || box.checked) ? '取消全选' : '全选'
    changed()
  }

  function configure({ body, native, snapshot, eyes = true }: { body: boolean, native: boolean, snapshot: boolean, eyes?: boolean }, initial?: ExportFormat[]) {
    for (const box of boxes) {
      const key = box.value as ExportFormat
      const unavailable = (body && (key === 'surface' || key === 'fit'))
        || (!eyes && key === 'fit')
        || (!native && (key === 'fbx' || key === 'blend')) || (!snapshot && key === 'png')
      box.disabled = box.parentElement!.hidden = unavailable
      if (initial)
        box.checked = !unavailable && initial.includes(key)
    }
    if (initial && !selected().length)
      boxes[0].checked = true
    update()
  }

  group.onchange = update
  all.onclick = () => {
    const check = boxes.some(box => !box.disabled && !box.checked)
    for (const box of boxes)
      box.checked = check && !box.disabled
    update()
  }

  return {
    configure,
    selected,
    destroy() {
      group.onchange = all.onclick = null
    },
  }
}

// A preference only. Never send the choice to the reconstruction worker or
// store a receipt, face or access code with it.
let current: ExportFormat[] | undefined

export function preferred(): ExportFormat[] {
  if (current)
    return current
  try {
    const saved = sessionStorage.getItem('onecap.deliverables')
    if (saved)
      return saved.split(',').filter(key => Object.hasOwn(deliverables, key)) as ExportFormat[]
  }
  catch { /* Private browsing may deny storage. */ }
  return ['glb']
}

export function setupDeliveryOptions() {
  const dialog = document.querySelector<HTMLDialogElement>('#delivery-options')!
  const open = document.querySelector<HTMLButtonElement>('#choose-delivery')!
  const apply = document.querySelector<HTMLButtonElement>('#apply-delivery')!
  const selection = picker(dialog.querySelector('.deliverables')!, dialog.querySelector('.pick-all')!, () => {
    apply.disabled = !selection.selected().length
  })
  function summary() {
    const keys = selection.selected()
    open.querySelector('span')!.textContent = keys.length === 1 ? deliverables[keys[0]].file : `已选 ${keys.length} 项`
  }
  function reset() {
    selection.configure({ body: false, native: nativeAvailable(), snapshot: false }, preferred())
  }
  reset()
  summary()
  open.onclick = () => {
    reset()
    dialog.showModal()
  }
  apply.onclick = () => {
    const keys = selection.selected()
    if (!keys.length)
      return
    current = keys
    try {
      sessionStorage.setItem('onecap.deliverables', keys.join(','))
    }
    catch { /* No persistent storage available. */ }
    summary()
    dialog.close()
  }
}
