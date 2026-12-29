// Run after demo:build. The test owns its port, ledger and queue and never
// launches the reconstruction project or contacts an external host.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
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

test('合成试用、摄像头和导出都在页面内完成，不调用重建和充值接口', { timeout: 240000 }, async (t) => {
  const state = await mkdtemp(join(tmpdir(), 'onecap-trial-'))
  const samples = join(state, 'samples')
  await mkdir(samples)
  await copyFile(resolve('service/src/media/trial-juniper.glb'), join(samples, 'OneCap-Juniper.glb'))
  const app = await serve({ state, samples, port: 0, enabled: ['onecap'], dist: resolve('service/dist') }, () => assert.fail('不应运行重建'))
  let browser
  t.after(async () => {
    await browser?.close()
    await app.stop()
    await rm(state, { recursive: true, force: true })
  })
  const url = `http://127.0.0.1:${app.port}/`
  const errors = []
  const requests = []
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  p.setDefaultTimeout(25000)
  p.on('pageerror', error => errors.push(error.message))
  await p.route(/^https?:/, (route) => {
    const req = route.request()
    const path = req.url().slice(url.length)
    if (!req.url().startsWith(url) || (req.method() !== 'GET' && path !== 'api/claim/current')) {
      errors.push(req.url())
      return route.abort()
    }
    requests.push(path)
    return route.continue()
  })
  const click = selector => p.locator(selector).click()
  await p.goto(url)
  await p.waitForSelector('#wallet:enabled')
  assert(await p.evaluate(() => {
    const ids = Array.from(document.querySelectorAll('[id]'), el => el.id)
    return ids.length === new Set(ids).size
  }))
  assert(!requests.some(x => /\.(?:glb|wasm|task)$/.test(x)))
  await click('#sample-jump')
  await click('[data-sample-view=side]')
  await click('[data-sample=Juniper] .sample-start')
  await p.waitForSelector('#open-pose:visible')
  assert.equal(requests.filter(x => x.endsWith('.glb')).length, 1)
  assert(!requests.some(x => /\.(?:wasm|task)$/.test(x)))
  await p.evaluate(() => {
    window.cameraRequests = []
    window.tracks = []
    window.feed = document.createElement('canvas')
    window.feed.width = window.feed.height = 512
    window.sourceImage = document.querySelector('[data-sample=Juniper] .cover-photo')
    const context = window.feed.getContext('2d')
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      window.cameraRequests.push(constraints)
      if (window.permission === 'denied')
        throw new DOMException('Blocked', 'NotAllowedError')
      if (window.permission === 'wait')
        await new Promise(resolve => window.permit = resolve)
      const stream = window.feed.captureStream(25)
      const [track] = stream.getVideoTracks()
      window.tracks.push(track)
      const timer = setInterval(() => {
        if (track.readyState === 'ended')
          return clearInterval(timer)
        context.drawImage(window.sourceImage, 0, 0, 512, 512)
      }, 40)
      return stream
    }
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText(text) {
          window.brief = text
        },
      },
    })
  })
  await click('#open-consult')
  await click('#needs button:nth-child(2)')
  await p.fill('#use-case', 'Blender')
  await click('#copy-brief')
  const brief = await p.evaluate(() => window.brief)
  assert.match(brief, /发型/)
  assert.match(brief, /Juniper/)
  assert.doesNotMatch(brief, /WC-|\/api|blob:|http:/)
  await p.keyboard.press('Escape')
  await click('#toggle-reference')
  await click('#overlay-reference')
  await p.waitForFunction(() => document.querySelector('#reference-image').style.transform.startsWith('matrix'))
  await click('#hide-reference')
  await p.keyboard.press('Escape')
  await click('#open-pose')
  assert.equal(await p.evaluate(() => window.cameraRequests.length), 0)
  await click('#demo-take')
  await p.waitForFunction(() => document.querySelector('#take-progress').valueAsNumber > 0.12)
  await p.fill('#take-progress', '2.95')
  assert.equal(await p.getAttribute('#play-take', 'aria-pressed'), 'false')
  assert.equal(await p.inputValue('[data-channel=blinkL]'), '100')
  await click('#play-take')
  await p.waitForFunction(() => document.querySelector('#take-progress').valueAsNumber > 3.12)
  await click('#play-take')
  assert.equal(await p.evaluate(() => window.cameraRequests.length), 0)
  await click('#clear-take')
  await click('[data-emote="眨眼"]')
  await p.fill('[data-channel=jaw]', '40')
  assert.equal(await p.textContent('[data-channel=jaw]+output'), '40')
  await click('#open-portraits')
  await p.waitForSelector('#save-portraits:enabled')
  assert.equal(await p.locator('[data-portrait]:enabled').count(), 6)
  assert(await p.evaluate(() => Array.from(document.querySelectorAll('[data-portrait] canvas')).every((el) => {
    const ctx = el.getContext('2d')
    return ctx.getImageData(0, 0, 1, 1).data[3] === 0 && ctx.getImageData(el.width / 2, el.height / 2, 1, 1).data[3] === 255
  })))
  await p.keyboard.press('Escape')
  assert.equal(await p.inputValue('[data-channel=jaw]'), '40')
  await p.evaluate(() => window.permission = 'denied')
  await click('#start-camera')
  await p.waitForSelector('#start-camera[aria-pressed=false]')
  assert.match(await p.textContent('#camera-status'), /权限/)
  await p.evaluate(() => window.permission = 'wait')
  await click('#start-camera')
  await click('#close-pose')
  await p.evaluate(() => window.permit())
  await p.waitForFunction(() => window.tracks[0]?.readyState === 'ended')
  await p.evaluate(() => window.permission = 'allow')
  await click('#open-pose')
  await click('#start-camera')
  await p.waitForFunction(() => document.querySelector('#camera-status').textContent.includes('跟随中'))
  assert(await p.evaluate(() => window.cameraRequests.every(v => v.audio === false)))
  await click('#calibrate')
  await p.fill('#intensity input', '120')
  assert.equal(await p.textContent('#intensity output'), '120%')
  assert.equal(await p.getAttribute('#calibrate', 'aria-pressed'), 'true')
  await click('#record-pose')
  await p.waitForTimeout(380)
  await click('[data-emote="微笑"]')
  await p.waitForTimeout(300)
  await click('#record-pose')
  assert(await p.evaluate(() => window.tracks.every(t => t.readyState === 'ended')))
  await p.waitForSelector('#save-animation:visible')
  await click('#close-pose')
  await click('#open-pose')
  await p.waitForSelector('#save-animation:visible')
  await p.fill('#take-progress', '0.12')
  const download = p.waitForEvent('download')
  await click('#save-animation')
  const asset = await download
  assert.equal(asset.suggestedFilename(), 'OneCap-motion.glb')
  assert.equal(await asset.failure(), null)
  await click('#start-camera')
  await p.waitForFunction(() => window.tracks.length === 3)
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
  })
  assert(await p.evaluate(() => window.tracks.every(t => t.readyState === 'ended')))
  assert.equal(await p.getAttribute('#start-camera', 'aria-pressed'), 'false')
  for (const [tool, dialog] of [['.texture', '#map-gallery'], ['.sheet', '#contact-sheet']]) {
    await click('#start-camera')
    await p.waitForFunction(() => window.tracks.at(-1)?.readyState === 'live')
    await click(`#display ${tool}`)
    await p.waitForSelector(`${dialog}[open]`)
    assert(await p.evaluate(() => window.tracks.every(t => t.readyState === 'ended')))
    await p.keyboard.press('Escape')
  }
  const attempts = await p.evaluate(() => window.cameraRequests.length)
  assert.equal(attempts, 6)
  await click('#close-pose')
  await click('[data-dye="#754734"]')
  await click('#full-body')
  await p.waitForSelector('#tailor:visible')
  await click('#sample-quality')
  await p.waitForSelector('#tailor:visible')
  assert.match(await p.textContent('#task-note'), /高精/)
  assert.equal(await p.getAttribute('[data-dye="#754734"]', 'aria-pressed'), 'true')
  await click('#open-pose')
  assert(await p.isVisible('#take-options'))
  assert.equal(await p.inputValue('#take-progress'), '0.12')
  await click('#close-pose')
  await click('#exit-studio')
  await click('#try-pose')
  await p.waitForSelector('#motion-panel:visible')
  assert.equal(await p.evaluate(() => window.cameraRequests.length), attempts)
  assert(await p.isHidden('#take-options'))
  assert(await p.isVisible('#demo-take'))
  assert.deepEqual(errors, [])
  assert.deepEqual(requests.filter(r => r.startsWith('api/')), ['api/claim/current'])
})
