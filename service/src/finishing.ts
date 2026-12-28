import type { Outfit } from './model'
import type { Viewer } from './viewer'
import { assemble } from './assemble'
import { collar, inspectHead } from './model'
import { button, element, input, note, RequestError } from './request'

const formats = {
  glb: { label: 'GLB', ext: 'glb', hint: '保留三维材质、灯光和独立部件。' },
  obj: { label: 'OBJ', ext: 'zip', hint: '含 MTL 和原始贴图。透明与反光效果取决于导入软件。' },
  surface: { label: '头部表面 · OBJ', ext: 'obj', hint: '仅导出皮肤表面。合并坐标完全相同的顶点，保留独立 UV，不含头发和眼球。' },
  ply: { label: 'PLY', ext: 'ply', hint: '三角网格，颜色采样到顶点，不含贴图、透明角膜和泪线。' },
  textures: { label: '贴图', ext: 'zip', hint: '仅打包头模原始贴图与通道说明。' },
}
type Format = keyof typeof formats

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
  const format = element<HTMLSelectElement>('format')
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

  function label() {
    const surface = format.querySelector<HTMLOptionElement>('[value="surface"]')!
    surface.hidden = !!outfit.body
    if (surface.hidden && format.value === 'surface')
      format.value = 'glb'
    const key = format.value as Format
    hair.disabled = key === 'surface' || key === 'textures'
    const mode = hair.disabled ? '' : outfit.body ? '全身 · ' : '头模 · '
    if (!output.inert)
      download.textContent = `下载${mode}${formats[key].label}`
    const hint = key === 'glb' && !outfit.body && outfit.hair
      ? '保存原始头模后，可随时在本地重新打开。'
      : formats[key].hint
    note('format-summary', hint)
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
    download.disabled = true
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
      label()
      note('task-warning')
    }
    catch {
      if (!signal.aborted)
        note('task-warning', '无法装配这份头模，请下载原始 GLB。')
    }
    finally {
      if (!signal.aborted && version === revision)
        download.disabled = output.inert
    }
  }

  // Preserve a direct download even when WebGL is unavailable or the
  // algorithm has upgraded to a GLB layout the editor cannot yet interpret.
  output.hidden = true
  output.inert = false
  download.hidden = false
  download.disabled = false
  format.value = 'glb'
  height.value = '172'
  build.value = '0'
  hair.checked = true
  label()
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
    download.disabled = true
    pending = requestAnimationFrame(() => change(true))
  }
  format.onchange = label
  download.onclick = async () => {
    download.disabled = output.inert = true
    note('task-warning')
    const key = format.value as Format
    const prefix = `OneCap-${ref}-`
    const asset = key === 'textures' || key === 'surface'
    const stem = prefix + (asset ? key : (outfit.body ? 'body' : 'head') + (outfit.hair ? '' : '-no-hair'))
    download.textContent = '正在准备文件…'
    try {
      const raw = await load()
      if (signal.aborted)
        return
      const { body, hair, offset, scale, skin } = outfit
      const source = asset ? raw : await assemble(raw, body, offset, scale, hair, skin)
      if (signal.aborted)
        return
      const blob = key === 'glb' ? source : await (await import('./exports')).exportModel(source, key, stem, signal)
      if (!signal.aborted)
        save(blob, `${stem}.${formats[key].ext}`)
    }
    catch (error) {
      if (!signal.aborted)
        note('task-warning', error instanceof RequestError ? error.message : '导出失败，请重试或选择原始头模 GLB。')
    }
    finally {
      if (!signal.aborted) {
        download.disabled = output.inert = false
        label()
      }
    }
  }
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(pending)
    output.hidden = true
    if (!view)
      disposeBody()
    head.onclick = full.onclick = format.onchange = height.oninput = build.oninput = hair.onchange = null
    for (const tint of colors)
      tint.onclick = null
  }, { once: true })
  return (viewer: Viewer) => {
    view = viewer
    view.dress(outfit, true)
  }
}
