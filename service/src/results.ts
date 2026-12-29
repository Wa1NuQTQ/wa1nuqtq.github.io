import type { Project } from './catalog'
import type { TrialEdits } from './samples'
import type { ReferencePhoto } from './upload'
import { catalog } from './catalog'
import { nativeAvailable, preferred } from './deliverables'
import { facePack } from './face-pack'
import { finishing, save } from './finishing'
import { expressionsPanel } from './motion'
import { comparePhotos } from './reference'
import { artifact, button, element, errorText, note, sceneExport } from './request'
import { gazePlayer } from './review'

interface Options {
  local?: File
  environment?: File
  example?: boolean
  references?: ReferencePhoto[]
  expressions?: boolean
  edits?: TrialEdits
}

export function delivery(project: Project, code: string, id: string, ref: string, { local, environment, example = false, references = [], expressions, edits }: Options = {}) {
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

  const native = !local && nativeAvailable() ? sceneExport(code, id) : undefined
  const editor = project === 'onecap' ? finishing(() => load('head.glb'), ref, signal, local ? ['glb'] : preferred(), native, edits) : null

  async function video() {
    const source = example ? element('gaze-player').dataset.src! : await load(bundle)
    if (signal.aborted)
      return
    const clip = document.createElement('video')
    const url = typeof source === 'string' ? source : URL.createObjectURL(source)
    if (typeof source !== 'string')
      signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
    gazePlayer(clip, example, signal)
    clip.src = url
  }

  async function preview() {
    display.textContent = '正在载入预览…'
    note('view-hint')
    try {
      if (project === 'eyegaze')
        return await video()
      const { viewer } = await import('./viewer')
      if (signal.aborted)
        return
      const light = environment ?? (!swift && !local ? () => load('head.hdr') : undefined)
      const model = await viewer(display, !swift, load, signal, light)
      if (signal.aborted || !model)
        return
      if (swift && example) {
        element('frame-strip').hidden = false
        const angles = sample.querySelectorAll<HTMLButtonElement>('[data-angle]')
        const mark = (current?: HTMLButtonElement) => {
          for (const tile of angles)
            tile.setAttribute('aria-pressed', String(current === tile))
        }
        mark(angles[0])
        for (const tile of angles) {
          tile.addEventListener('click', () => {
            model.snap(Number(tile.dataset.angle), Number(tile.dataset.pitch))
            mark(tile)
          }, { signal })
        }
        display.addEventListener('pointerdown', () => mark(), { signal })
      }
      if (editor) {
        editor(model)
        if (model.perform) {
          endMotion = expressionsPanel(model.perform, expanded, signal, edits)
          if (expressions)
            button('open-pose').click()
        }
        hideReference = comparePhotos(references, () => {
          if (!overlay.open)
            expanded(true)
        }, model.snap, model.projectedEyes, signal)
      }
    }
    catch {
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
  if (!editor && !example && !local)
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
      element('files').replaceChildren()
      element('files').hidden = sample.hidden = true
    }
    display.replaceChildren()
    download.onclick = null
    download.hidden = true
  }
}
