import type { Balance } from './request'
import { catalog, photoMP, videoSeconds } from './catalog'
import { button, element, input, note } from './request'

// Decode large photos in sequence. Reordering the eight tiles only needs the
// small previews. The original files stay untouched for submission.
async function thumbnail(image: HTMLImageElement, file: File) {
  const scale = 480 / Math.max(image.naturalWidth, image.naturalHeight)
  if (scale >= 1)
    return file
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.naturalWidth * scale)
  canvas.height = Math.round(image.naturalHeight * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx)
    return file
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>(resolve => canvas.toBlob(data => resolve(data ?? file)))
}

export function uploader(send: (files: File[]) => void) {
  const form = element<HTMLFormElement>('upload')
  const picker = input('file-input')
  const drop = element('drop')
  const previews = element('previews')
  const authorized = input('authorized')
  const paid = input('paid')
  const start = button('submit-job')
  const thumbnails = new WeakMap<File, Blob>()
  let files: File[] = []
  let urls: string[] = []
  let count = 1
  let max = 0
  let video = false
  let version = 0
  let decoding = false
  let blocked = false

  function valid() {
    start.disabled = blocked || decoding || files.length !== count || !authorized.checked || (paid.required && !paid.checked)
    return !start.disabled
  }

  function release() {
    previews.replaceChildren()
    urls.forEach(url => URL.revokeObjectURL(url))
    urls = []
  }

  function draw() {
    release()
    note('upload-warning')
    previews.hidden = !files.length
    previews.classList.toggle('many', count > 1)
    element('empty-drop').hidden = !!files.length
    button('clear').hidden = !files.length
    button('choose').hidden = count > 1 && files.length === count
    button('choose').textContent = (files.length === count ? '更换' : files.length ? '继续添加' : '选择') + (video ? '视频' : '照片')

    files.forEach((file, i) => {
      const url = URL.createObjectURL(thumbnails.get(file) ?? file)
      urls.push(url)
      const frame = document.createElement('div')
      if (video) {
        const player = document.createElement('video')
        player.controls = true
        player.playsInline = true
        player.muted = true
        player.preload = 'metadata'
        player.setAttribute('aria-label', '本地视频预览')
        player.onerror = () => {
          if (player.isConnected)
            note('upload-warning', '浏览器无法预览这段视频，提交前请确认格式。')
        }
        player.src = url
        frame.append(player)
      }
      else {
        const image = new Image()
        image.alt = count > 1 ? `第 ${i + 1} 张照片` : '本地照片预览'
        image.src = url
        if (count > 1) {
          const reference = document.createElement('button')
          reference.type = 'button'
          reference.className = 'reference'
          reference.setAttribute('aria-label', i ? `把第 ${i + 1} 张设为正脸参考` : '正脸参考图')
          reference.setAttribute('aria-pressed', String(!i))
          reference.append(image)
          reference.onclick = () => {
            files.unshift(...files.splice(i, 1))
            draw()
            previews.querySelector('button')?.focus()
          }
          const cut = document.createElement('button')
          cut.type = 'button'
          cut.className = 'cut'
          cut.textContent = '×'
          cut.setAttribute('aria-label', `移除第 ${i + 1} 张照片`)
          cut.onclick = () => {
            files.splice(i, 1)
            draw()
            button('choose').focus()
          }
          frame.append(reference, cut)
        }
        else {
          frame.append(image)
        }
      }
      previews.append(frame)
    })
    note('selection-note', !files.length
      ? (video ? `MP4 / MOV · ${max} MB 以内 · 1 至 ${videoSeconds} 秒 · 最高 1080p` : `JPG / PNG · 每张不超过 ${max} MB`)
      : count > 1 ? `已选 ${files.length} / ${count} 张，点照片可设为正脸参考。` : `${files[0].name} · ${(files[0].size / 1048576).toFixed(1)} MB`)
    valid()
  }

  async function decode(next: File[], current: number) {
    if (count === 1 ? next.length !== 1 : files.length + next.length > count)
      return note('upload-warning', count === 1 ? '只需要一个文件。' : `还可以添加 ${count - files.length} 张照片。`)
    for (const f of next) {
      if (current !== version)
        return
      if (f.size <= 0 || f.size > max * 1048576)
        return note('upload-warning', `请选择非空且不超过 ${max} MB 的文件。`)
      if (video) {
        if (!/\.(?:mp4|mov)$/i.test(f.name))
          return note('upload-warning', '请选择 MP4 或 MOV 视频。')
      }
      else {
        if (!/\.(?:jpe?g|png)$/i.test(f.name))
          return note('upload-warning', '请选择 JPG 或 PNG 照片。')
        const url = URL.createObjectURL(f)
        try {
          const prefix = new Uint8Array(await f.slice(0, 4).arrayBuffer())
          if (!(prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255) && prefix.join() !== '137,80,78,71')
            return note('upload-warning', '请选择 JPG 或 PNG 照片。')
          const img = new Image()
          img.src = url
          await img.decode()
          if (current !== version)
            return
          if (Math.min(img.naturalWidth, img.naturalHeight) < 256 || Math.max(img.naturalWidth, img.naturalHeight) > 10000 || img.naturalWidth * img.naturalHeight > photoMP * 1000000)
            return note('upload-warning', `照片的短边至少 256 像素，总像素不超过 ${photoMP} 百万。`)
          if (count > 1)
            thumbnails.set(f, await thumbnail(img, f))
        }
        catch {
          if (current === version)
            note('upload-warning', '有照片无法打开，请重新导出 JPG 或 PNG。')
          return
        }
        finally {
          URL.revokeObjectURL(url)
        }
      }
    }
    if (current !== version)
      return
    files = count === 1 ? next : files.concat(next)
    draw()
  }

  async function select(list: FileList) {
    if (!list.length || decoding)
      return
    const current = ++version
    decoding = true
    drop.inert = true
    valid()
    try {
      await decode(Array.from(list), current)
    }
    finally {
      if (current === version) {
        decoding = false
        drop.inert = false
        valid()
      }
    }
  }

  picker.onchange = () => {
    if (picker.files)
      void select(picker.files)
    picker.value = ''
  }
  button('choose').onclick = () => picker.click()
  button('clear').onclick = () => {
    files = []
    draw()
    button('choose').focus()
  }
  authorized.onchange = paid.onchange = valid
  drop.ondragover = (e) => {
    e.preventDefault()
    drop.classList.add('drag')
  }
  drop.ondragleave = (e) => {
    if (!drop.contains(e.relatedTarget as Node | null))
      drop.classList.remove('drag')
  }
  drop.ondrop = (e) => {
    e.preventDefault()
    drop.classList.remove('drag')
    if (e.dataTransfer)
      void select(e.dataTransfer.files)
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    if (valid())
      send(files)
  }

  function clear() {
    ++version
    drop.inert = false
    decoding = false
    release()
    form.reset()
    files = []
    picker.value = ''
    drop.classList.remove('drag')
  }
  function updateBalance(balance: Balance, reason = '') {
    const until = balance.expires && new Date(balance.expires).toLocaleString('zh-CN', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
    note('balance', `剩余 ${balance.remaining} 次${until ? ` · ${until} 到期` : ''}`)
    note('usage-note', reason)
    blocked = !!reason
    valid()
  }

  function show(balance: Balance) {
    clear()
    const spec = catalog[balance.project]
    count = spec.count
    max = spec.fileMiB
    video = balance.project === 'eyegaze'
    picker.accept = video ? 'video/mp4,video/quicktime,.mp4,.mov' : 'image/jpeg,image/png,.jpg,.jpeg,.png'
    picker.multiple = count > 1
    paid.required = balance.project === 'onecap'
    element('paid-disclosure').hidden = !paid.required
    updateBalance(balance)
    note('project-title', spec.title)
    note('project-hint', spec.hint)
    note('deliverable', `完成后可下载${spec.output}。`)
    note('drop-guide', `拖入 ${spec.input}，或从设备选择`)
    draw()
  }
  return { show, clear, updateBalance }
}
