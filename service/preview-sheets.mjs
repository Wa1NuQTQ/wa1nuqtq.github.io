// Regenerate the public angle sheets from a built studio. This uses the same
// viewer and camera as the site, with no credentials, uploads or inference.
import { Buffer } from 'node:buffer'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { chromium } from 'playwright'
import { serve } from './server.mjs'

async function main() {
  const dist = resolve('service/dist')
  const viewer = (await readdir(join(dist, '_astro'))).find(name => /^viewer\.[\w-]+\.js$/.test(name))
  const state = await mkdtemp(join(tmpdir(), 'walnut-preview-'))
  const site = await serve({ state, port: 0, enabled: [], dist }, () => {
    throw new Error('仅渲染公开示例。')
  })
  const base = `http://127.0.0.1:${site.port}`
  let browser
  try {
    browser = await chromium.launch(process.env.VK_ICD_FILENAMES
      ? {
          ignoreDefaultArgs: ['--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'],
          args: ['--enable-gpu', '--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface'],
        }
      : { args: ['--enable-unsafe-swiftshader'] })
    const page = await browser.newPage()
    await page.route('**/*', route => route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort())
    for (const body of [true, false]) {
      await page.goto(base + (body ? '/' : '/swiftcap/'))
      const data = await page.evaluate(render, { body, module: `/_astro/${viewer}` })
      const name = body ? 'body-angles.webp' : 'swift-still.webp'
      await writeFile(join('service/src/media', name), Buffer.from(data.split(',')[1], 'base64'))
    }
  }
  finally {
    await browser?.close()
    await site.stop()
    await rm(state, { recursive: true, force: true })
  }
}

async function render({ body, module }) {
  const { example, viewer } = await import(module)
  const holder = document.createElement('div')
  holder.style.cssText = body ? 'width:539px;height:1123px' : 'width:1280px;height:1000px'
  document.body.append(holder)
  const source = document.getElementById('swift-example')?.dataset.src
  const load = async name => (await fetch(source.replace(/\.zip$/, name === 'mesh.obj' ? '.obj' : '.webp'))).blob()
  const scope = new AbortController()
  const view = body ? await example(holder, scope.signal) : await viewer(holder, false, load, scope.signal)
  const poses = body
    ? Array.from({ length: 36 }, (_, i) => [i * 10, 0])
    : Array.from(document.querySelectorAll('#frame-strip button'), tile => [Number(tile.dataset.angle), Number(tile.dataset.pitch)])
  const [columns, width, height, crop] = body ? [6, 288, 528, 0.88] : [4, 440, 352, 0.915]
  const canvas = document.createElement('canvas')
  canvas.width = width * columns
  canvas.height = height * poses.length / columns
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  for (const [i, pose] of poses.entries()) {
    view.snap(...pose)
    const frame = await createImageBitmap(await view.capture())
    const h = frame.height * crop
    const w = h * width / height
    ctx.drawImage(frame, (frame.width - w) / 2, (frame.height - h) / 2, w, h, i % columns * width, Math.floor(i / columns) * height, width, height)
    frame.close()
  }
  scope.abort()
  return canvas.toDataURL('image/webp', 0.87)
}

void main()
