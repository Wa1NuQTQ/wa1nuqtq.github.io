import type { Project } from './catalog'
import type { TrialEdits } from './samples'
import type { ReferencePhoto } from './upload'
import { catalog } from './catalog'
import { nativeAvailable, preferred } from './deliverables'
import { facePack } from './face-pack'
import { finishing, save } from './finishing'
import { icon } from './icons'
import { canPreview3D, WebGLUnavailable } from './model'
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

  // The small sheet has eight renders in exactly the camera order of
  // the tray. A tap made during the first download also sets the 3D view.
  function sampleAngles() {
    const tray = element('frame-strip')
    tray.inert = tray.hidden = false
    const tiles = Array.from(tray.querySelectorAll<HTMLButtonElement>('[data-angle]'))
    const poses = tiles.map((tile, i) => ({
      file: tile.dataset.photo!,
      marks: sampleMarks(i),
      label: `示例照片 ${i + 1}`,
      angle: Number(tile.dataset.angle),
      pitch: Number(tile.dataset.pitch),
    }))
    references = poses
    let current = 0
    let rotate: ((angle: number, pitch: number) => void) | undefined
    let still: (() => void) | undefined
    function mark(index: number) {
      current = index
      tiles.forEach((tile, i) => tile.setAttribute('aria-pressed', String(index === i)))
    }
    function show(index: number) {
      still?.()
      mark(index)
      const { angle, pitch } = poses[index]
      if (rotate)
        rotate(angle, pitch)
      else
        display.style.setProperty('--pose', `${index % 4 * 100 / 3}% ${index < 4 ? 0 : 100}%`)
    }
    tiles.forEach((tile, i) => tile.addEventListener('click', () => show(i), { signal }))
    display.addEventListener('pointerdown', (event) => {
      if (event.target instanceof HTMLCanvasElement)
        mark(-1)
    }, { signal })
    show(0)
    return {
      activePhoto: () => current,
      attach(snap: (angle: number, pitch: number) => void) {
        rotate = snap
        show(current)
      },
      fallback() {
        // Keep the angle picker even without 3D. Load the recorded orbit
        // only when requested and return to stills on any thumbnail tap.
        rotate = undefined
        const clip = document.createElement('video')
        clip.className = 'scan-clip'
        clip.playsInline = clip.muted = clip.loop = clip.controls = true
        clip.preload = 'none'
        clip.poster = sample.dataset.poster!
        clip.src = sample.dataset.movie!
        clip.setAttribute('aria-label', 'SwiftCap 人脸网格和漫反射贴图')
        const controls = document.createElement('div')
        controls.className = 'model-actions'
        const play = document.createElement('button')
        play.type = 'button'
        play.append(icon('play'), '播放转台')
        controls.append(play)
        still = () => {
          clip.pause()
          clip.hidden = true
          controls.hidden = !clip.canPlayType('video/mp4') || !!clip.error
        }
        play.onclick = () => {
          controls.hidden = true
          clip.hidden = false
          const selected = current
          mark(-1)
          clip.play().catch(() => {
            if (!signal.aborted && !clip.hidden)
              show(selected)
          })
        }
        signal.addEventListener('abort', () => clip.pause(), { once: true })
        show(Math.max(0, current))
        display.replaceChildren(clip, controls)
      },
      snap(angle = 0, pitch = 0) {
        mark(poses.findIndex(p => p.angle === angle && p.pitch === pitch))
        rotate?.(angle, pitch)
      },
    }
  }

  async function preview() {
    display.textContent = example ? '' : '正在载入预览…'
    note('view-hint')
    const views = swift && example ? sampleAngles() : undefined
    try {
      if (project === 'eyegaze')
        return await video()
      if (views && !canPreview3D())
        return views.fallback()
      const { viewer } = await import('./viewer')
      if (signal.aborted)
        return
      const preview = swift && example && import.meta.env.PROD ? sampleFace : load
      const model = await viewer(display, !swift, load, signal, swift ? undefined : light, preview)
      if (signal.aborted || !model)
        return
      views?.attach(model.snap)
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
      }, { snap: views?.snap ?? model.snap, activePhoto: views?.activePhoto, matchView: model.matchView, watchZoom: model.watchZoom }, signal)
    }
    catch (error) {
      if (signal.aborted)
        return
      if (views)
        return views.fallback()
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
