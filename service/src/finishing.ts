import type { ExportFormat } from './exports'
import type { Outfit } from './model'
import type { Viewer } from './viewer'
import { assemble } from './assemble'
import { collar, inspectHead } from './model'
import { button, element, input, note, RequestError } from './request'

const extensions: Record<ExportFormat, string> = {
  glb: 'glb',
  obj: 'zip',
  surface: 'obj',
  ply: 'ply',
  textures: 'zip',
  png: 'png',
}

function includesModel(formats: ExportFormat[]) {
  return formats.some(key => key === 'glb' || key === 'obj' || key === 'ply')
}

export function save(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export function finishing(load: () => Promise<Blob>, ref: string, signal: AbortSignal) {
  const output = element('output')
  const download = button('download')
  const formats = element('formats')
  const options = Array.from(formats.querySelectorAll<HTMLInputElement>('input'))
  const selectAll = button('select-all')
  const height = input('stature')
  const build = input('build')
  const hair = input('with-hair')
  const colors = Array.from(output.querySelectorAll<HTMLButtonElement>('[data-color]'))
  const head = button('head-only')
  const full = button('full-body')
  const settings = element('tailor')
  let shade = colors[0]
  let outfit: Outfit = { body: null, scale: 1, offset: [0, 0, 0], hair: true }
  let view: Viewer | undefined
  let mesh: Awaited<ReturnType<typeof inspectHead>>
  let handTone: Promise<string | undefined> | undefined
  let revision = 0
  let pending = 0
  let changing = false

  function available() {
    return options.filter(option => !option.disabled)
  }

  function selected() {
    return available().filter(option => option.checked).map(option => option.value as ExportFormat)
  }

  function update() {
    for (const option of options) {
      const hidden = (option.value === 'surface' && !!outfit.body) || (option.value === 'png' && !view)
      option.disabled = option.parentElement!.hidden = hidden
      if (hidden)
        option.checked = false
    }
    const keys = selected()
    selectAll.textContent = keys.length === available().length ? '取消全选' : '全选'
    hair.disabled = !includesModel(keys) && !keys.includes('png')
    download.disabled = changing || output.inert || !keys.length
    if (output.inert)
      return
    const label = options.find(option => option.value === keys[0])?.parentElement?.textContent?.trim()
    download.textContent = !keys.length ? '请选择格式' : keys.length === 1 ? `下载 ${label}` : `打包下载 · ${keys.length} 项`
  }

  function disposeBody() {
    for (const node of outfit.body?.children ?? []) {
      if ('geometry' in node && 'material' in node) {
        const mesh = node as import('three').Mesh<import('three').BufferGeometry, import('three').Material>
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    }
  }
  async function change(whole: boolean) {
    const version = ++revision
    cancelAnimationFrame(pending)
    const cm = height.valueAsNumber
    const width = build.valueAsNumber / 100
    changing = download.disabled = true
    note('cm', `${cm} cm`)
    note('shape', width < -0.25 ? '偏瘦' : width > 0.25 ? '宽厚' : '适中')
    try {
      const make = whole ? (await import('./body')).body : null
      const handColor = whole ? await (handTone ??= mesh.handColor().catch(() => undefined)) : undefined
      if (signal.aborted || version !== revision)
        return
      const next: Outfit = make
        ? { ...collar(mesh.positions, cm), body: make({ height: cm, build: width, color: shade.dataset.color!, handColor }), hair: hair.checked }
        : { body: null, scale: 1, offset: [0, 0, 0], hair: hair.checked }
      const reframe = !!outfit.body !== whole
      disposeBody()
      outfit = next
      settings.hidden = !whole
      head.setAttribute('aria-pressed', String(!whole))
      full.setAttribute('aria-pressed', String(whole))
      for (const tint of colors)
        tint.setAttribute('aria-pressed', String(tint === shade))
      view?.dress(outfit, reframe)
      note('task-warning')
    }
    catch {
      if (!signal.aborted)
        note('task-warning', '无法装配这份头模，请下载原始 GLB。')
    }
    finally {
      if (!signal.aborted && version === revision) {
        changing = false
        update()
      }
    }
  }

  // Preserve a direct download even when WebGL is unavailable or the
  // algorithm has upgraded to a GLB layout the editor cannot yet interpret.
  output.hidden = true
  output.inert = false
  download.hidden = false
  for (const option of options)
    option.checked = option.value === 'glb'
  height.value = '172'
  build.value = '0'
  hair.checked = true
  update()
  void load().then(inspectHead).then((data) => {
    if (signal.aborted)
      return
    mesh = data
    element('hair-option').hidden = !data.hair
    output.hidden = false
    return change(false)
  }).catch(() => {
    if (!signal.aborted)
      note('task-warning', '暂时无法编辑，可直接下载原始 GLB。')
  })
  head.onclick = () => change(false)
  full.onclick = () => change(true)
  hair.onchange = () => change(!settings.hidden)
  for (const tint of colors) {
    tint.onclick = () => {
      shade = tint
      void change(true)
    }
  }
  build.oninput = height.oninput = () => {
    cancelAnimationFrame(pending)
    changing = download.disabled = true
    pending = requestAnimationFrame(() => change(true))
  }
  formats.onchange = update
  selectAll.onclick = () => {
    const choices = available()
    const all = choices.every(option => option.checked)
    for (const option of choices)
      option.checked = !all
    update()
  }
  download.onclick = async () => {
    const keys = selected()
    if (!keys.length || download.disabled)
      return
    download.disabled = output.inert = true
    note('task-warning')
    const single = keys.length === 1 ? keys[0] : null
    const { body, hair, offset, scale, skin } = outfit
    const scope = single === 'textures' || single === 'surface' ? single : (body ? 'body' : 'head') + (hair ? '' : '-no-hair')
    const stem = `OneCap-${ref}-${scope}`
    download.textContent = single ? '正在导出…' : '正在打包…'
    try {
      const png = keys.includes('png') ? await view!.capture() : undefined
      if (signal.aborted)
        return
      if (single === 'png') {
        save(png!, `${stem}.png`)
        return
      }
      const raw = await load()
      if (signal.aborted)
        return
      const source = includesModel(keys) ? await assemble(raw, body, offset, scale, hair, skin) : raw
      if (signal.aborted)
        return
      const blob = single === 'glb' ? source : await (await import('./exports')).exportModel(source, keys, stem, signal, png)
      if (!signal.aborted)
        save(blob, `${stem}.${single ? extensions[single] : 'zip'}`)
    }
    catch (error) {
      if (!signal.aborted)
        note('task-warning', error instanceof RequestError ? error.message : '导出失败，请重试或选择原始头模 GLB。')
    }
    finally {
      if (!signal.aborted) {
        output.inert = false
        update()
      }
    }
  }
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(pending)
    output.hidden = true
    if (!view)
      disposeBody()
    head.onclick = full.onclick = selectAll.onclick = formats.onchange = height.oninput = build.oninput = hair.onchange = null
    for (const tint of colors)
      tint.onclick = null
  }, { once: true })
  return (viewer: Viewer) => {
    view = viewer
    view.dress(outfit, true)
    update()
  }
}
