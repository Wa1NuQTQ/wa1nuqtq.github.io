import { posix } from 'node:path'
import sharp from 'sharp'
import { SKIP, visit } from 'unist-util-visit'

function element(tagName, children, properties = {}) {
  return { type: 'element', tagName, properties, children }
}

function text(value) {
  return { type: 'text', value }
}

// Soft line breaks separate images and captions but don't affect their contents.
function content(node) {
  return node.children.filter(child => child.tagName !== 'br' && (child.type !== 'text' || child.value.trim()))
}

// Files in public/ bypass Astro's image pipeline. Reserve space before loading.
async function sizeFigure(image, maxHeight) {
  const { src, width, height } = image
  if (!src?.startsWith('/images/') || (width && height))
    return
  const path = posix.normalize(decodeURIComponent(src.split(/[?#]/, 1)[0]))
  const size = await sharp(`public${path}`).metadata()
  const scale = width ? width / size.width : height ? height / size.height : Math.min(1, maxHeight / size.height)
  image.width = Math.round(size.width * scale)
  image.height = Math.round(size.height * scale)
  image.decoding ??= 'async'
}

function figure(media, caption) {
  const alt = media.properties.alt
  const label = caption ?? (alt && !alt.startsWith('_') ? [text(alt)] : [])
  return element('figure', label.length ? [media, element('figcaption', label)] : [media])
}

// A linked poster remains a playable link in plain Markdown readers and feeds.
function videoFromLink(link) {
  const [poster] = link.children
  const { href, title } = link.properties
  if (link.children.length !== 1 || poster?.tagName !== 'img' || !/\.mp4(?:#loop)?$/i.test(href))
    return
  const { src, alt, width, height } = poster.properties
  const loop = href.endsWith('#loop')
  const url = href.replace(/#loop$/, '')
  return element('video', [
    element('source', [], { src: url, type: 'video/mp4' }),
    element('a', [text(title || alt || '观看视频')], { href: url }),
  ], {
    poster: src,
    width,
    height,
    ariaLabel: alt,
    controls: true,
    playsInline: true,
    preload: 'none',
    loop,
    muted: loop,
  })
}

// Recognise only media-only paragraphs. Mixed prose keeps its normal inline layout.
function mediaBlock(items) {
  const [first, separator, last, caption] = items
  if (first?.tagName === 'a' && (items.length === 1 || (items.length === 2 && separator.tagName === 'em'))) {
    const video = videoFromLink(first)
    return video && figure(video, separator?.children)
  }
  if (first?.tagName !== 'img')
    return

  // Two images with a single caption, optionally separated by ↔ for a slider.
  if (separator?.value?.trim() === '↔' && last?.tagName === 'img'
    && (items.length === 3 || (items.length === 4 && caption.tagName === 'em'))) {
    const compare = element('walnut-compare', [first, last], {
      className: ['no-heti'],
      role: 'group',
      ariaLabel: `拖动分界线，对比${first.properties.alt}和${last.properties.alt}`,
    })
    return figure(compare, caption?.children)
  }
  if (items.length === 3 && separator.tagName === 'img' && last.tagName === 'em')
    return figure(element('div', [first, separator], { className: ['figure-pair'] }), last.children)

  const figures = []
  for (let i = 0; i < items.length; i++) {
    const image = items[i]
    if (image.tagName !== 'img')
      return
    const label = items[i + 1]?.tagName === 'em' ? items[++i].children : undefined
    figures.push(figure(image, label))
  }
  return figures.length === 1 ? figures[0] : element('div', figures, { className: ['figure-grid'] })
}

function isDiagram(node) {
  return node.tagName === 'pre' && node.properties.className?.includes('mermaid')
}

export function rehypeImageProcessor() {
  return async (tree, file) => {
    const diagramImages = new Set()
    const images = []
    // Keep slides readable on laptops. Width and height also reserve their
    // space before a lazy image loads, including above a chapter link.
    const maxHeight = file.dirname?.endsWith('/study') ? 512 : Infinity
    visit(tree, 'element', (node) => {
      if (node.tagName === 'img') {
        if (images.length)
          node.properties.loading ??= 'lazy'
        images.push(sizeFigure(node.properties, maxHeight))
      }
      if (isDiagram(node)) {
        const source = node.children.map(child => child.value ?? '').join('')
        for (const [, path] of source.matchAll(/\bimg:\s*["'](\.\.?\/[^"'\r\n]+)["']/g))
          diagramImages.add(path)
      }
    })
    await Promise.all(images)

    // Keep the Markdown path so Mermaid can reuse Astro's resolved image URL.
    if (diagramImages.size) {
      visit(tree, 'element', (node) => {
        if (node.tagName === 'img' && diagramImages.has(node.properties.src))
          node.properties['data-mermaid-image'] = node.properties.src
      })
    }

    let firstVideo = true
    visit(tree, 'element', (node, index, parent) => {
      if (node.tagName !== 'p')
        return
      const block = mediaBlock(content(node))
      if (!block)
        return
      if (firstVideo && block.children[0].tagName === 'video') {
        if (file.stem)
          block.properties.id = `${file.stem.toLowerCase()}-demo`
        firstVideo = false
      }
      if (parent.properties?.className?.includes('gallery-container')) {
        const slides = block.tagName === 'figure' ? [block] : block.children
        for (const slide of slides)
          slide.properties.className = ['gallery-item']
        parent.children.splice(index, 1, ...slides)
        return SKIP
      }
      parent.children[index] = block
      return SKIP
    })

    // A fenced diagram can have the same italic caption as an image.
    const blocks = tree.children
    let firstDiagram = true
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i]
      if (block.tagName === 'ol') {
        const steps = block.children.filter(child => child.tagName === 'li')
        if (steps.length && steps.every(step => step.children.some(isDiagram))) {
          block.properties.className = ['diagram-steps', 'no-heti']
          for (const step of steps)
            step.properties.className = ['network-stage']
        }
      }
      if (!isDiagram(block))
        continue
      let next = i + 1
      while (blocks[next]?.type === 'text' && !blocks[next].value.trim())
        next++
      const after = blocks[next]
      const caption = after?.tagName === 'p' && after.children.length === 1 && after.children[0].tagName === 'em'
        ? after.children[0].children
        : undefined
      const diagram = figure(block, caption)
      diagram.properties.className = ['diagram', 'no-heti']
      if (firstDiagram && file.stem)
        diagram.properties.id = `${file.stem.toLowerCase()}-flow`
      firstDiagram = false
      blocks.splice(i, caption ? next - i + 1 : 1, diagram)
    }
  }
}
