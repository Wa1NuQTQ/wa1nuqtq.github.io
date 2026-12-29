import type { ExportFormat } from './deliverables'
import type { ExtraFiles } from './exports'
import type { LoadLight, Outfit } from './model'
import type { SceneExport, SceneOptions } from './request'
import type { TrialEdits } from './samples'
import type { Viewer } from './viewer'
import { assemble } from './assemble'
import { deliverables, picker } from './deliverables'
import { collar, inspectHead } from './model'
import { button, element, input, note, RequestError } from './request'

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

interface OutputOptions {
  light: LoadLight
  native?: SceneExport
  edits?: TrialEdits
}

export function finishing(load: () => Promise<Blob>, ref: string, signal: AbortSignal, initial: ExportFormat[], { light: loadLight, native, edits }: OutputOptions) {
  const look = edits?.look
  const output = element('output')
  const download = button('download')
  const cancel = button('cancel-export')
  const choices = picker(element('formats'), button('select-all'), update)
  const height = input('stature')
  const build = input('build')
  const hair = input('with-hair')
  const light = input('light-hair')
  const palette = element('hair-tones')
  const dyes = Array.from(palette.querySelectorAll<HTMLButtonElement>('[data-dye]'))
  const custom = input('color-dye')
  let dye = look?.dye ?? ''
  const colors = Array.from(output.querySelectorAll<HTMLButtonElement>('[data-color]'))
  const head = button('head-only')
  const full = button('full-body')
  const settings = element('tailor')
  let shade = colors.find(option => option.dataset.color === look?.shade) ?? colors[0]
  let outfit: Outfit = { body: null, scale: 1, offset: [0, 0, 0], hair: true }
  let form: SceneOptions['body'] = null
  let view: Viewer | undefined
  let mesh: Awaited<ReturnType<typeof inspectHead>>
  let handTone: Promise<string | undefined> | undefined
  let revision = 0
  let pending = 0
  let changing = false

  function configure(initial?: ExportFormat[]) {
    choices.configure({ body: !!outfit.body, native: !!native, snapshot: !!view, eyes: mesh?.eyes }, initial)
  }

  function update() {
    const keys = choices.selected()
    hair.disabled = !includesModel(keys) && !keys.includes('blend') && !keys.includes('png')
    palette.hidden = !hair.checked
    element('light-option').hidden = !mesh?.lightHair || !hair.checked
    custom.disabled = light.disabled = hair.disabled
    for (const swatch of dyes) {
      swatch.disabled = hair.disabled
      swatch.setAttribute('aria-pressed', String(swatch.dataset.dye === dye))
    }
    custom.classList.toggle('active', !dyes.some(item => item.dataset.dye === dye))
    download.disabled = changing || output.inert || !keys.length
    if (output.inert)
      return
    download.textContent = !keys.length ? '请选择格式' : keys.length === 1 ? `下载 ${deliverables[keys[0]].file}` : `打包下载 · ${keys.length} 项`
  }

  function hairSettings() {
    return {
      hair: hair.checked,
      ...(hair.checked && dye && { hairColor: dye }),
      ...(hair.checked && mesh?.lightHair && light.checked && { lightHair: true }),
    }
  }
  function applyHair() {
    const { body, offset, scale, skin } = outfit
    outfit = { body, offset, scale, skin, ...hairSettings() }
    view?.dress(outfit, false)
    update()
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
      const options = { height: cm, build: width, color: shade.dataset.color!, handColor }
      const next: Outfit = make
        ? { ...collar(mesh.positions, cm), body: make(options), ...hairSettings() }
        : { body: null, scale: 1, offset: [0, 0, 0], ...hairSettings() }
      const reframe = !!outfit.body !== whole
      disposeBody()
      outfit = next
      form = whole ? options : null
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
        configure()
      }
    }
  }

  // Preserve a direct download even when WebGL is unavailable or the
  // algorithm has upgraded to a GLB layout the editor cannot yet interpret.
  output.hidden = true
  output.inert = false
  download.hidden = false
  cancel.hidden = true
  height.value = look?.height ?? '172'
  build.value = look?.build ?? '0'
  hair.checked = look?.hair ?? true
  light.checked = look?.light ?? false
  custom.value = look?.custom ?? custom.defaultValue
  changing = true
  configure(['glb'])
  download.textContent = '正在载入头模…'
  void load().then(inspectHead).then((data) => {
    if (signal.aborted)
      return
    mesh = data
    element('hair-option').hidden = !data.hair
    configure(look?.formats ?? initial)
    output.hidden = false
    return change(!!look?.whole)
  }).catch(() => {
    if (!signal.aborted) {
      changing = false
      configure(['glb'])
      note('task-warning', '暂时无法编辑，可直接下载原始 GLB。')
    }
  })
  head.onclick = () => change(false)
  full.onclick = () => change(true)
  hair.onchange = light.onchange = applyHair
  for (const swatch of dyes) {
    swatch.onclick = () => {
      dye = swatch.dataset.dye!
      applyHair()
    }
  }
  custom.oninput = () => {
    dye = custom.value
    applyHair()
  }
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
  download.onclick = async () => {
    const keys = choices.selected()
    if (!keys.length || download.disabled)
      return
    download.disabled = output.inert = true
    const controller = new AbortController()
    const request = AbortSignal.any([signal, controller.signal])
    cancel.hidden = false
    cancel.onclick = () => controller.abort()
    note('task-warning')
    const single = keys.length === 1 ? keys[0] : null
    const { body, hair, offset, scale, skin } = outfit
    const scope = single === 'textures' || single === 'surface' || single === 'fit' ? single : (body ? 'body' : 'head') + (hair ? '' : '-no-hair')
    const stem = `OneCap-${ref}-${scope}`
    const extras: ExtraFiles = {}
    download.textContent = '正在导出…'
    try {
      // The HDR is a deliverable even if WebGL is unavailable or still loading.
      if (keys.includes('textures'))
        extras.hdr = await loadLight(mesh.environment)
      request.throwIfAborted()
      if (keys.includes('png'))
        extras.png = await view!.capture()
      // Never post a local model. Server conversions read the authenticated
      // job's original head and receive only the current template settings.
      for (const format of ['blend', 'fbx'] as const) {
        if (!keys.includes(format))
          continue
        request.throwIfAborted()
        download.textContent = format === 'blend' ? '生成 Blender 工程…' : '生成 FBX…'
        extras[format] = await native!(format, { ...hairSettings(), body: form }, request)
      }
      request.throwIfAborted()
      if (single === 'png' || single === 'blend') {
        save(extras[single]!, `${stem}.${single}`)
        return
      }
      if (!single || deliverables[single].ext === 'zip')
        download.textContent = '正在打包…'
      const raw = await load()
      request.throwIfAborted()
      const source = includesModel(keys) ? await assemble(raw, body, offset, scale, hair, skin, outfit) : raw
      request.throwIfAborted()
      const blob = single === 'glb' ? source : await (await import('./exports')).exportModel(source, keys, stem, request, extras)
      if (!request.aborted)
        save(blob, `${stem}.${single ? deliverables[single].ext : 'zip'}`)
    }
    catch (error) {
      if (!request.aborted)
        note('task-warning', error instanceof RequestError ? error.message : '导出失败，请重试或下载原始头模 GLB。')
    }
    finally {
      if (!signal.aborted) {
        cancel.hidden = true
        cancel.onclick = null
        output.inert = false
        update()
      }
    }
  }
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(pending)
    if (edits && mesh) {
      edits.look = {
        whole: !!outfit.body,
        height: height.value,
        build: build.value,
        shade: shade.dataset.color!,
        hair: hair.checked,
        dye,
        custom: custom.value,
        light: light.checked,
        formats: choices.selected(),
      }
    }
    output.hidden = true
    if (!view)
      disposeBody()
    choices.destroy()
    cancel.hidden = true
    head.onclick = full.onclick = cancel.onclick = height.oninput = build.oninput = hair.onchange = light.onchange = custom.oninput = null
    for (const dye of dyes)
      dye.onclick = null
    for (const tint of colors)
      tint.onclick = null
  }, { once: true })
  return (viewer: Viewer) => {
    view = viewer
    view.dress(outfit, true)
    configure()
  }
}
