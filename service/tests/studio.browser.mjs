// Run after demo:build. The test owns its port, ledger and queue and never
// launches the reconstruction project or contacts an external host.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { serve } from '../server.mjs'
import { pricing } from '../src/pricing.ts'
import { Store } from '../store.mjs'
import { fixture } from './head.mjs'

test('OneCap 工作台从选图到下载', { timeout: 120000 }, async (t) => {
  const state = await mkdtemp(join(tmpdir(), 'onecap-ui-'))
  const release = Promise.withResolvers()
  const modes = []
  const photo = async width => ({
    name: `${width}.png`,
    mimeType: 'image/png',
    buffer: await sharp({ create: { width, height: 300, channels: 3, background: '#cdc5ab' } }).png().toBuffer(),
  })
  const photos = await Promise.all([300, 320, 340].map(photo))
  // Leave vertices 25.5 cm below the crown for the default collar.
  const model = await fixture(photos[0].buffer, 0.255).bytes()
  const app = await serve({ state, port: 0, enabled: ['onecap'], dist: resolve('service/dist') }, async (_, project, folder, signal, mode, stage) => {
    modes.push(mode)
    stage('geometry')
    await release.promise
    await mkdir(join(folder, 'result'), { recursive: true })
    await writeFile(join(folder, 'result', 'head.glb'), model)
  })
  const store = new Store(state)
  let browser
  t.after(async () => {
    release.resolve()
    await browser?.close()
    await app.stop()
    store.close()
    await rm(state, { recursive: true, force: true })
  })

  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const url = `http://127.0.0.1:${app.port}/`
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const requests = []
  await page.route(/^https?:/, (route) => {
    const target = route.request().url()
    if (!target.startsWith(url)) {
      errors.push('外部请求')
      return route.abort()
    }
    requests.push(target.slice(url.length))
    return route.continue()
  })
  page.setDefaultTimeout(18000)
  const click = selector => page.locator(selector).click()
  const close = () => page.keyboard.press('Escape')
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height })
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  }
  await page.goto(url)
  await page.waitForSelector('#wallet:enabled')
  assert(!requests.some(path => /three[.-]|turntable-angles|\.mp4$/.test(path)))
  await click('[data-look="compare"]')
  await page.focus('#sample-split input')
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.inputValue('#sample-split input'), '51')
  await click('#source-photo')
  await page.waitForSelector('#photo-compare[open]')
  await close()
  for (const width of [320, 390, 522, 768, 1024])
    await resize(width, 800)
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await resize(390, 844)
  const actionInView = () => page.locator('#submit-job').evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return rect.top >= 0 && rect.bottom <= window.innerHeight
  })
  assert(await actionInView())
  await page.evaluate(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
  await page.focus('#angle')
  await page.keyboard.press('ArrowRight')
  await page.waitForSelector('#sample-angles:visible')
  assert(!requests.some(path => path.endsWith('.mp4')))
  await click('#reset-demo')

  const chooser = page.waitForEvent('filechooser')
  await click('#submit-job')
  await (await chooser).setFiles(photos)
  await page.waitForSelector('[data-tier=triple][aria-pressed=true]')
  assert(await actionInView())
  await click('[data-slot=front] .pick')
  await page.locator('#position-buttons button').nth(1).click()
  await close()
  await page.waitForFunction(() => document.querySelector('[data-slot=front] .preview').naturalWidth === 320)
  await click('#choose-delivery')
  await click('#delivery-options input[value=obj]')
  await click('#apply-delivery')

  await click('#submit-job')
  await click('#claim-code')
  await page.waitForSelector('#short-id:visible')
  const id = await page.textContent('#short-id')
  assert.equal(await page.inputValue('#recharge-points'), String(pricing.triple))
  await click('#copy-request')
  await page.waitForSelector('#copied-request:visible')
  const copy = await page.evaluate(() => navigator.clipboard.readText())
  assert(copy.includes(id) && !copy.includes('WC-'))
  assert.equal(await page.textContent('#full-code'), '')
  store.recharge({ id, value: pricing.triple, amountJiao: 0, expected: store.list()[0], requestId: randomUUID() })
  await click('#refresh-balance')
  await page.waitForSelector('#balance-notice:visible')
  await close()
  await click('#submit-job')
  assert.equal(await page.locator('#review-photos img').count(), 3)
  assert(await page.isDisabled('#confirm-submit'))
  await page.check('#authorized')
  assert(await page.isDisabled('#confirm-submit'))
  await page.check('#paid')
  assert(!requests.includes('api/jobs'))
  await click('#confirm-submit')
  await page.waitForSelector('#steps li.current')
  assert.equal(await page.textContent('#phase'), '重建几何')
  assert.equal(await page.locator('#steps .complete').count(), 1)
  release.resolve()

  await page.waitForSelector('#toggle-reference:visible')
  assert.equal(await page.locator('#formats input:checked').count(), 2)
  await click('#toggle-reference')
  await page.locator('#reference-angles button').nth(2).click()
  await resize(1200, 840)
  await close()
  await page.waitForSelector('#full-preview', { state: 'hidden' })
  assert.equal(await page.getAttribute('#reference-image', 'src'), null)
  await click('[data-mode=wire]')
  await click('[data-mode=compare]')
  await click('#display .view-tools')
  await click('[data-swatch=grid]')
  await click('[data-angle="90"]')
  await click('#display .texture')
  await page.waitForFunction(() => document.getElementById('map-size').textContent.includes('300 × 300'))
  await close()
  await click('#full-body')
  await page.waitForSelector('#tailor:visible')
  await click('#tailor [data-color="#b46244"]')
  await click('#head-only')
  await page.waitForSelector('#tailor', { state: 'hidden' })
  const file = page.waitForEvent('download')
  await click('#download')
  assert((await file).suggestedFilename().endsWith('.zip'))
  await click('#exit-studio')
  await click('#history')
  await page.waitForSelector('#jobs [data-state=done]')
  assert.deepEqual(modes, ['front-left-right'])
  assert.equal(requests.filter(path => path === 'api/jobs').length, 1)
  assert.equal(store.list()[0].remaining, 0)
  assert.deepEqual(errors, [])
})
