import type { MapFile } from './exports'
import { previewMaps } from './exports'
import { save } from './finishing'
import { button, element, note } from './request'

const names: Record<string, string> = {
  Skin_BaseColor: '肤色',
  Skin_Normal: '法线',
  Skin_ORM_Specular: 'ORM + 镜面',
  Skin_MetallicRoughness: '金属度与粗糙度',
  left_eye_BaseColor: '左眼',
  right_eye_BaseColor: '右眼',
  diffuse: '漫反射',
  Skin_AO: '环境光遮蔽',
  Skin_Roughness: '粗糙度',
  Skin_Metallic: '金属度',
  Skin_Specular: '镜面',
}

// Keep one full-size image decoded at a time. Channel extraction shares the
// export worker so the inspector shows the very same maps as the download.
export async function gallery(load: () => Promise<Blob>, signal: AbortSignal, diffuse = false) {
  const dialog = element<HTMLDialogElement>('map-gallery')
  const tabs = element('maps')
  const frame = button('map-viewport')
  const photo = frame.querySelector('img')!
  const download = button('save-map')
  const zoom = button('map-zoom')
  const control = new AbortController()
  const lifetime = AbortSignal.any([signal, control.signal])
  let url = ''
  let skin = false
  let dragged = false
  let target: { x: number, y: number } | undefined
  const enlarged = () => frame.getAttribute('aria-pressed') === 'true'
  function close() {
    control.abort()
    dialog.close()
    tabs.replaceChildren()
    frame.onclick = photo.onload = photo.onerror = download.onclick = zoom.onclick = null
    photo.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
  function fit() {
    frame.setAttribute('aria-pressed', 'false')
    zoom.textContent = '原始尺寸'
    frame.scrollTo(0, 0)
  }
  function center(x: number, y: number) {
    frame.setAttribute('aria-pressed', 'true')
    zoom.textContent = '适应窗口'
    frame.scrollTo(x * photo.clientWidth - frame.clientWidth / 2, y * photo.clientHeight - frame.clientHeight / 2)
  }
  function display(file: MapFile, selected: HTMLButtonElement) {
    for (const tab of tabs.querySelectorAll('button'))
      tab.setAttribute('aria-pressed', String(tab === selected))
    const nextSkin = file.path.includes('/Skin_')
    // Keep the same UV point in view while switching skin channels.
    if (skin && nextSkin && enlarged()) {
      target = {
        x: (frame.scrollLeft + frame.clientWidth / 2) / photo.clientWidth,
        y: (frame.scrollTop + frame.clientHeight / 2) / photo.clientHeight,
      }
    }
    else {
      target = undefined
      fit()
    }
    skin = nextSkin
    URL.revokeObjectURL(url)
    url = URL.createObjectURL(file.blob)
    photo.alt = selected.textContent!
    photo.src = url
    note('map-size', '读取中…')
    download.hidden = false
    download.onclick = () => save(file.blob, file.path.split('/').pop()!)
  }
  lifetime.throwIfAborted()
  signal.addEventListener('abort', close, { signal: control.signal })
  dialog.addEventListener('close', close, { signal: control.signal })
  note('map-title', diffuse ? '漫反射贴图' : '头模贴图')
  note('map-size', '正在读取贴图…')
  zoom.hidden = download.hidden = frame.hidden = true
  dialog.showModal()
  photo.onload = () => {
    note('map-size', `${photo.naturalWidth} × ${photo.naturalHeight} px`)
    zoom.hidden = photo.naturalWidth <= frame.clientWidth && photo.naturalHeight <= frame.clientHeight
    if (target && !zoom.hidden)
      center(target.x, target.y)
    else
      fit()
  }
  photo.onerror = () => note('map-size', '暂时无法预览，可保存原图。')
  zoom.onclick = () => enlarged() ? fit() : center(0.5, 0.5)
  // Touch uses the browser's own scroll and inertia.
  let left = 0
  let top = 0
  frame.addEventListener('pointerdown', (event) => {
    dragged = false
    if (event.pointerType !== 'mouse' || event.button || !enlarged())
      return
    frame.setPointerCapture(event.pointerId)
    left = frame.scrollLeft + event.clientX
    top = frame.scrollTop + event.clientY
  }, { signal: lifetime })
  frame.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' && frame.hasPointerCapture(event.pointerId)) {
      dragged = true
      frame.scrollTo(left - event.clientX, top - event.clientY)
    }
  }, { signal: lifetime })
  frame.onclick = (event) => {
    if (zoom.hidden || (event.detail && dragged))
      return
    if (enlarged())
      return fit()
    const rect = photo.getBoundingClientRect()
    const x = event.detail ? (event.clientX - rect.left) / rect.width : 0.5
    const y = event.detail ? (event.clientY - rect.top) / rect.height : 0.5
    center(x, y)
  }
  try {
    const files = diffuse ? [{ path: 'diffuse.png', blob: await load() }] : await previewMaps(await load(), lifetime)
    if (lifetime.aborted)
      return
    frame.hidden = !files.length
    for (const file of files) {
      const tab = document.createElement('button')
      tab.type = 'button'
      const name = file.path.split('/').pop()!.replace(/(?:_\d+)?\.\w+$/, '')
      tab.textContent = names[name] ?? name
      tab.onclick = () => display(file, tab)
      tabs.append(tab)
    }
    if (files.length)
      tabs.querySelector('button')!.click()
    else
      note('map-size', '没有内嵌贴图。')
  }
  catch {
    if (!lifetime.aborted)
      note('map-size', '无法读取贴图，可下载结果在本地查看。')
  }
}
