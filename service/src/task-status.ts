import type { Task } from './request'
import { catalog } from './catalog'
import { icon, projectIcons } from './icons'
import { views } from './pricing'
import { element, note } from './request'

export function description(job: Task) {
  return job.project === 'onecap' ? views[job.mode].label : catalog[job.project].title
}

export function timestamp(millis: number) {
  return new Date(millis).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}

// Only keep a small, in-memory crop while this submission is on screen.
// History never requests thumbnails or stores originals in the browser.
export function thumbnail(source: HTMLVideoElement | HTMLImageElement | null) {
  if (!source)
    return
  const video = source instanceof HTMLVideoElement
  const w = video ? source.videoWidth : source.naturalWidth
  const h = video ? source.videoHeight : source.naturalHeight
  const side = Math.min(w, h)
  if (!side || (video ? source.readyState < 2 : !source.complete))
    return
  const image = document.createElement('canvas')
  image.width = image.height = 256
  image.getContext('2d')!.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 256, 256)
  return image
}

export function showThumbnail(image?: HTMLCanvasElement) {
  const box = element('task-image')
  if (image)
    box.replaceChildren(image)
  else
    box.replaceChildren()
}

export function phase(title: string, hint = '', spinning = true, index = -1) {
  const waiting = element('waiting')
  const steps = element('steps').children
  waiting.classList.toggle('still', !spinning)
  // The arc only advances when a stage finishes. It does not estimate time.
  waiting.style.setProperty('--completed', `${100 * Math.max(0, index) / steps.length}%`)
  note('phase', title)
  note('phase-note', hint)
  note('phase-count', index >= 0 ? `阶段 ${index + 1} / ${steps.length}` : '')
}

export function milestones(index = -1) {
  const steps = element('steps')
  steps.hidden = false
  Array.from(steps.children).forEach((step, i) => {
    step.className = i === index ? 'current' : i < index ? 'complete' : ''
    step.setAttribute('aria-current', i === index ? 'step' : 'false')
  })
}

const labels = { queued: '排队中', running: '处理中', failed: '未完成', done: '查看结果' }

function taskRow(job: Task) {
  const row = document.createElement('button')
  row.type = 'button'
  row.dataset.id = job.id
  row.dataset.project = job.project
  const detail = document.createElement('span')
  const name = document.createElement('strong')
  const time = document.createElement('small')
  name.textContent = `${catalog[job.project].name} · ${description(job)}`
  time.textContent = `${timestamp(job.created)} · ${job.ref}`
  detail.append(name, time)
  const status = document.createElement('span')
  status.className = 'job-status'
  row.append(icon(projectIcons[job.project]), detail, status, icon('next'))
  return row
}

export function renderHistory(list: HTMLElement, jobs: Task[], open: (job: Task) => void) {
  const previous = new Map(Array.from(list.querySelectorAll('button'), row => [row.dataset.id, row]))
  if (!previous.size)
    list.replaceChildren()
  jobs.forEach((job, i) => {
    const row = previous.get(job.id) ?? taskRow(job)
    previous.delete(job.id)
    if (row !== list.children[i])
      list.insertBefore(row, list.children[i] ?? null)
    row.dataset.state = job.state
    const stage = job.state === 'running' && catalog[job.project].stages.find(([key]) => key === job.stage)
    const status = row.querySelector('.job-status')!
    const label = stage ? stage[1] : labels[job.state]
    if (status.textContent !== label)
      status.textContent = label
    row.onclick = () => open(job)
  })
  for (const row of previous.values())
    row.remove()
}
