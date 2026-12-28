// Keep the order, audience and file type consistent before and after a job.
export const deliverables = {
  glb: { name: '三维展示', file: 'GLB', ext: 'glb', detail: '保留场景、材质和灯光' },
  blend: { name: '场景精修', file: 'Blender', ext: 'blend', detail: '整理分组和贴图的 Blender 工程' },
  obj: { name: '分件建模', file: 'OBJ + MTL', ext: 'zip', detail: '按部件拆分，附材质和贴图' },
  surface: { name: '雕刻底模', file: '皮肤 OBJ', ext: 'obj', detail: '合并接缝重合点，保留 UV 的头部三角网格' },
  fit: { name: '面部拟合', file: '去发 OBJ', ext: 'zip', detail: '头部、眼球与底色，可作为 MetaHuman 拟合参考' },
  fbx: { name: '游戏素材', file: '静态 FBX', ext: 'zip', detail: '去发分件模型和贴图，无骨骼或表情绑定' },
  textures: { name: '材质绘制', file: 'PBR 贴图', ext: 'zip', detail: '原始贴图及可独立编辑的材质通道' },
  ply: { name: '几何分析', file: '顶点色 PLY', ext: 'ply', detail: '底色采样到三角网格的顶点' },
  png: { name: '当前视角', file: '透明 PNG', ext: 'png', detail: '保存预览区的当前角度与显示模式' },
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
    const keys = selection.selected()
    apply.disabled = !keys.length
    document.getElementById('pre-engine-note')!.hidden = !keys.includes('fbx')
  })
  function summary() {
    const keys = selection.selected()
    open.querySelector('span')!.textContent = keys.length === 1 ? deliverables[keys[0]].name : `已选 ${keys.length} 项`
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
