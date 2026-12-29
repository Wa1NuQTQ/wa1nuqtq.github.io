import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { serve } from '../server.mjs'
import { readModel } from '../src/request.ts'

async function sampleSite(t) {
  const root = await mkdtemp(join(tmpdir(), 'onecap-samples-'))
  const samples = join(root, 'samples')
  const dist = join(root, 'dist')
  const assets = join(dist, '_astro')
  await mkdir(samples)
  await mkdir(assets, { recursive: true })
  await writeFile(join(dist, 'index.html'), '<html lang="zh"><head></head></html>')
  await writeFile(join(samples, 'OneCap-Juniper.glb'), '0123456789')
  await writeFile(join(samples, 'OneCap-Other.glb'), 'not published')
  await symlink('OneCap-Other.glb', join(samples, 'OneCap-Ash.glb'))
  for (const name of ['trial-reed.X1.glb', 'head.X1.glb', 'face_landmarker-H1.task', 'vision_wasm_module_internal-G1.wasm', 'tracking.worker-a1.js', 'notices.txt', 'private.txt', 'juniper-light.HDR1.hdr', 'head.HDR1.hdr', 'swift-face.ZIP1.zip', 'swift-face.ZIP1.obj', 'private.X1.obj', 'private.ZIP1.zip', 'gaze.VID1.mp4'])
    await writeFile(join(assets, name), 'asset')
  for (const name of ['trial-reed.X1.glb', 'swift-face.ZIP1.obj', 'tracking.worker-a1.js', 'vision_wasm_module_internal-G1.wasm', 'private.X1.obj', 'gaze.VID1.mp4'])
    await writeFile(join(assets, `${name}.gz`), gzipSync('asset'))
  for (const project of ['swiftcap', 'eyegaze']) {
    await mkdir(join(dist, project))
    await writeFile(join(dist, project, 'index.html'), `<html lang="zh" data-project="${project}"><head></head></html>`)
  }
  const app = await serve({ samples, dist, state: join(root, 'state'), port: 0, enabled: ['onecap'] }, () => assert.fail('samples must not start inference'))
  t.after(async () => {
    await app.stop()
    await rm(root, { recursive: true, force: true })
  })
  return (path, options) => fetch(`http://127.0.0.1:${app.port}${path}`, options)
}

test('只公开名单内的常规样品文件，下载不要求使用码，可断点续传', async (t) => {
  const visit = await sampleSite(t)
  const home = await visit('/')
  const html = await home.text()
  assert.match(html, /data-samples="\/samples\/OneCap-Juniper.glb=10"/)
  assert.equal(home.headers.get('Permissions-Policy'), 'camera=(self), microphone=(), geolocation=()')
  assert.match(home.headers.get('Content-Security-Policy'), /worker-src 'self'/)
  const path = '/samples/OneCap-Juniper.glb'
  const head = await visit(path, { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('Accept-Ranges'), 'bytes')
  assert.equal(head.headers.get('Content-Length'), '10')
  assert.equal(head.headers.get('Content-Type'), 'model/gltf-binary')
  assert.equal(head.headers.get('Content-Disposition'), 'attachment; filename="OneCap-Juniper.glb"')
  assert.equal(await head.text(), '')
  assert.equal(await (await visit(path)).text(), '0123456789')
  for (const [range, data] of [['0-2', '012'], ['5-9', '56789'], ['-3', '789'], ['2-', '23456789'], ['9-11', '9']]) {
    const response = await visit(path, { headers: { Range: `bytes=${range}` } })
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('Content-Range'), `bytes ${data[0]}-${data.at(-1)}/10`)
    assert.equal(await response.text(), data)
  }
  for (const value of ['bytes=2-1', 'bytes=10-', 'bytes=0-2,6-7', 'bytes=-', 'bytes=-0', 'bytes=3.5-9']) {
    const response = await visit(path, { headers: { Range: value } })
    assert.equal(response.status, 416)
    assert.equal(response.headers.get('Content-Range'), 'bytes */10')
  }
  for (const other of ['/samples/', '/samples/OneCap-Reed.glb', '/samples/OneCap-Ash.glb', '/samples/OneCap-Other.glb', '/_astro/head.X1.glb'])
    assert.equal((await visit(other)).status, 404)
})

test('静态模型、跟随模型及 WASM 同源加载，WebAssembly 仅限检测器', async (t) => {
  const visit = await sampleSite(t)
  for (const [name, type] of [['trial-reed.X1.glb', 'model/gltf-binary'], ['face_landmarker-H1.task', 'application/octet-stream'], ['vision_wasm_module_internal-G1.wasm', 'application/wasm']]) {
    const res = await visit(`/_astro/${name}`)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('Content-Type'), type)
    assert.match(res.headers.get('Cache-Control'), /immutable/)
    assert.equal(await res.text(), 'asset')
  }
  assert.equal((await visit('/_astro/notices.txt')).headers.get('Content-Type'), 'text/plain; charset=utf-8')
  assert.equal((await visit('/_astro/private.txt')).status, 404)
  const worker = await visit('/_astro/tracking.worker-a1.js')
  assert.match(worker.headers.get('Content-Security-Policy'), /'wasm-unsafe-eval'; connect-src 'self'/)
  assert.doesNotMatch((await visit('/')).headers.get('Content-Security-Policy'), /unsafe-eval/)
  const frame = await visit('/_astro/tracking.worker-a1.html')
  assert.equal(frame.headers.get('X-Frame-Options'), 'SAMEORIGIN')
  assert.match(frame.headers.get('Content-Security-Policy'), /frame-ancestors 'self'/)
  assert.match(frame.headers.get('Permissions-Policy'), /camera=\(\)/)
  assert.match(await frame.text(), /src="\/_astro\/tracking\.worker-a1\.js"/)
  assert.equal((await visit('/_astro/other.html')).status, 404)
  assert.equal((await visit('/_astro/private.X1.obj')).status, 404)
  assert.equal((await visit('/_astro/swift-face.ZIP1.obj')).status, 200)
})

test('静态预览按浏览器能力传输，模型进度按解压后的字节数计算', async (t) => {
  const visit = await sampleSite(t)
  const url = '/_astro/trial-reed.X1.glb'
  for (const accept of ['identity', 'br, gzip;q=0', 'gzip;q=0.000, deflate']) {
    const result = await visit(url, { headers: { 'Accept-Encoding': accept } })
    assert.equal(result.headers.get('Vary'), 'Accept-Encoding')
    assert.equal(result.headers.get('Content-Encoding'), null)
    assert.equal(await result.text(), 'asset')
  }
  const encoded = await visit(url, { headers: { 'Accept-Encoding': 'br, gzip;q=0.8' } })
  assert.equal(encoded.headers.get('Content-Encoding'), 'gzip')
  assert.equal(encoded.headers.get('X-Model-Bytes'), '5')
  const progress = []
  assert.equal(await (await readModel(encoded, value => progress.push(value))).text(), 'asset')
  assert.equal(progress.at(-1), 100)
  for (const path of [url, '/_astro/swift-face.ZIP1.obj', '/_astro/private.X1.obj'])
    assert.equal((await visit(`${path}.gz`)).status, 404)
  const clip = await visit('/_astro/gaze.VID1.mp4', { headers: { range: 'bytes=0-2' } })
  assert.equal(clip.headers.get('Content-Encoding'), null)
  assert.equal(await clip.text(), 'ass')
})

test('两个独立入口支持无尾斜杠直达，只提供公开样品和按需读取的视频片段', async (t) => {
  const visit = await sampleSite(t)
  for (const id of ['swiftcap', 'eyegaze']) {
    const page = await visit(`/${id}`)
    assert.equal(page.status, 200)
    assert.match(await page.text(), new RegExp(`data-project="${id}"`))
    assert.match(page.headers.get('Content-Security-Policy'), /media-src 'self' blob:/)
  }
  for (const path of ['juniper-light.HDR1.hdr', 'swift-face.ZIP1.zip'])
    assert.equal((await visit(`/_astro/${path}`)).status, 200)
  for (const path of ['head.HDR1.hdr', 'private.ZIP1.zip'])
    assert.equal((await visit(`/_astro/${path}`)).status, 404)
  const clip = await visit('/_astro/gaze.VID1.mp4', { headers: { range: 'bytes=1-2' } })
  assert.equal(clip.status, 206)
  assert.equal(clip.headers.get('Content-Type'), 'video/mp4')
  assert.equal(clip.headers.get('Content-Range'), 'bytes 1-2/5')
  assert.equal(await clip.text(), 'ss')
})
