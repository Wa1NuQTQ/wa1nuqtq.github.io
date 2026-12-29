import type { FacePhoto } from './face-fit'
import type { Shot } from './photo-review'
import type { Mode } from './pricing'
import { catalog, photoMP } from './catalog'
import { sizeLabel } from './file-input'
import { photoReview } from './photo-review'
import { button, element, input, note } from './request'

type Slot = 'front' | 'left' | 'right' | 'sheet'
type Tier = 'front' | 'pair' | 'triple'
const names = { front: '正面照', left: '鼻尖向左', right: '鼻尖向右', sheet: '三联图' }

export interface ReferencePhoto { file: File | string, label: string, angle?: number, pitch?: number, marks?: FacePhoto }

export async function checkPhoto(file: File, sheet: boolean) {
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > catalog.onecap.fileMiB * 1024 * 1024)
    throw new Error('请选择 10 MB 以内的 JPG 或 PNG。')
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = url
    await image.decode().catch(() => {
      throw new Error('图片无法打开，请重新选择。')
    })
    const { naturalWidth: w, naturalHeight: h } = image
    if (Math.min(w, h) < 256 || Math.max(w, h) > 10000 || w * h > photoMP * 1000000)
      throw new Error('照片短边至少 256 像素，长边不超过 10000 像素，最多 2400 万像素。')
    if (sheet && (w <= h || w < 768))
      throw new Error('请使用等宽横排三联图，宽度至少 768 像素。')
  }
  finally {
    URL.revokeObjectURL(url)
  }
}

export function uploader(update: () => void) {
  const area = element('slots')
  const nodes = Array.from(area.querySelectorAll<HTMLElement>('[data-slot]'))
  const tiers = document.querySelectorAll<HTMLButtonElement>('[data-tier]')
  const picker = input('file-input')
  const side = element<HTMLSelectElement>('side')
  const layout = element<HTMLSelectElement>('layout')
  const guide = element<HTMLDialogElement>('photo-guide')
  const positions = element('position-buttons')
  const photos = new Map<Slot, File>()
  const shots: Shot[] = []
  const filledSlots = () => slots().filter(key => photos.has(key))
  const reader = photoReview(shots, i => openPicker(filledSlots()[i]), undefined, i => select(filledSlots()[i]))
  let tier: Tier = 'front'
  let target: Slot = 'front'
  let serial = 0
  let busy = false
  let dragging: Slot | undefined

  function mode(): Mode {
    if (tier === 'front')
      return 'front'
    if (tier === 'pair')
      return side.value === 'left' ? 'front-left' : 'front-right'
    if (layout.value === 'separate')
      return 'front-left-right'
    return layout.value === 'left-front-right' ? 'sheet-left-front-right' : 'sheet-front-left-right'
  }

  function slots(): Slot[] {
    const key = mode()
    return key.startsWith('sheet-') ? ['sheet'] : key.split('-') as Slot[]
  }

  const missing = () => slots().find(key => !photos.has(key))
  const slot = (key: Slot) => nodes.find(node => node.dataset.slot === key)!
  const thumb = (key: Slot) => slot(key).querySelector<HTMLImageElement>('.preview')!

  function openPicker(key: Slot) {
    target = key
    picker.multiple = key !== 'sheet'
    picker.value = ''
    picker.click()
  }

  function arrange(from: Slot, to: Slot) {
    if (from === to)
      return
    const a = photos.get(from)
    const b = photos.get(to)
    if (a)
      photos.set(to, a)
    else
      photos.delete(to)
    if (b)
      photos.set(from, b)
    else
      photos.delete(from)
    change()
  }

  function select(key: Slot) {
    for (const node of nodes)
      node.classList.toggle('inspecting', node.dataset.slot === key)
    const active = slots()
    element('position-edit').hidden = active.length < 2
    positions.replaceChildren()
    if (active.length < 2)
      return
    for (const destination of active) {
      const item = document.createElement('button')
      item.type = 'button'
      item.textContent = names[destination]
      item.setAttribute('aria-pressed', String(destination === key))
      item.onclick = () => {
        arrange(key, destination)
        positions.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
      }
      positions.append(item)
    }
  }

  function thumbnails(container: HTMLElement, example = false) {
    container.replaceChildren()
    const keys = example && slots()[0] === 'sheet' ? layout.value.split('-') as Slot[] : slots()
    for (const key of keys) {
      const group = document.createElement('figure')
      group.dataset.slot = key
      const label = document.createElement('figcaption')
      label.textContent = names[key]
      if (example) {
        group.append(slot(key).querySelector('.pose')!.cloneNode(true))
      }
      else {
        const photo = new Image()
        photo.src = thumb(key).src
        photo.alt = ''
        group.append(photo)
        if (key === 'sheet')
          label.textContent = layout.selectedOptions[0].textContent
      }
      group.append(label)
      container.append(group)
    }
  }

  button('guide').onclick = () => {
    thumbnails(element('guide-views'), true)
    note('guide-extra', slots()[0] === 'sheet' ? '三张照片等宽横排，按上图顺序拼接，宽度至少 768 像素。' : tier === 'front' ? '支持一张正面照。想补充侧面，可以选择双图或三视图。' : '侧面看鼻尖朝向。拍摄时保持相同的发型、表情和光线。')
    button('guide-pick').textContent = missing() ? '选择照片' : '完成'
    guide.showModal()
  }
  button('guide-pick').onclick = () => {
    guide.close()
    const key = missing()
    if (key)
      openPicker(key)
  }

  function draw() {
    const active = slots()
    for (const option of tiers)
      option.setAttribute('aria-pressed', String(option.dataset.tier === tier))
    element('pair-options').hidden = tier !== 'pair'
    element('triple-options').hidden = tier !== 'triple'
    area.dataset.count = String(active.length)
    area.dataset.mode = mode()
    const existing = new Map(shots.map(item => [item.file, item.url]))
    shots.length = 0
    for (const node of nodes) {
      const key = node.dataset.slot as Slot
      const file = photos.get(key)
      node.hidden = !active.includes(key)
      const preview = node.querySelector<HTMLImageElement>('.preview')!
      if (file && !node.hidden) {
        const url = existing.get(file) ?? URL.createObjectURL(file)
        existing.delete(file)
        if (preview.src !== url) {
          const info = node.querySelector<HTMLElement>('.file-size')!
          info.textContent = sizeLabel(file.size)
          preview.onload = () => {
            info.textContent = `${preview.naturalWidth} × ${preview.naturalHeight} · ${sizeLabel(file.size)}`
          }
          preview.src = url
        }
        const sheet = key === 'sheet'
        const label = sheet ? layout.selectedOptions[0].textContent! : names[key]
        shots.push({ file, url, label, sheet })
      }
      else {
        preview.onload = null
        preview.removeAttribute('src')
        node.classList.remove('inspecting')
      }
      preview.hidden = !file
      const pick = node.querySelector<HTMLButtonElement>('.pick')!
      pick.disabled = false
      pick.draggable = !!file && active.length > 1
      pick.setAttribute('aria-label', `${file ? '查看或更换' : '选择'}${names[key]}`)
      preview.draggable = false
      const cut = node.querySelector<HTMLButtonElement>('.cut')!
      cut.hidden = !file
      cut.setAttribute('aria-label', `移除${names[key]}`)
      node.classList.toggle('filled', !!file)
    }
    const filled = shots.length
    element('photo-review').hidden = !filled
    element('showcase').hidden = !!filled
    reader.sync(busy)
    for (const url of existing.values())
      URL.revokeObjectURL(url)
    button('clear').hidden = !filled
    element('drop-tip').hidden = !!filled
    note('requirements', filled ? `已选 ${filled} / ${active.length} 张` : 'JPG / PNG · 每张 ≤ 10 MB')
    button('swap').hidden = active.length !== 3 || (!photos.has('left') && !photos.has('right'))
    update()
  }

  function change() {
    serial++
    busy = false
    note('upload-warning')
    draw()
  }

  async function choose(key: Slot, files: File[]) {
    if (!files.length)
      return
    // A single batch can fill the desk in front, left, right order.
    const batch = tier === 'front' && key === 'front' && files.length > 1 && files.length <= 3 && !photos.size
    const active: Slot[] = batch ? ['front', 'left', 'right'] : slots()
    const positions = [key, ...active.filter(k => k !== key && !photos.has(k))]
    if (files.length > positions.length) {
      note('upload-warning', '照片数量超出空位，请切换视角或先移除多余照片。')
      return
    }
    const version = ++serial
    busy = true
    note('upload-warning')
    update()
    try {
      for (const file of files) {
        await checkPhoto(file, key === 'sheet')
        if (version !== serial)
          return
      }
      if (batch) {
        tier = files.length === 2 ? 'pair' : 'triple'
        side.value = 'left'
        layout.value = 'separate'
      }
      files.forEach((file, i) => photos.set(positions[i], file))
    }
    catch (error) {
      if (version === serial && error instanceof Error)
        note('upload-warning', error.message)
      return
    }
    finally {
      if (version === serial) {
        busy = false
        draw()
      }
    }
    reader.show(filledSlots().indexOf(key))
    // A batch can reveal new layout controls. Scroll only after they are drawn.
    if (!missing() && !element<HTMLDialogElement>('batch-editor').open)
      button('submit-job').scrollIntoView({ block: 'nearest' })
  }

  function clear() {
    photos.clear()
    element('review-photos').replaceChildren()
    change()
  }

  function swap() {
    arrange('left', 'right')
  }

  for (const option of tiers) {
    option.onclick = () => {
      tier = option.dataset.tier as Tier
      change()
    }
  }
  layout.onchange = change
  side.onchange = () => {
    // Correct the direction of an existing side photo without selecting it again.
    if (photos.has('left') !== photos.has('right') && !photos.has(side.value as Slot))
      swap()
    else
      change()
  }
  button('clear').onclick = clear
  button('swap').onclick = swap
  for (const node of nodes) {
    const key = node.dataset.slot as Slot
    const pick = node.querySelector<HTMLButtonElement>('.pick')!
    pick.onclick = () => photos.has(key) ? reader.inspect(filledSlots().indexOf(key)) : openPicker(key)
    pick.ondragstart = (event) => {
      if (!event.dataTransfer || !pick.draggable)
        return event.preventDefault()
      dragging = key
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('application/x-onecap-slot', key)
    }
    pick.ondragend = () => {
      dragging = undefined
      for (const item of nodes)
        item.classList.remove('drag')
    }
    node.querySelector<HTMLButtonElement>('.cut')!.onclick = () => {
      photos.delete(key)
      change()
    }
    node.ondragover = (event) => {
      event.preventDefault()
      node.classList.add('drag')
    }
    node.ondragleave = (event) => {
      if (!node.contains(event.relatedTarget as Node | null))
        node.classList.remove('drag')
    }
    node.ondrop = (event) => {
      node.classList.remove('drag')
      if (dragging && slots().includes(dragging)) {
        event.preventDefault()
        arrange(dragging, key)
      }
    }
  }
  function receive(files: File[], target?: EventTarget | null) {
    if (busy)
      return
    const node = target instanceof Node && nodes.find(slot => slot.contains(target))
    const key = node ? node.dataset.slot as Slot : missing()
    if (key)
      void choose(key, files)
    else
      note('upload-warning', '已选齐照片，点击照片可更换。')
  }
  picker.onchange = () => {
    const files = Array.from(picker.files ?? [])
    picker.value = ''
    void choose(slots().includes(target) ? target : (missing() ?? slots()[0]), files)
  }
  return {
    receive,
    clear,
    draw,
    mode,
    busy: () => busy,
    pick: () => openPicker(missing() ?? slots()[0]),
    review: () => thumbnails(element('review-photos')),
    references: (): ReferencePhoto[] => slots().map(key => ({
      file: photos.get(key)!,
      label: names[key],
      angle: key === 'left' ? 90 : key === 'right' ? -90 : 0,
    })),
    files: () => slots().flatMap(key => photos.get(key) ?? []),
    ready: () => !busy && slots().every(k => photos.has(k)),
  }
}
