import type { HTMLElement } from 'node-html-parser'
import { createHash } from 'node:crypto'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { join, posix } from 'node:path'
import process from 'node:process'
import glob from 'fast-glob'
import { parse } from 'node-html-parser'
import sharp from 'sharp'
import { renderArticles } from './render'

// Only add a display size when it saves a download. The viewer always has the original src.
async function screenSizes(dist: string, img: HTMLElement) {
  const src = posix.normalize(decodeURIComponent(img.getAttribute('src')!))
  const path = join(dist, src)
  const { size } = await stat(path)
  if (size < 256 * 1024 || img.hasAttribute('srcset'))
    return ''

  // The reading column is at most 46rem. Some lecture slides use a narrower slot.
  const slot = Math.min(736, Number(img.getAttribute('width')) || 736)
  const source = sharp(path)
  const info = await source.metadata()
  if (info.pages || info.width < 1.5 * slot)
    return ''

  const choices: string[] = []
  for (const ratio of [1.15, 2]) {
    const width = Math.round(slot * ratio)
    if (width * 1.25 > info.width)
      break

    const data = await source.clone().resize(width).webp({ lossless: true, effort: 2 }).toBuffer()
    if (data.length > size * 0.82)
      break

    const hash = createHash('sha256').update(data).digest('hex').slice(0, 16)
    const url = `/_astro/view-${hash}.webp`
    await writeFile(join(dist, url), data)
    choices.push(`${url} ${width}w`)
  }
  if (!choices.length)
    return ''

  if (choices.length === 1)
    choices.push(`${encodeURI(src)} ${info.width}w`)
  return ` srcset="${choices.join(', ')}" sizes="min(89vw, ${slot}px)" data-original-size="${info.width}x${info.height}"`
}

async function prepareReadingImages(dist: string) {
  const diagrams: string[] = []
  const covers = new Map<string, string>()
  for (const page of await glob('**/posts/**/index.html', { cwd: dist })) {
    const path = join(dist, page)
    let html = await readFile(path, 'utf8')
    const article = parse(html)
    const cover = article.querySelector('meta[property="og:image"]')?.getAttribute('content')
    if (cover && article.querySelector('.reader'))
      covers.set(`/${page.slice(0, -'index.html'.length)}`, decodeURIComponent(new URL(cover).pathname))
    if (article.querySelector('pre.mermaid:not([data-processed])'))
      diagrams.push(page)
    const pictures = article.querySelectorAll('#post-content img').filter((image) => {
      const src = image.getAttribute('src')
      return src?.startsWith('/images/') && /\.(?:png|jpe?g|webp)$/i.test(src)
    })
    // Insert attributes from the end without reserializing inline SVG, math or scripts.
    for (let i = pictures.length - 1; i >= 0; i--) {
      const img = pictures[i]
      let attrs = await screenSizes(dist, img)
      if (i === 0 && !img.hasAttribute('fetchpriority'))
        attrs += ' fetchpriority="high"'
      if (i > 0 && !img.hasAttribute('loading'))
        attrs += ' loading="lazy"'
      if (attrs) {
        const at = img.range[0] + 4
        html = html.slice(0, at) + attrs + html.slice(at)
      }
    }
    if (pictures.length)
      await writeFile(path, html)
  }
  await renderArticles(dist, diagrams, covers)
}

prepareReadingImages('dist').catch((error) => {
  console.error(error)
  process.exitCode = 1
})
