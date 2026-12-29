import type { Project } from './catalog'
import type { TrialEdits } from './samples'
import type { ReferencePhoto } from './upload'
import { catalog } from './catalog'
import { nativeAvailable, preferred } from './deliverables'
import { facePack } from './face-pack'
import { finishing, save } from './finishing'
import { icon } from './icons'
import { WebGLUnavailable } from './model'
import { expressionsPanel } from './motion'
import { comparePhotos } from './reference'
import { artifact, button, element, errorText, note, sceneExport } from './request'
import { gazePlayer } from './review'
import { sampleMarks } from './sample-marks'

interface Options {
  local?: File
  environment?: File
  example?: boolean
  previewUrl?: string
  references?: ReferencePhoto[]
  expressions?: boolean
  edits?: TrialEdits
}

export function delivery(project: Project, code: string, id: string, ref: string, { local, environment, example = false, previewUrl, references = [], expressions, edits }: Options = {}) {
  const files = new Map<string, Promise<Blob>>()
  const control = new AbortController()
  const display = element('display')
  const result = element('result')
  const stage = element('stage')
  const overlay = element<HTMLDialogElement>('full-preview')
  const expand = button('expand-result')
  const download = button('download')
  const { signal } = control
  const bundle = catalog[project].bundle
  const swift = project === 'swiftcap'
  const sample = element('swift-example')
  let archive: ReturnType<typeof facePack> | undefined
  let endMotion: (() => void) | undefined
  let hideReference: (() => void) | undefined

  function expanded(open: boolean) {
    const label = open ? '关闭大图' : '放大预览'
    expand.title = label
    expand.setAttribute('aria-label', label)
    if (open) {
      stage.style.minHeight = `${stage.offsetHeight}px`
      overlay.append(result)
      overlay.showModal()
    }
    else {
      endMotion?.()
      hideReference?.()
      overlay.close()
      stage.append(result)
      stage.style.removeProperty('min-height')
    }
    if (!control.signal.aborted)
      expand.focus({ preventScroll: true })
  }
  expand.onclick = () => expanded(!overlay.open)
  overlay.oncancel = (event) => {
    event.preventDefault()
    expanded(false)
  }

  async function load(name: string): Promise<Blob> {
    if (swift && (example || local)) {
      if (!archive) {
        const source = local
          ? Promise.resolve(local)
          : fetch(sample.dataset.src!, { signal }).then((response) => {
              if (!response.ok)
                throw new Error('示例载入失败。')
              return response.blob()
            })
        archive = source.then(facePack)
      }
      return (await archive).get(name)!
    }
    if (local)
      return local
    const pending = files.get(name)
    if (pending)
      return pending
    function loading(percent: number) {
      if (!signal.aborted && !display.children.length)
        display.textContent = percent === 100 ? '正在解析头模…' : `载入头模 ${percent}%`
    }
    const next = artifact(code, id, name, signal, name === 'head.glb' ? loading : undefined).catch((error) => {
      files.delete(name)
      throw error
    })
    files.set(name, next)
    return next
  }

  async function sampleFace(name: string) {
    const extension = name === 'mesh.obj' ? '.obj' : '.webp'
    const response = await fetch(sample.dataset.src!.replace(/\.zip$/, extension), { signal })
    if (!response.ok)
      return load(name)
    return response.blob()
  }

  // Preview and export share the same file promise. A local GLB can only
  // use the selected companion file, never a URL from scene metadata.
  async function light(reference: unknown) {
    if (local)
      return environment
    if (!signal.aborted && reference === 'head.hdr')
      return load('head.hdr').catch(() => undefined)
  }
  const native = !local && nativeAvailable() ? sceneExport(code, id) : undefined
  const editor = project === 'onecap' ? finishing(() => load('head.glb'), ref, signal, local ? ['glb'] : preferred(), { light, native, edits }) : null

  async function video() {
    const source = previewUrl ?? (example ? undefined : await load(bundle))
    if (signal.aborted)
      return
    const clip = document.createElement('video')
    gazePlayer(clip, previewUrl ? 'input' : example ? 'example' : 'result', signal)
    if (source instanceof Blob) {
      const url = URL.createObjectURL(source)
      signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
      clip.src = url
    }
    else if (source) {
      clip.src = source
    }
  }

  function showMapsOnly() {
    const panel = document.createElement('div')
    panel.className = 'maps-only'
    if (edits) {
      const card = Array.from(document.querySelectorAll<HTMLElement>('[data-sample]')).find(el => el.dataset.sample === ref)
      const cover = card?.querySelector<HTMLImageElement>('.cover-front')
      if (cover) {
        const poster = new Image()
        poster.src = cover.src
        poster.alt = `${ref} 正面渲染图`
        panel.append(poster)
      }
    }
    const label = document.createElement('p')
    label.textContent = '三维预览需要 WebGL 2'
    const open = document.createElement('button')
    open.type = 'button'
    open.append(icon('layers'), swift ? '查看漫反射贴图' : '查看原始贴图')
    open.onclick = async () => {
      open.disabled = true
      try {
        const { gallery } = await import('./gallery')
        if (!signal.aborted)
          await gallery(() => load(swift ? 'diffuse.png' : 'head.glb'), signal, swift)
      }
      catch {
        if (!signal.aborted)
          note('view-hint', '可以下载结果在本机查看。')
      }
      finally {
        open.disabled = false
      }
    }
    panel.append(label, open)
    display.replaceChildren(panel)
  }

  async function preview() {
    display.textContent = example ? '' : '正在载入预览…'
    note('view-hint')
    try {
      if (project === 'eyegaze')
        return await video()
      const { viewer } = await import('./viewer')
      if (signal.aborted)
        return
      const preview = swift && example && import.meta.env.PROD ? sampleFace : load
      const model = await viewer(display, !swift, load, signal, swift ? undefined : light, preview)
      if (signal.aborted || !model)
        return
      let activePhoto: (() => number) | undefined
      let snap = model.snap
      if (swift && example) {
        element('frame-strip').inert = element('frame-strip').hidden = false
        const angles = Array.from(sample.querySelectorAll<HTMLButtonElement>('[data-angle]'))
        activePhoto = () => angles.findIndex(tile => tile.getAttribute('aria-pressed') === 'true')
        const mark = (current?: HTMLButtonElement) => {
          for (const tile of angles)
            tile.setAttribute('aria-pressed', String(current === tile))
        }
        references = Array.from(angles, (tile, i) => ({
          file: tile.dataset.photo!,
          marks: sampleMarks(i),
          label: `示例照片 ${i + 1}`,
          angle: Number(tile.dataset.angle),
          pitch: Number(tile.dataset.pitch),
        }))
        snap = (angle = 0, pitch = 0) => {
          model.snap(angle, pitch)
          mark(angles.find(tile => Number(tile.dataset.angle) === angle && Number(tile.dataset.pitch) === pitch))
        }
        mark(angles[0])
        for (const tile of angles) {
          tile.addEventListener('click', () => {
            snap(Number(tile.dataset.angle), Number(tile.dataset.pitch))
          }, { signal })
        }
        display.addEventListener('pointerdown', (event) => {
          if (event.target instanceof HTMLCanvasElement)
            mark()
        }, { signal })
      }
      if (editor) {
        editor(model)
        if (model.perform) {
          endMotion = expressionsPanel(model.perform, expanded, signal, edits)
          if (expressions)
            button('open-pose').click()
        }
      }
      hideReference = comparePhotos(references, () => {
        if (!overlay.open)
          expanded(true)
      }, { snap, activePhoto, matchView: model.matchView, watchZoom: model.watchZoom }, signal)
    }
    catch (error) {
      if (signal.aborted)
        return
      if (swift && example) {
        // Use the identical scan from a recorded orbit on browsers without WebGL.
        const clip = document.createElement('video')
        clip.playsInline = clip.muted = clip.loop = clip.controls = true
        clip.preload = 'none'
        clip.poster = sample.dataset.poster!
        clip.src = sample.dataset.movie!
        clip.setAttribute('aria-label', 'SwiftCap 人脸网格和漫反射贴图')
        element('frame-strip').hidden = true
        display.replaceChildren(clip)
        signal.addEventListener('abort', () => clip.pause(), { once: true })
        return
      }
      if (error instanceof WebGLUnavailable)
        return showMapsOnly()
      display.textContent = project === 'eyegaze'
        ? '暂时无法预览，请下载后在本地查看。'
        : swift && local
          ? '请打开 SwiftCap 导出的原始 ZIP。'
          : '三维预览需要支持 WebGL 2 的浏览器。也可以下载模型，在本地查看。'
    }
  }

  function offer(target: HTMLButtonElement, name: string, label: string) {
    target.textContent = label
    target.disabled = target.hidden = false
    target.onclick = async () => {
      target.disabled = true
      note('task-warning')
      try {
        const blob = await load(name)
        if (!signal.aborted)
          save(blob, name === bundle ? `${catalog[project].name}-${ref}-${bundle}` : name)
      }
      catch (error) {
        if (!signal.aborted)
          note('task-warning', errorText(error))
      }
      finally {
        if (!signal.aborted)
          target.disabled = false
      }
    }
  }

  if (swift) {
    sample.hidden = !example
    const links = element('files')
    links.hidden = example
    if (!example) {
      for (const [file, label] of [['mesh.obj', '网格 · OBJ'], ['diffuse.png', '贴图 · PNG']]) {
        const item = document.createElement('button')
        item.type = 'button'
        item.className = 'link'
        offer(item, file, label)
        links.append(item)
      }
    }
  }
  if (!editor && !example && !local && !previewUrl)
    offer(download, bundle, swift ? '下载全部 · ZIP' : '下载视线视频 · MP4')
  void preview()

  return () => {
    control.abort()
    if (overlay.open)
      expanded(false)
    overlay.oncancel = null
    expand.onclick = null
    files.clear()
    if (swift) {
      element('frame-strip').inert = true
      element('files').replaceChildren()
      element('files').hidden = sample.hidden = true
    }
    display.replaceChildren()
    download.onclick = null
    download.hidden = true
  }
}
