// The two tabs share a temporary cookie jar and ledger. Only the inference
// step is replaced. Input validation, charging and result playback are real.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { serve } from '../server.mjs'
import { facePack } from '../src/face-pack.ts'
import { Store } from '../store.mjs'

test('SwiftCap 和 EyeGaze 共用余额，跨页回看，视线只交付视频', { timeout: 125000 }, async (t) => {
  const state = await mkdtemp(join(tmpdir(), 'walnut-tabs-'))
  const media = resolve('service/src/media')
  const clip = join(state, 'test.mp4')
  const dist = resolve('service/dist')
  const calls = []
  const failures = []
  const app = await serve({ state, port: 0, enabled: ['swiftcap', 'eyegaze'], dist }, async (_, project, folder) => {
    calls.push(project)
    const result = join(folder, 'result')
    await mkdir(result)
    if (project === 'eyegaze') {
      await copyFile(join(media, 'gaze.mp4'), join(result, 'gaze.mp4'))
      return
    }
    const zip = await readFile(join(media, 'swift-face.zip'))
    await writeFile(join(result, 'face.zip'), zip)
    for (const [file, contents] of await facePack(new Blob([zip])))
      await writeFile(join(result, file), new Uint8Array(await contents.arrayBuffer()))
  })
  const store = new Store(state)
  let browser
  t.after(async () => {
    await browser?.close()
    await app.stop()
    store.close()
    await rm(state, { recursive: true, force: true })
  })
  execFileSync('/usr/bin/ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=320x240:d=2:r=25', '-c:v', 'libx264', '-threads', '1', clip], { env: { PATH: '/usr/bin:/bin', LD_LIBRARY_PATH: '/usr/lib/x86_64-linux-gnu' } })
  const photos = await Promise.all(Array.from({ length: 8 }, async (_, i) => ({
    name: `photo-${i}.png`,
    buffer: await sharp({ create: { width: 300 + i, height: 310, channels: 3, background: '#eeddee' } }).png().toBuffer(),
    mimeType: 'image/png',
  })))
  const base = `http://127.0.0.1:${app.port}/`
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  context.setDefaultTimeout(22000)
  await context.route(/^https?:/, (route) => {
    const url = route.request().url()
    if (!url.startsWith(base)) {
      failures.push('意外的外部请求')
      return route.abort()
    }
    return route.continue()
  })
  async function tab(project) {
    const p = await context.newPage()
    p.on('pageerror', e => failures.push(e.message))
    await p.goto(`${base}${project}/`)
    await p.waitForSelector('#wallet:enabled')
    assert.equal(await p.locator('#paid').count(), 0)
    assert.equal(await p.textContent('#quote'), '10 积分 · ¥1')
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    return p
  }
  const face = await tab('swiftcap')
  const eye = await tab('eyegaze')
  await face.waitForSelector('#display canvas')
  await face.click('[data-angle="21"]')
  assert.equal(await face.getAttribute('[data-angle="21"]', 'aria-pressed'), 'true')
  await face.click('#toggle-reference')
  assert.equal(await face.textContent('#reference-angles [aria-pressed=true]'), '3')
  await face.click('#reference-angles button:nth-child(4)')
  await face.click('#overlay-reference')
  await face.waitForFunction(() => document.querySelector('#reference-image').style.transform.startsWith('matrix'))
  await face.keyboard.press('Escape')
  assert.equal(await face.getAttribute('#frame-strip button:nth-child(4)', 'aria-pressed'), 'true')
  assert.equal(await face.getAttribute('#reference-image', 'src'), null)
  await eye.waitForSelector('#gaze-timeline:enabled')
  await eye.click('#gaze-play')
  await eye.waitForFunction(() => document.querySelector('#display video').currentTime > 0.1)
  await eye.click('#gaze-play')
  await eye.selectOption('#gaze-speed', '0.5')
  assert.equal(await eye.locator('#display video').evaluate(v => v.playbackRate), 0.5)
  const seek = eye.locator('#gaze-timeline')
  await seek.fill('4.5')
  await eye.waitForFunction(() => Math.abs(document.querySelector('#display video').currentTime - 4.5) < 0.01)
  assert.match(await seek.getAttribute('aria-valuetext'), /0:04 \/ 0:/)
  await eye.locator('#display video').press('ArrowLeft')
  assert.equal(await eye.locator('#display video').evaluate(v => v.currentTime.toFixed(1)), '4.4')
  assert(await eye.locator('.play-overlay').isHidden())
  assert(await eye.locator('#gaze-zoom').isHidden())
  await eye.click('#expand-result')
  await eye.waitForSelector('#full-preview[open] video')
  await eye.click('#gaze-in')
  assert.equal(await eye.textContent('#gaze-fit'), '150%')
  const clipView = eye.locator('#display video')
  const box = await clipView.boundingBox()
  await eye.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await eye.mouse.down()
  await eye.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 4 })
  await eye.mouse.up()
  assert(await clipView.evaluate(v => v.paused && v.style.transform.includes('60px')))
  await clipView.press('0')
  assert.equal(await eye.textContent('#gaze-fit'), '100%')
  await clipView.press('=')
  assert(await eye.locator('video[data-zoomed]').isVisible())
  await eye.keyboard.press('Escape')
  await eye.waitForSelector('#stage #display video')
  await eye.waitForSelector('video[data-zoomed]', { state: 'detached' })
  assert.equal(await clipView.evaluate(v => v.currentTime.toFixed(1)), '4.4')
  await face.click('#wallet')
  await face.click('#claim-code')
  await face.waitForSelector('#short-id:visible')
  const id = await face.textContent('#short-id')
  store.edit(id, 'add', 20)
  await face.click('#refresh-balance')
  await face.getByText('20 积分', { exact: true }).last().waitFor()
  await face.click('#account .close')
  await eye.waitForSelector(`#short-id:text-is("${id}")`, { state: 'attached' })
  assert.equal(store.list().length, 1)
  await face.setInputFiles('#file-input', photos)
  await face.waitForSelector('#photo-batch .batch-item:enabled')
  const third = face.locator('.batch-item img').nth(2)
  const src = await third.getAttribute('src')
  await third.click()
  await face.click('#use-front')
  assert.equal(await face.locator('.batch-item img').first().getAttribute('src'), src)
  async function send(page, name) {
    await page.click('#submit-job')
    await page.waitForSelector('#confirm-job[open]')
    assert.equal(await page.textContent('#order-price'), '10 积分 · ¥1')
    assert(await page.isDisabled('#confirm-submit'))
    await page.check('#authorized')
    await page.click('#confirm-submit')
    await page.waitForSelector('#download:visible')
    const download = page.waitForEvent('download')
    await page.click('#download')
    const file = await download
    assert(file.suggestedFilename().endsWith(name))
    assert.equal(await file.failure(), null)
  }
  await send(face, 'face.zip')
  await face.click('#toggle-reference')
  assert.equal(await face.locator('#reference-angles button').count(), 8)
  assert.match(await face.getAttribute('#reference-image', 'src'), /^blob:/)
  await face.keyboard.press('Escape')
  assert.equal(await face.getAttribute('#reference-image', 'src'), null)
  await eye.waitForSelector('#balance:text-is("10 积分")')
  await eye.setInputFiles('#file-input', clip)
  await eye.waitForSelector('#display #clip:visible')
  assert.equal(await eye.locator('#display video').count(), 1)
  assert(await eye.locator('#gaze-player .eye-key').isHidden())
  assert(await eye.locator('#source-credit').isHidden())
  assert(await eye.locator('#clip').evaluate(v => v.src.startsWith('blob:')))
  await eye.click('#clear')
  await eye.waitForSelector('#source-credit:visible')
  assert.equal(await eye.locator('#clip').count(), 0)
  assert.deepEqual(calls, ['swiftcap'])
  await eye.setInputFiles('#file-input', clip)
  await eye.waitForSelector('#display #clip:visible')
  await send(eye, 'gaze.mp4')
  assert.equal(await eye.locator('#files button').count(), 0)
  assert.equal(await eye.locator('#display video').count(), 1)
  assert(await eye.locator('#gaze-player .eye-key').isVisible())
  assert(await eye.locator('#source-credit').isHidden())
  assert.doesNotMatch(await eye.textContent('body'), /九宫格|选帧|CSV|ZIP/i)
  await face.waitForSelector('#balance:text-is("0 积分")')
  assert.deepEqual(store.history(id).map(job => [job.project, job.cost]), [['eyegaze', 10], ['swiftcap', 10]])
  await eye.click('#history')
  await eye.locator('#jobs button').nth(1).click()
  await eye.waitForURL(/swiftcap/)
  await eye.waitForSelector('#download:visible')
  await eye.waitForSelector('#display canvas')
  await face.click('#wallet')
  await face.click('#forget-code')
  await face.click('#remove-code')
  await eye.waitForSelector('#desk:visible')
  assert.equal(await eye.textContent('#balance'), '我的积分')
  assert.deepEqual(calls, ['swiftcap', 'eyegaze'])
  assert.deepEqual(failures, [])
})

test('禁用 WebGL 仍能看 SwiftCap 漫反射、导出 OneCap 原始贴图和 HDR', { timeout: 90000 }, async (t) => {
  const state = await mkdtemp(join(tmpdir(), 'walnut-no-webgl-'))
  const app = await serve({ state, port: 0, enabled: ['onecap', 'swiftcap'], dist: resolve('service/dist') }, () => assert.fail('无需启动重建'))
  let browser
  t.after(async () => {
    await browser?.close()
    await app.stop()
    await rm(state, { recursive: true, force: true })
  })
  browser = await chromium.launch({ args: ['--disable-webgl'] })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const base = `http://127.0.0.1:${app.port}/`
  const failures = []
  page.on('pageerror', e => failures.push(e.message))
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.startsWith('/api/') && url.pathname !== '/api/claim/current')
      failures.push(url.pathname)
  })
  await page.goto(`${base}swiftcap/`)
  await page.waitForSelector('#display video')
  await page.setInputFiles('#local-model', resolve('service/src/media/swift-face.zip'))
  await page.click('.maps-only button')
  await page.waitForSelector('#map-size:text("2048")')
  assert.equal(await page.textContent('#map-title'), '漫反射贴图')
  await page.keyboard.press('Escape')
  await page.click('.services a[href="/"]')
  await page.click('[data-sample="Juniper"] .sample-start')
  await page.click('.maps-only button')
  await page.waitForSelector('#map-size:text("2048")')
  assert.equal(await page.locator('#maps button').count(), 9)
  await page.keyboard.press('Escape')
  await page.check('#formats input[value=textures]')
  await page.uncheck('#formats input[value=glb]')
  const pending = page.waitForEvent('download')
  await page.click('#download')
  const download = await pending
  const files = unzipSync(await readFile(await download.path()))
  assert.equal(Object.keys(files).filter(name => name.endsWith('.png')).length, 9)
  assert.deepEqual(files['head.hdr'], new Uint8Array(await readFile(resolve('service/src/media/juniper-light.hdr'))))
  assert.deepEqual(failures, [])
})
