import type { Project } from './catalog'
import type { TrialEdits } from './samples'
import type { ReferencePhoto } from './upload'
import { catalog } from './catalog'
import { nativeAvailable, preferred } from './deliverables'
import { finishing, save } from './finishing'
import { expressionsPanel } from './motion'
import { comparePhotos } from './reference'
import { artifact, button, element, errorText, note, sceneExport } from './request'
import { review } from './review'

const previews = {
  eyegaze: [['gaze.png', '视线九宫格'], ['eyes.png', '原图九宫格'], ['review.mp4', '标注视频']],
  swiftcap: [['mesh.obj', '三维人脸'], ['diffuse.png', '漫反射贴图']],
  onecap: [['head.glb', '三维头模']],
} as const

interface Options {
  local?: File
  references?: ReferencePhoto[]
  expressions?: boolean
  edits?: TrialEdits
}

export function delivery(project: Project, code: string, id: string, ref: string, { local, references = [], expressions, edits }: Options = {}) {
  const files = new Map<string, Promise<Blob>>()
  const control = new AbortController()
  const display = element('display')
  const views = element('views')
  const result = element('result')
  const stage = element('stage')
  const overlay = element<HTMLDialogElement>('full-preview')
  const expand = button('expand-result')
  const download = button('download')
  let active = new AbortController()
  let endMotion: (() => void) | undefined
  let hideReference: (() => void) | undefined

  function fitPhoto() {
    const photo = display.querySelector<HTMLButtonElement>('.inspect-photo')
    if (!photo)
      return
    photo.setAttribute('aria-pressed', 'false')
    photo.scrollTo(0, 0)
    note('view-hint', overlay.open ? '点按图片查看原始尺寸。' : '')
  }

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
    fitPhoto()
    if (!control.signal.aborted)
      expand.focus({ preventScroll: true })
  }
  expand.onclick = () => expanded(!overlay.open)
  overlay.oncancel = (event) => {
    event.preventDefault()
    expanded(false)
  }

  function showPhoto(image: HTMLImageElement) {
    const photo = document.createElement('button')
    photo.type = 'button'
    photo.className = 'inspect-photo'
    photo.setAttribute('aria-label', `放大${image.alt}`)
    photo.append(image)
    photo.onclick = (event) => {
      if (!overlay.open)
        return expanded(true)
      if (photo.getAttribute('aria-pressed') === 'true')
        return fitPhoto()
      // Center the chosen part of the texture or eye grid, even on a narrow phone.
      const rect = image.getBoundingClientRect()
      const x = event.detail ? (event.clientX - rect.left) / rect.width : 0.5
      const y = event.detail ? (event.clientY - rect.top) / rect.height : 0.5
      photo.setAttribute('aria-pressed', 'true')
      note('view-hint', '滑动查看细节，再点一次恢复全图。')
      photo.scrollTo(x * image.clientWidth - photo.clientWidth / 2, y * image.clientHeight - photo.clientHeight / 2)
    }
    display.replaceChildren(photo)
    fitPhoto()
  }

  function load(name: string) {
    if (local)
      return Promise.resolve<Blob>(local)
    const pending = files.get(name)
    if (pending)
      return pending
    function loading(percent: number) {
      if (!control.signal.aborted && !display.children.length)
        display.textContent = percent === 100 ? '正在解析头模…' : `载入头模 ${percent}%`
    }
    const next = artifact(code, id, name, control.signal, name === 'head.glb' ? loading : undefined).catch((error) => {
      files.delete(name)
      throw error
    })
    files.set(name, next)
    return next
  }

  const native = !local && nativeAvailable() ? sceneExport(code, id) : undefined
  const editor = project === 'onecap' ? finishing(() => load('head.glb'), ref, control.signal, local ? ['glb'] : preferred(), native, edits) : null

  async function preview(file: string, label: string, selected: HTMLButtonElement) {
    if (selected.getAttribute('aria-pressed') === 'true' && display.querySelector('canvas, img, video'))
      return
    active.abort()
    active = new AbortController()
    const { signal } = active
    for (const el of views.querySelectorAll('button'))
      el.setAttribute('aria-pressed', String(el === selected))
    display.textContent = '正在载入预览…'
    note('view-hint')
    try {
      if (file.endsWith('.glb') || file.endsWith('.obj')) {
        const { viewer } = await import('./viewer')
        if (signal.aborted)
          return
        const model = await viewer(display, project === 'onecap', load, signal)
        if (!signal.aborted && model) {
          editor?.(model)
          if (editor) {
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
        return
      }
      const blob = await load(file)
      if (signal.aborted)
        return
      const url = URL.createObjectURL(blob)
      const media = file.endsWith('.mp4') ? document.createElement('video') : new Image()
      if (media instanceof HTMLVideoElement) {
        media.controls = true
        media.playsInline = true
        media.preload = 'metadata'
        media.setAttribute('aria-label', label)
      }
      else {
        media.alt = label
      }
      media.onerror = () => {
        if (!signal.aborted) {
          note('view-hint')
          display.textContent = '浏览器无法显示这个文件。可以下载完整结果，在本地打开。'
        }
      }
      media.src = url
      signal.addEventListener('abort', () => {
        media.onerror = null
        media.removeAttribute('src')
        URL.revokeObjectURL(url)
      }, { once: true })
      if (media instanceof HTMLImageElement) {
        showPhoto(media)
      }
      else {
        display.replaceChildren(media)
        // The video remains playable if the optional frame table fails to load.
        const table = await load('selected.csv').then(data => data.text()).catch(() => '')
        if (table && !signal.aborted && !media.error)
          review(media, element('view-hint'), table)
      }
    }
    catch {
      if (signal.aborted)
        return
      display.textContent = file.endsWith('.obj') || file.endsWith('.glb')
        ? '三维预览需要支持 WebGL 2 的浏览器。也可以下载模型，在本地查看。'
        : '暂时无法预览。可以直接下载文件，在本地查看。'
    }
  }

  views.replaceChildren()
  views.hidden = previews[project].length <= 1
  for (const [file, label] of previews[project]) {
    const option = document.createElement('button')
    option.type = 'button'
    option.textContent = label
    option.onclick = () => preview(file, label, option)
    views.append(option)
  }
  views.querySelector('button')?.click()
  if (!editor) {
    const name = catalog[project].bundle
    download.hidden = false
    download.disabled = false
    download.textContent = '下载全部 · ZIP'
    download.onclick = async () => {
      download.disabled = true
      note('task-warning')
      try {
        const blob = await load(name)
        if (!control.signal.aborted)
          save(blob, `${catalog[project].name}-${ref}-${name}`)
      }
      catch (error) {
        if (!control.signal.aborted)
          note('task-warning', errorText(error))
      }
      finally {
        if (!control.signal.aborted)
          download.disabled = false
      }
    }
  }
  return () => {
    control.abort()
    if (overlay.open)
      expanded(false)
    overlay.oncancel = null
    expand.onclick = null
    active.abort()
    files.clear()
    views.replaceChildren()
    display.replaceChildren()
    download.onclick = null
    download.hidden = true
  }
}
