import type { Project } from './catalog'
import type { Mode } from './pricing'
import { catalog, videoSeconds } from './catalog'
import { button, element, input, note } from './request'
import { checkPhoto } from './upload'

function previewVideo(source: string) {
  const clip = document.createElement('video')
  clip.preload = 'metadata'
  clip.muted = clip.playsInline = true
  clip.src = source
  return clip
}

async function clipInfo(file: File) {
  if (!/\.(?:mp4|mov)$/i.test(file.name) || file.size > catalog.eyegaze.fileMiB * 1024 * 1024)
    throw new Error('请选择 64 MB 以内的 MP4 或 MOV。')
  const url = URL.createObjectURL(file)
  const video = previewVideo(url)
  try {
    // Desktop browsers may not decode the HEVC track of an iPhone MOV.
    // The server checks its real duration, dimensions and codec before billing.
    const decoded = await new Promise<boolean>((resolve) => {
      const timer = setTimeout(resolve, 5000, false)
      video.onloadedmetadata = () => {
        clearTimeout(timer)
        resolve(true)
      }
      video.onerror = () => {
        clearTimeout(timer)
        resolve(false)
      }
    })
    if (!decoded || !Number.isFinite(video.duration))
      return '此浏览器无法预览，提交后检查格式'
    if (video.duration < 1 || video.duration > videoSeconds + 0.1)
      throw new Error('请选择 1 至 60 秒的视频。')
    const { videoWidth: w, videoHeight: h } = video
    if (Math.min(w, h) < 240 || Math.max(w, h) > 1920 || w * h > 1920 * 1080)
      throw new Error('视频短边至少 240 像素，最高 1080p。')
    return `${w} × ${h} · ${video.duration.toFixed(1)} 秒`
  }
  finally {
    video.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}

async function duplicate(file: File, others: File[]) {
  const sameSize = others.filter(item => item.size === file.size)
  if (!sameSize.length)
    return false
  const data = new Uint8Array(await file.arrayBuffer())
  for (const other of sameSize) {
    const bytes = new Uint8Array(await other.arrayBuffer())
    if (bytes.every((byte, i) => byte === data[i]))
      return true
  }
  return false
}

export function intake(project: Exclude<Project, 'onecap'>, update: () => void) {
  const video = project === 'eyegaze'
  const limit = catalog[project].count
  const zone = element('batch')
  const pick = button('batch-pick')
  const picker = input('file-input')
  const guide = element<HTMLDialogElement>('photo-guide')
  const editor = element<HTMLDialogElement>('batch-editor')
  const grid = element('photo-batch')
  const slots = Array.from(zone.querySelectorAll<HTMLDivElement>('.batch-slot'))
  const pauseVideo = () => document.querySelector<HTMLVideoElement>('#display video')?.pause()
  const tip = element('intake-tip').textContent!
  const files: { file: File, url: string }[] = []
  let busy = false
  let serial = 0
  let position = -1
  let drag = -1
  let replace = -1
  let status = ''

  function draw() {
    const count = files.length
    const has = count > 0
    pick.disabled = busy
    pick.hidden = has
    button('clear').hidden = !has && !busy
    element('drop-tip').hidden = has || busy
    if (video) {
      element('clip-card').hidden = !has
      button('replace-clip').disabled = busy
      note('clip-name', files[0]?.file.name)
      note('clip-info', has ? status : '')
      note('intake-tip', has ? `${(files[0].file.size / 1024 / 1024).toFixed(1)} MB` : tip)
    }
    else {
      grid.hidden = !has
      note('intake-tip', has ? `${count} / ${limit} · 点照片可设为正面` : tip)
      slots.forEach((slot, i) => {
        const image = slot.querySelector('img')!
        const item = slot.querySelector<HTMLButtonElement>('.batch-item')!
        const remove = slot.querySelector<HTMLButtonElement>('.batch-remove')!
        const exists = !!files[i]
        remove.hidden = !exists
        item.draggable = exists && !busy
        image.hidden = !exists
        item.disabled = remove.disabled = busy
        item.setAttribute('aria-label', exists ? `查看第 ${i + 1} 张${!i ? '（正面）' : ''}` : '添加照片')
        if (exists)
          image.src = files[i].url
        else
          image.removeAttribute('src')
      })
    }
    update()
  }

  function remove(i: number) {
    URL.revokeObjectURL(files.splice(i, 1)[0].url)
  }

  function clear() {
    serial++
    busy = false
    while (files.length)
      remove(0)
    note('upload-warning')
    if (!video)
      editor.close()
    draw()
  }

  function choose(index = -1) {
    replace = index
    picker.multiple = !video && index < 0
    picker.click()
  }

  async function add(incoming: File[], index = -1) {
    if (busy || !incoming.length || element('desk').hidden)
      return
    if (incoming.length > (index >= 0 ? 1 : limit - files.length)) {
      note('upload-warning', video ? '一次只处理一个视频。' : files.length === limit ? '照片已选齐，点照片可更换。' : `还可以添加 ${limit - files.length} 张照片。`)
      return
    }
    note('upload-warning')
    const token = ++serial
    busy = true
    draw()
    const issues = new Set<string>()
    for (const file of incoming) {
      try {
        if (video) {
          const info = await clipInfo(file)
          if (token !== serial)
            return
          status = info
        }
        else {
          await checkPhoto(file, false)
          if (await duplicate(file, files.filter((_, n) => n !== index).map(item => item.file)))
            throw new Error('已跳过重复的照片。')
        }
        if (token !== serial)
          return
        const photo = { file, url: URL.createObjectURL(file) }
        if (index >= 0 && files[index]) {
          remove(index)
          files.splice(index, 0, photo)
        }
        else {
          files.push(photo)
        }
      }
      catch (error) {
        issues.add(error instanceof Error ? error.message : '文件无法读取。')
      }
      if (token !== serial)
        return
    }
    busy = false
    note('upload-warning', [...issues].join(' '))
    draw()
  }

  button('guide').onclick = () => guide.showModal()
  button('guide-pick').onclick = () => {
    guide.close()
    if (video || files.length < limit)
      choose()
  }
  guide.onbeforetoggle = () => {
    button('guide-pick').textContent = !video && files.length === limit ? '完成' : video ? '选择视频' : '选择照片'
  }
  pick.onclick = () => choose()
  picker.onchange = () => {
    const incoming = Array.from(picker.files || [])
    picker.value = ''
    void add(incoming, video && files.length ? 0 : replace)
  }
  button('clear').onclick = clear
  if (video) {
    button('replace-clip').onclick = () => choose(0)
    if (typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01E')) {
      const record = button('record-clip')
      record.hidden = false
      record.onclick = async () => {
        pauseVideo()
        const { recordVideo } = await import('./record-video')
        recordVideo(file => void add([file], 0))
      }
    }
  }
  else {
    for (const img of document.querySelectorAll('#frame-strip img'))
      element('angle-guide').append(img.cloneNode())
    slots.forEach((slot, index) => {
      const item = slot.querySelector<HTMLButtonElement>('.batch-item')!
      item.onclick = () => {
        if (!files[index])
          return choose()
        position = index
        editor.querySelector('img')!.src = files[index].url
        button('use-front').textContent = index ? '设为正面' : '完成'
        editor.showModal()
      }
      slot.querySelector<HTMLButtonElement>('.batch-remove')!.onclick = () => {
        remove(index)
        note('upload-warning')
        draw()
      }
      item.ondragstart = (event) => {
        drag = index
        event.dataTransfer?.setData('text/plain', String(index))
      }
      item.ondragend = () => {
        drag = -1
      }
      item.ondrop = (event) => {
        if (drag < 0)
          return
        event.preventDefault()
        event.stopPropagation()
        const [file] = files.splice(drag, 1)
        files.splice(index, 0, file)
        zone.classList.remove('dragging')
        drag = -1
        draw()
      }
    })
    button('use-front').onclick = () => {
      editor.close()
      files.unshift(files.splice(position, 1)[0])
      draw()
    }
    button('replace-photo').onclick = () => {
      editor.close()
      choose(position)
    }
  }
  zone.ondragover = (event) => {
    event.preventDefault()
    zone.classList.add('dragging')
  }
  zone.ondragleave = (event) => {
    if (!zone.contains(event.relatedTarget as Node | null))
      zone.classList.remove('dragging')
  }
  zone.ondrop = (event) => {
    event.preventDefault()
    zone.classList.remove('dragging')
    if (drag < 0)
      void add(Array.from(event.dataTransfer?.files || []), video ? 0 : -1)
  }
  document.addEventListener('paste', (event) => {
    if (document.querySelector('dialog[open]') || element('desk').hidden)
      return
    const items = Array.from(event.clipboardData?.files || [])
    if (items.length) {
      event.preventDefault()
      void add(items, video ? 0 : -1)
    }
  })

  return {
    mode: (): Mode => 'front',
    videoUrl: () => video ? files[0]?.url : undefined,
    files: () => files.map(item => item.file),
    ready: () => !busy && files.length === limit,
    busy: () => busy,
    draw,
    clear,
    pick: () => choose(),
    references: () => video ? [] : files.map(({ file }, i) => ({ file, label: `照片 ${i + 1}` })),
    review() {
      const area = element('review-photos')
      if (video) {
        pauseVideo()
        const clip = previewVideo(files[0].url)
        clip.controls = true
        area.replaceChildren(clip)
      }
      else {
        area.replaceChildren(...files.map(({ url }, i) => {
          const img = new Image()
          img.src = url
          img.alt = i ? `照片 ${i + 1}` : '正面照'
          return img
        }))
      }
    },
  }
}
