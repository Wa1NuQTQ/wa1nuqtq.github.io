import { posix } from 'node:path'
import sharp from 'sharp'
import { visit } from 'unist-util-visit'

// Files in public/ bypass Astro's image pipeline. Reserve their space before loading.
async function sizeFigure(image) {
  const { src, width, height } = image
  if (!src?.startsWith('/images/') || (width && height))
    return
  const path = posix.normalize(decodeURIComponent(src.split(/[?#]/, 1)[0]))
  const size = await sharp(`public${path}`).metadata()
  const scale = width ? width / size.width : height ? height / size.height : 1
  image.width = Math.round(size.width * scale)
  image.height = Math.round(size.height * scale)
  image.decoding ??= 'async'
}

function createFigure(imgNode, isInGallery = false) {
  const altText = imgNode.properties?.alt
  const shouldSkipCaption = !altText || altText.startsWith('_')
  if (shouldSkipCaption && !isInGallery) {
    return imgNode
  }

  const children = [imgNode]

  if (!shouldSkipCaption) {
    children.push({
      type: 'element',
      tagName: 'figcaption',
      properties: {},
      children: [{ type: 'text', value: altText }],
    })
  }

  return {
    type: 'element',
    tagName: 'figure',
    properties: isInGallery ? { className: ['gallery-item'] } : {},
    children,
  }
}

export function rehypeImageProcessor() {
  return async (tree) => {
    const diagramImages = new Set()
    const figures = []
    visit(tree, 'element', (node) => {
      if (node.tagName === 'img')
        figures.push(sizeFigure(node.properties))
      if (node.tagName === 'pre' && node.properties?.className?.includes('mermaid')) {
        const source = node.children.map(child => child.value ?? '').join('')
        for (const [, path] of source.matchAll(/\bimg:\s*["'](\.\.?\/[^"'\r\n]+)["']/g)) {
          diagramImages.add(path)
        }
      }
    })
    await Promise.all(figures)
    // Keep the Markdown path so Mermaid can reuse Astro's resolved image URL.
    if (diagramImages.size > 0) {
      visit(tree, 'element', (node) => {
        if (node.tagName === 'img' && diagramImages.has(node.properties?.src)) {
          node.properties['data-mermaid-image'] = node.properties.src
        }
      })
    }

    visit(tree, 'element', (node, index, parent) => {
      // Skip non-paragraph elements, empty paragraphs, and orphaned nodes
      if (node.tagName !== 'p' || !node.children || node.children.length === 0 || !parent) {
        return
      }

      // Collect images from paragraph
      const imgNodes = []
      for (const child of node.children) {
        if (child.tagName === 'img') {
          imgNodes.push(child)
        }
        else if (child.type !== 'text' || child.value.trim() !== '') {
          return // Skip paragraphs with non-image content
        }
      }

      if (imgNodes.length === 0) {
        return
      }

      const isInGallery = parent?.properties?.className?.includes('gallery-container')

      // Gallery container: convert images to figures
      if (isInGallery) {
        const figures = imgNodes.map(imgNode => createFigure(imgNode, true))
        parent.children.splice(index, 1, ...figures)
        return
      }

      // Single image: convert to figure in non-gallery containers
      if (imgNodes.length === 1) {
        const figure = createFigure(imgNodes[0], false)
        if (figure !== imgNodes[0]) {
          // Only replace if conversion happened
          node.tagName = 'figure'
          node.properties = figure.properties
          node.children = figure.children
        }
        return
      }

      // Multiple images: unwrap in non-gallery containers
      parent.children.splice(index, 1, ...imgNodes)
    })
  }
}
