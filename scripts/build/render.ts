import type { Page } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join, posix } from 'node:path'
import process from 'node:process'
import { parse } from 'node-html-parser'
import { chromium } from 'playwright'

const origin = 'https://walnut.invalid'

// Compose the share images from the archive, without a second list of post titles or icons.
async function renderCovers(page: Page, dist: string, covers: Map<string, string>) {
  await page.setViewportSize({ width: 1200, height: 630 })
  await page.goto(`${origin}/posts/index.html`)
  await page.addStyleTag({ path: 'scripts/build/share.css' })
  const paths = await page.evaluate(() => {
    const brand = document.querySelector('#site-title-link')!
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.entries a'))
    document.body.replaceChildren()
    return links.map((link) => {
      const card = document.createElement('div')
      card.className = 'share-card'
      const time = link.querySelector('time')!
      time.textContent = time.dateTime.replaceAll('-', '.')
      card.append(brand.cloneNode(true), ...link.querySelectorAll('.plate, h2, h3, .meta'))
      document.body.append(card)
      return decodeURIComponent(link.pathname)
    })
  })
  await page.evaluate(() => document.fonts.ready)
  for (const [i, path] of paths.entries()) {
    const file = covers.get(path)
    if (!file?.startsWith('/og/') || !file.endsWith('.png'))
      continue
    const card = page.locator('.share-card').nth(i)
    await card.locator('h2, h3').evaluate((title) => {
      for (let size = 66; title.getBoundingClientRect().height > 262 && size >= 34; size -= 2)
        title.style.fontSize = `${size}px`
    })
    await card.screenshot({ path: join(dist, file), animations: 'disabled' })
    console.log(`Rendered ${file}`)
  }
}

// Use the site's own renderer and local fonts so the labels occupy exactly the same space.
// Without Chromium the site keeps the default cards and client-side Mermaid renderer.
export async function renderArticles(dist: string, pages: string[], covers: Map<string, string>) {
  if (!pages.length && !covers.size)
    return
  const executablePath = process.env.CHROME_BIN || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(path => existsSync(path))
  const browser = await chromium.launch({ executablePath }).catch((error) => {
    if (process.env.CHROME_BIN)
      throw error
    console.warn('Chromium unavailable. Keeping client diagrams and default covers.', String(error).split('\n')[0])
  })
  if (!browser)
    return

  try {
    const page = await browser.newPage({ locale: 'zh-CN', serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: 'light' })
    // Intercept every request. No listening port, external assets or analytics calls.
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== origin)
        return route.abort()
      const file = posix.normalize(decodeURIComponent(url.pathname))
      return route.fulfill({ path: join(dist, file) })
    })

    for (const name of pages) {
      const path = join(dist, name)
      let html = await readFile(path, 'utf8')
      const blocks = parse(html).querySelectorAll('pre.mermaid')
      await page.goto(`${origin}/${name}`, { waitUntil: 'domcontentloaded' })
      await page.locator('pre.mermaid[aria-busy], pre.mermaid:not([data-processed], .source)').first().waitFor({ state: 'detached' })
      const svgs = await page.locator('pre.mermaid').evaluateAll(nodes => nodes.map((node, i) => {
        const svg = node.querySelector(':scope > svg[viewBox]')!
        return svg.outerHTML.replaceAll(svg.id, `diagram-${i + 1}`)
      }))
      // Replace these spans only. Re-serializing the entire page can alter KaTeX and inline scripts.
      for (let i = blocks.length - 1; i >= 0; i--) {
        const [start, end] = blocks[i].range
        const open = html.indexOf('>', start)
        html = `${html.slice(0, open)} data-processed="true">${svgs[i]}</pre>${html.slice(end)}`
      }
      await writeFile(path, html)
      console.log(`Rendered ${blocks.length} diagrams in ${name}`)
    }
    if (covers.size)
      await renderCovers(page, dist, covers)
  }
  finally {
    await browser.close()
  }
}
