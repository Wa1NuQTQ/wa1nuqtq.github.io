const directions: Record<string, string> = {
  up_right: '右上',
  up: '上',
  up_left: '左上',
  right: '右',
  center: '正中',
  left: '左',
  down_right: '右下',
  down: '下',
  down_left: '左下',
}

// The service always submits clip.mp4. The exported table has fixed names,
// numeric measurements and status flags. One frame may represent several cells.
export function gazeFrames(csv: string) {
  const [header, ...rows] = csv.trim().split(/\r?\n/).map(row => row.split(','))
  const position = header.indexOf('position')
  const time = header.indexOf('time_s')
  const frame = header.indexOf('frame_index')
  const status = header.indexOf('selection')
  const items = []
  for (const row of rows) {
    const direction = row[position]
    const kind = row[status]
    if (!Object.hasOwn(directions, direction) || kind === 'missing')
      continue
    const seconds = Number(row[time])
    if (!row[time] || !Number.isFinite(seconds) || seconds < 0 || !/^\d+$/.test(row[frame]))
      continue
    const tag = kind === 'approximate' ? ' · 近似' : kind === 'head_approximate' ? ' · 头部坐标近似' : ''
    const label = `${directions[direction]}${tag} · 第 ${row[frame]} 帧 · ${seconds} 秒`
    items.push({ direction, label, seconds })
  }
  return items
}

export function review(video: HTMLVideoElement, hint: HTMLElement, csv: string) {
  const frames = gazeFrames(csv)
  if (!frames.length)
    return
  const select = document.createElement('select')
  select.setAttribute('aria-label', '按受试者的视线方向跳到选帧')
  select.disabled = !video.readyState
  video.onloadedmetadata = () => {
    select.disabled = false
  }
  select.add(new Option('跳到九宫格选帧（以受试者为准）', ''))
  for (const item of frames)
    select.add(new Option(item.label, item.direction))
  select.onchange = () => {
    const selected = frames[select.selectedIndex - 1]
    if (!selected)
      return
    video.pause()
    // The CSV rounds to milliseconds. Seek inside the frame, not just before
    // its boundary. Processed video is at most 30 fps.
    video.currentTime = selected.seconds + 0.008
  }
  video.onplay = () => {
    select.selectedIndex = 0
  }
  video.onseeked = () => {
    const selected = frames[select.selectedIndex - 1]
    if (selected && Math.abs(video.currentTime - selected.seconds) > 0.03)
      select.selectedIndex = 0
  }
  hint.replaceChildren(select)
  hint.hidden = false
}
