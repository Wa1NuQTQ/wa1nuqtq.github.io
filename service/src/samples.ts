import type { ExportFormat } from './deliverables'
import type { Pose, Take } from './pose'
import { button, element, readModel } from './request'
import { sampleMarks } from './sample-marks'

// Only shared between the light and high-resolution copies of the same
// sample. Returning to the shelf or changing portraits discards the edits.
export interface TrialEdits {
  look?: {
    whole: boolean
    height: string
    build: string
    shade: string
    hair: boolean
    dye: string
    custom: string
    light: boolean
    formats: ExportFormat[]
  }
  motion?: { take: Take, pose: Pose, cursor: number, example: boolean, clip?: Blob }
}

function cover(image: HTMLImageElement) {
  if (!image.src) {
    image.onload = () => image.classList.add('ready')
    image.src = image.dataset.src!
  }
  return image.src
}

export function sampleShelf(open: (item: HTMLElement) => void) {
  const list = element('samples')
  const rail = list.querySelector<HTMLElement>('.sample-list')!
  const views = list.querySelectorAll<HTMLButtonElement>('[data-sample-view]')
  const cards = Array.from(list.querySelectorAll<HTMLElement>('[data-sample]'))
  const dots = list.querySelectorAll<HTMLButtonElement>('.sample-dots button')
  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  const high = new URLSearchParams(document.documentElement.dataset.samples?.replaceAll(',', '&'))

  button('sample-jump').onclick = () => {
    list.scrollIntoView({ block: 'start', behavior })
    views[0].focus({ preventScroll: true })
  }
  button('about-samples').onclick = () => element<HTMLDialogElement>('sample-info').showModal()
  for (const option of views) {
    const view = option.dataset.sampleView!
    const prepare = () => {
      list.querySelectorAll<HTMLImageElement>(`.cover-${view}`).forEach(cover)
    }
    option.onpointerenter = option.onfocus = prepare
    option.onclick = () => {
      prepare()
      list.dataset.angle = view
      for (const other of views)
        other.setAttribute('aria-pressed', String(other === option))
    }
  }
  cards.forEach((card, i) => {
    const name = card.dataset.sample
    const path = `/samples/OneCap-${name}.glb`
    const size = Number(high.get(path))
    const link = card.querySelector<HTMLAnchorElement>('.sample-file')!
    if (size) {
      card.dataset.high = path
      link.href = path
      link.download = path.slice(9)
      link.querySelector('span')!.textContent = `高精 GLB · ${Math.round(size / 1000000)} MB`
      link.setAttribute('aria-label', `下载 ${name} 高精 GLB`)
    }
    card.querySelector<HTMLButtonElement>('.sample-start')!.onclick = () => open(card)
    dots[i].onclick = () => card.scrollIntoView({ block: 'nearest', inline: 'center', behavior })
  })
  rail.onscroll = () => {
    const x = rail.getBoundingClientRect().left + rail.clientWidth / 2
    const distance = cards.map(card => Math.abs(card.getBoundingClientRect().left + card.clientWidth / 2 - x))
    const current = distance.indexOf(Math.min(...distance))
    dots.forEach((dot, i) => dot.setAttribute('aria-pressed', String(current === i)))
  }
}

export async function trialModel(item: HTMLElement, high: boolean, signal: AbortSignal, progress: (value: number) => void) {
  const image = cover(item.querySelector<HTMLImageElement>('.cover-photo')!)
  async function file(url: string, name: string, mesh = false) {
    const response = await fetch(url, { signal, credentials: 'omit' })
    if (!response.ok)
      throw new Error('未找到样品')
    const data = await readModel(response, mesh ? progress : undefined)
    return new File([data], name, { type: data.type })
  }
  const [local, environment] = await Promise.all([
    file(high ? item.dataset.high! : item.dataset.src!, `${item.dataset.sample}.glb`, true),
    item.dataset.hdr ? file(item.dataset.hdr, 'Juniper.hdr').catch(() => undefined) : undefined,
  ])
  signal.throwIfAborted()
  const original = element<HTMLAnchorElement>('sample-original')
  const link = item.querySelector<HTMLAnchorElement>('.sample-file')!
  if (high) {
    const url = URL.createObjectURL(local)
    original.href = url
    signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
  }
  else {
    original.href = link.href
  }
  original.download = link.download
  original.querySelector('span')!.textContent = `下载${link.textContent!.trim()}`
  return { local, environment, references: [{ file: image, angle: 0, label: '合成示例原图', marks: sampleMarks(item.dataset.sample!) }] }
}
