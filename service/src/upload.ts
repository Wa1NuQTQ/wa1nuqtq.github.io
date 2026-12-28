import type { Mode } from './pricing'
import { catalog, photoMP } from './catalog'
import { button, element, input, note } from './request'

type Slot = 'front' | 'left' | 'right' | 'sheet'
type Tier = 'front' | 'pair' | 'triple'

async function check(file: File, sheet: boolean) {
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
  const photos = new Map<Slot, File>()
  let tier: Tier = 'front'
  let target: Slot = 'front'
  let serial = 0
  let busy = false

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

  function draw() {
    const active = slots()
    for (const option of tiers)
      option.setAttribute('aria-pressed', String(option.dataset.tier === tier))
    element('pair-options').hidden = tier !== 'pair'
    element('triple-options').hidden = tier !== 'triple'
    area.dataset.count = String(active.length)
    area.dataset.mode = mode()
    for (const node of nodes) {
      const key = node.dataset.slot as Slot
      const file = photos.get(key)
      node.hidden = !active.includes(key)
      const preview = node.querySelector<HTMLImageElement>('.preview')!
      if (preview.src) {
        URL.revokeObjectURL(preview.src)
        preview.removeAttribute('src')
      }
      if (file && !node.hidden)
        preview.src = URL.createObjectURL(file)
      preview.hidden = !file
      node.querySelector<HTMLButtonElement>('.pick')!.disabled = false
      node.querySelector<HTMLButtonElement>('.cut')!.hidden = !file
      node.classList.toggle('filled', !!file)
    }
    button('clear').hidden = photos.size === 0
    button('swap').hidden = active.length !== 3 || (!photos.has('left') && !photos.has('right'))
    note('drop-hint', active[0] === 'sheet'
      ? '三格等宽、无边框，按鼻尖方向选择布局。'
      : active.length === 1 ? '点击或拖入照片，多张按正、左、右排列。' : '按鼻尖朝向放置同一人的照片，可一次选择多张。')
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
        await check(file, key === 'sheet')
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
    }
    finally {
      if (version === serial) {
        busy = false
        draw()
      }
    }
  }

  function clear() {
    photos.clear()
    change()
  }

  function swap() {
    const left = photos.get('left')
    const right = photos.get('right')
    if (left)
      photos.set('right', left)
    else
      photos.delete('right')
    if (right)
      photos.set('left', right)
    else
      photos.delete('left')
    change()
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
    node.querySelector<HTMLButtonElement>('.pick')!.onclick = () => {
      target = key
      picker.multiple = key !== 'sheet'
      picker.value = ''
      picker.click()
    }
    node.querySelector<HTMLButtonElement>('.cut')!.onclick = () => {
      photos.delete(key)
      change()
    }
    node.ondragover = (event) => {
      event.preventDefault()
      node.classList.add('drag')
    }
    node.ondragleave = () => node.classList.remove('drag')
    node.ondrop = (event) => {
      event.preventDefault()
      node.classList.remove('drag')
      void choose(key, Array.from(event.dataTransfer?.files ?? []))
    }
  }
  picker.onchange = () => {
    const files = Array.from(picker.files ?? [])
    picker.value = ''
    void choose(target, files)
  }
  return {
    clear,
    draw,
    mode,
    files: () => slots().flatMap(key => photos.get(key) ?? []),
    ready: () => !busy && slots().every(k => photos.has(k)),
  }
}
