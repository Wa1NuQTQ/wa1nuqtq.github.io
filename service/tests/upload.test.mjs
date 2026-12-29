import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import sharp from 'sharp'
import { hex, settings } from '../common.mjs'
import { serve } from '../server.mjs'
import { pricing, views } from '../src/pricing.ts'
import { Store } from '../store.mjs'

const photo = await sharp({ create: { width: 288, height: 256, channels: 3, background: '#ececec' } })
  .withMetadata({ orientation: 6 })
  .jpeg()
  .toBuffer()

async function start(t, runner) {
  const state = await mkdtemp(join(tmpdir(), 'walnut-upload-'))
  const config = settings({ WALNUT_STATE: state, WALNUT_PROJECTS: 'onecap,swiftcap,eyegaze', WALNUT_PAID_IMAGES: 'yes', WALNUT_PORT: '0' })
  const listener = await serve(config, runner)
  const store = new Store(state)
  t.after(async () => {
    await listener.stop()
    store.close()
    await rm(state, { recursive: true, force: true })
  })
  const base = `http://127.0.0.1:${listener.port}`
  function api(path, token, headers, body) {
    return fetch(`${base}/api/${path}`, {
      method: 'POST',
      headers: { origin: base, authorization: `Bearer ${token}`, ...headers },
      body,
    })
  }
  function submit(code, ticket, input = photo, headers) {
    const quote = !headers?.['x-project'] || headers['x-project'] === 'onecap'
      ? { 'x-mode': 'front', 'x-points': String(pricing.front) }
      : {}
    return api('jobs', code, {
      'x-ticket': ticket,
      'x-project': 'onecap',
      'x-consent': 'authorized,openai-images',
      'x-file-sizes': String(input.length),
      'content-type': 'application/octet-stream',
      ...quote,
      ...headers,
    }, input)
  }
  async function finish(ticket) {
    for (let i = 0; i < 100; i++) {
      const job = await (await api('status', ticket)).json()
      if (['done', 'failed'].includes(job.state))
        return job
      await delay(40)
    }
    assert.fail('任务没有结束')
  }
  return { state, store, base, api, submit, finish }
}

test('拒绝未授权请求、跨站提交、错误类型、超大文件与未同意的外部处理', async (t) => {
  let calls = 0
  const { api, base, state, store, submit } = await start(t, async () => {
    calls++
  })
  const { code, id } = store.issue('onecap', pricing.front)
  const ticket = hex(24)
  assert.equal((await api('code', code)).status, 200)
  assert.equal((await api('code', code, { origin: 'https://third.example' })).status, 403)
  assert.equal((await api('code', code, { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await submit('invalid', ticket)).status, 403)
  assert.equal((await submit(code, ticket, photo, { 'x-project': 'eyegaze' })).status, 400)
  assert.equal((await submit(code, ticket, photo, { 'x-consent': 'authorized' })).status, 400)
  assert.equal((await submit(code, ticket, photo, { 'x-file-sizes': '10485761' })).status, 413)
  assert.equal((await submit(code, ticket, photo, { 'x-file-sizes': '12,12' })).status, 400)
  assert.equal((await submit(code, ticket, photo, { 'x-file-sizes': '12' })).status, 400)
  assert.equal((await submit(code, ticket, photo, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await submit(code, ticket, Buffer.from('<svg onload="alert(0)"/>'))).status, 422)
  assert.equal((await submit(code, ticket, Buffer.from([255, 216, 255, 0, 1]))).status, 422)
  const eye = store.issue('eyegaze', 2)
  assert.equal((await submit(eye.code, ticket, photo, { 'x-project': 'eyegaze', 'x-consent': 'authorized' })).status, 422)
  for (const route of ['/demos/', '/codes', '/admin.js', '/api/files/head.glb', '/ledger.sqlite', '/service/admin/index.html', '/_astro/../.env.demo', '/api/status?token=x']) {
    const r = await fetch(base + route, { redirect: 'manual' })
    assert.equal(r.status, route === '/demos/' ? 302 : 404)
  }
  assert.equal(calls, 0)
  assert.equal(store.balance(id).remaining, pricing.front)
  assert.deepEqual(await readdir(join(state, 'jobs')), [])
})

test('缺少报价、低报积分、文件数不符和余额不足均不能入队', async (t) => {
  const runner = t.mock.fn(async () => {})
  const { store, api, submit, state } = await start(t, runner)
  const { code, id } = store.issue('onecap', pricing.triple)
  const ticket = hex(24)
  const headers = {
    'x-ticket': ticket,
    'x-project': 'onecap',
    'x-consent': 'authorized,openai-images',
    'x-file-sizes': String(photo.length),
    'content-type': 'application/octet-stream',
  }
  assert.equal((await api('jobs', code, headers, photo)).status, 409)
  assert.equal((await submit(code, ticket, photo, { 'x-mode': 'constructor' })).status, 400)
  assert.equal((await submit(code, ticket, photo, { 'x-points': '1' })).status, 409)
  const three = Buffer.concat([photo, photo, photo])
  const triple = {
    'x-mode': 'front-left-right',
    'x-points': String(pricing.triple),
    'x-file-sizes': [photo.length, photo.length, photo.length].join(','),
  }
  assert.equal((await submit(code, ticket, three, { ...triple, 'x-points': String(pricing.front) })).status, 409)
  assert.equal((await submit(code, ticket, three, { 'x-file-sizes': triple['x-file-sizes'] })).status, 400)
  store.edit(id, 'set', pricing.triple - 1)
  assert.equal((await submit(code, ticket, three, triple)).status, 409)
  assert.equal(runner.mock.callCount(), 0)
  assert.equal(store.balance(id).held, 0)
  assert.equal(store.balance(id).remaining, pricing.triple - 1)
  assert.deepEqual(await readdir(join(state, 'jobs')), [])
})

test('按视角计费，单个三联图与三张独立照片同价，任务按所选模式执行', async (t) => {
  const executed = []
  const { store, submit, finish } = await start(t, async (_, __, folder, signal, mode) => {
    executed.push(mode)
    await mkdir(join(folder, 'result'))
    await writeFile(join(folder, 'result', 'head.glb'), 'sample')
  })
  const sheet = await sharp({ create: { width: 900, height: 300, channels: 3, background: 'white' } }).png().toBuffer()
  const cases = [
    ['front', pricing.front],
    ['front-left', pricing.pair],
    ['front-right', pricing.pair],
    ['front-left-right', pricing.triple],
    ['sheet-left-front-right', pricing.triple],
    ['sheet-front-left-right', pricing.triple],
  ]
  const total = cases.reduce((sum, [, cost]) => sum + cost, 0)
  const { code } = store.issue('onecap', total)
  let remaining = total
  for (const [mode, cost] of cases) {
    const ticket = hex(24)
    const images = mode.startsWith('sheet-') ? [sheet] : Array.from({ length: views[mode].count }).fill(photo)
    const response = await submit(code, ticket, Buffer.concat(images), {
      'x-mode': mode,
      'x-points': String(cost),
      'x-file-sizes': images.map(item => item.length).join(','),
    })
    assert.equal(response.status, 202)
    const job = await finish(ticket)
    remaining -= cost
    assert.partialDeepStrictEqual(job, { mode, cost, state: 'done', balance: { remaining, held: 0 } })
  }
  assert.deepEqual(executed, cases.map(([mode]) => mode))
  assert.equal(store.list()[0].used, total)
})

test('完整使用码只列出自己的有效任务，授权查看、下载和删除，编号不能代替使用码', async (t) => {
  const { store, api, submit, finish } = await start(t, async (_, __, folder) => {
    await mkdir(join(folder, 'result'))
    await writeFile(join(folder, 'result', 'head.glb'), 'only mine')
  })
  const first = store.issue('onecap', pricing.front)
  const second = store.issue('onecap', pricing.front)
  const ticket = hex(24)
  assert.equal((await submit(first.code, ticket)).status, 202)
  const done = await finish(ticket)
  const history = async code => (await (await api('history', code)).json()).jobs
  const jobs = await history(first.code)
  assert.equal(jobs.length, 1)
  const [job] = jobs
  assert.equal(job.ref, done.ref)
  assert.match(job.id, /^[0-9a-f]{32}$/)
  assert.ok(!JSON.stringify(job).includes(ticket))
  assert.ok(!JSON.stringify(job).includes(first.code))
  assert.deepEqual(await history(second.code), [])
  assert.equal((await api('history', first.id)).status, 403)
  const headers = { 'x-job': job.id }
  for (const endpoint of ['status', 'files/head.glb', 'remove'])
    assert.equal((await api(endpoint, second.code, headers)).status, 404)
  assert.equal((await api('status', first.code, headers)).status, 200)
  assert.equal(await (await api('files/head.glb', first.code, headers)).text(), 'only mine')
  assert.equal((await api('remove', first.code, headers)).status, 200)
  assert.deepEqual(await history(first.code), [])
  assert.equal((await api('status', ticket)).status, 410)
  assert.equal(store.balance(first.id).remaining, 0)
})

test('并发提交和断线重发只执行一次，旧取件码仍能读取结果，删除不返分', async (t) => {
  const permit = Promise.withResolvers()
  let count = 0
  let metadata
  const { store, state, api, submit, finish } = await start(t, async (_, project, folder) => {
    assert.equal(project, 'onecap')
    count++
    metadata = await sharp(join(folder, 'work', '0.png')).metadata()
    await permit.promise
    await mkdir(join(folder, 'result'))
    await writeFile(join(folder, 'result', 'head.glb'), 'private result')
    await writeFile(join(folder, 'result', 'head.npz'), 'not for download')
  })
  const first = store.issue('onecap', pricing.front)
  const second = store.issue('onecap', 3 * pricing.front)
  const tickets = [hex(24), hex(24)]
  const attempts = await Promise.all(tickets.map(ticket => submit(first.code, ticket)))
  const idx = attempts.findIndex(response => response.status === 202)
  permit.resolve()
  assert.deepEqual(attempts.map(item => item.status).sort(), [202, 409])
  const ticket = tickets[idx]
  const done = await finish(ticket)
  assert.equal(done.state, 'done')
  assert.equal(done.balance.remaining, 0)
  assert.equal(done.balance.held, 0)
  assert.equal(metadata.height, 288)
  assert.equal(metadata.exif, undefined)
  assert.equal(metadata.format, 'png')
  assert.equal((await submit(first.code, ticket)).status, 200)
  assert.equal((await submit(first.code, hex(24))).status, 409)
  assert.equal((await submit(second.code, ticket)).status, 409)
  assert.equal(count, 1)
  assert.equal((await api('status', tickets[1 - idx])).status, 404)
  assert.equal((await api('files/head.glb', first.code)).status, 400)
  assert.equal((await api('files/head.npz', ticket)).status, 404)
  assert.equal((await api('files/head.glb', hex(24))).status, 404)
  const file = await api('files/head.glb', ticket)
  assert.match(file.headers.get('cache-control'), /no-store/)
  assert.equal(await file.text(), 'private result')
  const jobs = join(state, 'jobs')
  assert.deepEqual(await readdir(join(jobs, (await readdir(jobs))[0])), ['result'])
  assert.equal((await api('remove', ticket)).status, 200)
  assert.equal((await api('files/head.glb', ticket)).status, 410)
  assert.equal((await api('status', ticket)).status, 410)
  assert.deepEqual(await readdir(jobs), [])
  assert.equal(store.balance(first.id).remaining, 0)
})

test('失败自动释放，外部服务失败还会暂停码，响应不暴露异常详情', async (t) => {
  const { store, submit, finish, state } = await start(t, async () => {
    throw new Error('internal diagnostic only')
  })
  const one = store.issue('onecap', 3 * pricing.front)
  const swift = store.issue('swiftcap', 1)
  const a = hex(24)
  const b = hex(24)
  assert.equal((await submit(one.code, a)).status, 202)
  const result = await finish(a)
  assert.equal(result.state, 'failed')
  assert.doesNotMatch(result.message, /internal/)
  assert.equal(result.balance.remaining, 3 * pricing.front)
  assert.equal(result.balance.held, 0)
  assert.equal(result.balance.paused, true)
  assert.equal((await submit(one.code, hex(24))).status, 403)
  const eight = Array.from({ length: 8 }).fill(photo)
  const headers = { 'x-project': 'swiftcap', 'x-consent': 'authorized', 'x-file-sizes': eight.map(item => item.length).join(',') }
  assert.equal((await submit(swift.code, b, Buffer.concat(eight), headers)).status, 202)
  const local = await finish(b)
  assert.equal(local.balance.paused, false)
  assert.equal(local.balance.remaining, 1)
  assert.equal(local.balance.held, 0)
  for (let i = 0; i < 50 && (await readdir(join(state, 'jobs'))).length; i++)
    await delay(20)
  assert.deepEqual(await readdir(join(state, 'jobs')), [])
})

test('八张图精确拆包，按访客选择的顺序交付给算法', async (t) => {
  const received = []
  const { store, submit, finish } = await start(t, async (_, project, folder) => {
    assert.equal(project, 'swiftcap')
    for (let i = 0; i < 8; i++) {
      const image = await readFile(join(folder, 'work', `${i}.png`))
      received.push((await sharp(image).metadata()).width)
    }
  })
  const inputs = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    sharp({ create: { width: 256 + i, height: 264, channels: 3, background: 'black' } }).png().toBuffer()))
  const ticket = hex(24)
  const { code } = store.issue('swiftcap', 3)
  const result = await submit(code, ticket, Buffer.concat(inputs), {
    'x-project': 'swiftcap',
    'x-consent': 'authorized',
    'x-file-sizes': inputs.map(item => item.length).join(','),
  })
  assert.equal(result.status, 202)
  assert.equal((await finish(ticket)).balance.remaining, 2)
  assert.deepEqual(received, [256, 257, 258, 259, 260, 261, 262, 263])
})

test('一张码可以连续处理多次，改积分即时生效，每次的结果和删除操作互不影响', async (t) => {
  let runs = 0
  const { api, store, submit, finish } = await start(t, async (_, __, folder) => {
    await mkdir(join(folder, 'result'))
    await writeFile(join(folder, 'result', 'head.glb'), `delivery ${++runs}`)
  })
  const { code, id } = store.issue('onecap', 2 * pricing.front)
  const tickets = [hex(24), hex(24), hex(24)]
  const balance = async () => (await api('code', code)).json()
  const deliver = async (ticket) => {
    assert.equal((await submit(code, ticket)).status, 202)
    assert.equal((await finish(ticket)).state, 'done')
  }
  assert.equal((await balance()).available, true)
  await deliver(tickets[0])
  assert.equal((await balance()).remaining, pricing.front)
  await deliver(tickets[1])
  assert.equal((await balance()).remaining, 0)
  assert.equal((await submit(code, tickets[2])).status, 409)
  store.edit(id, 'add', 3 * pricing.front)
  await deliver(tickets[2])
  assert.equal((await balance()).remaining, 2 * pricing.front)
  store.edit(id, 'set', 9 * pricing.front)
  store.edit(id, 'pause')
  assert.equal((await submit(code, hex(24))).status, 403)
  for (const [i, ticket] of tickets.entries()) {
    const result = await api('files/head.glb', ticket)
    assert.equal(await result.text(), `delivery ${i + 1}`)
    assert.equal((await api('remove', ticket)).status, 200)
    assert.equal((await api('status', ticket)).status, 410)
  }
  assert.equal(runs, 3)
  assert.equal(store.list()[0].used, 3 * pricing.front)
  assert.equal((await balance()).remaining, 9 * pricing.front)
})

test('滥用验证入口会被限速，错误不包含完整凭据或文件位置', async (t) => {
  const { api, state } = await start(t, async () => {})
  const secret = hex(24)
  for (let n = 0; n < 20; n++) {
    const response = await api('code', secret)
    assert.equal(response.status, 403)
    const body = await response.text()
    assert.ok(!body.includes(secret) && !body.includes(state))
  }
  assert.equal((await api('code', secret)).status, 429)
})

test('模拟独立域名转发，校验 HTTPS、Host 和来源，访客端没有管理入口', async (t) => {
  const state = await mkdtemp(join(tmpdir(), 'walnut-host-'))
  const host = 'demo.example.org'
  const origin = `https://${host}`
  const config = settings({ WALNUT_STATE: state, WALNUT_ORIGIN: origin, WALNUT_PROJECTS: 'swiftcap', WALNUT_PORT: '0' })
  config.dist = join(state, 'site')
  await mkdir(config.dist, { recursive: true })
  await writeFile(join(config.dist, 'index.html'), '<html lang="zh"><a href="https://example.org/">OneCap</a></html>')
  const server = await serve(config, async () => assert.fail('未开放的项目不能进入队列'))
  const store = new Store(state)
  t.after(async () => {
    await server.stop()
    store.close()
    await rm(state, { recursive: true, force: true })
  })
  const { code } = store.issue('eyegaze', 2)
  function viaProxy(path, headers = {}, method = 'GET', content = '') {
    return new Promise((resolve, reject) => {
      const forwarded = { host, origin, 'x-forwarded-proto': 'https', 'cf-connecting-ip': '192.0.2.19', ...headers }
      const req = httpRequest({ host: '127.0.0.1', port: server.port, method, path, headers: forwarded }, (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', chunk => body += chunk)
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }))
      })
      req.on('error', reject)
      req.end(content)
    })
  }
  const page = await viaProxy('/')
  assert.equal(page.status, 200)
  assert.match(page.body, /data-workbench="swiftcap"/)
  assert.match(page.body, /href="https:\/\//)
  assert.match(page.headers['content-security-policy'], /frame-ancestors 'none'/)
  assert.match(page.headers['cache-control'], /no-store/)
  const projects = await viaProxy('/api/projects')
  assert.deepEqual(JSON.parse(projects.body), { projects: ['swiftcap'] })
  assert.equal(projects.headers['access-control-allow-origin'], undefined)
  assert.equal(projects.headers['access-control-allow-credentials'], undefined)
  assert.equal((await viaProxy('/?from=qq')).status, 200)
  const legacy = await viaProxy('/demos/?from=qq')
  assert.equal(legacy.status, 302)
  assert.equal(legacy.headers.location, '/')
  assert.equal((await viaProxy('/demos/', { host: 'other.example.org' })).status, 403)
  assert.equal((await viaProxy('/demos/', { 'x-forwarded-proto': 'http' })).status, 403)
  assert.equal((await viaProxy('/codes', {}, 'POST')).status, 404)
  const auth = { authorization: `Bearer ${code}` }
  const chunked = { ...auth, 'transfer-encoding': 'chunked' }
  assert.equal((await viaProxy('/api/code', chunked, 'POST')).status, 200)
  assert.equal((await viaProxy('/api/code', chunked, 'POST', 'unexpected')).status, 400)
  assert.equal((await viaProxy('/api/code', auth, 'POST', 'unexpected')).status, 400)
  assert.equal((await viaProxy('/api/code', { ...auth, origin: 'https://other.example.org' }, 'POST')).status, 403)
  const balance = await viaProxy('/api/code', auth, 'POST')
  assert.equal(balance.status, 200)
  assert.equal(balance.headers['access-control-allow-origin'], undefined)
  assert.equal(JSON.parse(balance.body).available, false)
  assert.equal((await viaProxy('/api/jobs', { ...auth, 'x-project': 'eyegaze', 'x-ticket': hex(24) }, 'POST')).status, 503)
  assert.equal(store.verify(code).remaining, 2)
})

test('同一积分码跨项目预留、提交、取件和回看，旧码不能跨项目', async (t) => {
  const calls = []
  const { api, store, state, submit, finish } = await start(t, async (_, project, folder) => {
    calls.push(project)
    await mkdir(join(folder, 'result'))
    const name = project === 'eyegaze' ? 'gaze.mp4' : 'face.zip'
    await writeFile(join(folder, 'result', name), project)
    await writeFile(join(folder, 'result', 'selected.csv'), 'private')
  })
  const { code, id } = store.claim()
  store.edit(id, 'add', 20)
  const eight = Array.from({ length: 8 }).fill(photo)
  const images = Buffer.concat(eight)
  const face = {
    'x-project': 'swiftcap',
    'x-file-sizes': eight.map(file => file.length).join(','),
    'x-consent': 'authorized',
    'x-points': '10',
  }
  const eye = { 'x-project': 'eyegaze', 'x-consent': 'authorized', 'x-points': '10' }
  const clip = join(state, 'test.mp4')
  execFileSync('/usr/bin/ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=320x240:d=1:r=10', '-c:v', 'libx264', '-threads', '1', clip], { env: { PATH: '/usr/bin:/bin', LD_LIBRARY_PATH: '/usr/lib/x86_64-linux-gnu' } })
  const video = await readFile(clip)
  const a = hex(24)
  const b = hex(24)
  const legacy = store.issue('swiftcap', 1)
  assert.equal((await submit(legacy.code, a, video, eye)).status, 403)
  for (const wrong of ['0', '1', '9', '11', '']) {
    assert.equal((await submit(code, a, images, { ...face, 'x-points': wrong })).status, 409)
    assert.equal((await submit(code, b, video, { ...eye, 'x-points': wrong })).status, 409)
  }
  assert.equal((await submit(code, a, images, face)).status, 202)
  assert.partialDeepStrictEqual(await finish(a), { project: 'swiftcap', cost: 10, state: 'done', balance: { remaining: 10, held: 0 } })
  assert.equal((await submit(code, a, video, eye)).status, 409)
  assert.equal((await submit(code, b, video, eye)).status, 202)
  assert.partialDeepStrictEqual(await finish(b), { project: 'eyegaze', cost: 10, state: 'done', balance: { remaining: 0, held: 0 } })
  assert.equal((await submit(code, hex(24), images, face)).status, 409)
  assert.equal((await submit(code, hex(24), video, eye)).status, 409)
  const { jobs } = await (await api('history', code)).json()
  assert.deepEqual(jobs.map(job => job.project), ['eyegaze', 'swiftcap'])
  assert.deepEqual(calls, ['swiftcap', 'eyegaze'])
  const header = { 'x-job': jobs[0].id }
  assert.equal(await (await api('files/gaze.mp4', code, header)).text(), 'eyegaze')
  for (const privateFile of ['selected.csv', 'review.zip', 'eyes.png', 'gaze.png', 'face.zip', 'head.glb'])
    assert.equal((await api(`files/${privateFile}`, code, header)).status, 404)
  assert.equal((await api('files/gaze.mp4', legacy.code, header)).status, 404)
  assert.equal(await (await api('files/face.zip', code, { 'x-job': jobs[1].id })).text(), 'swiftcap')
  assert.equal(store.balance(id).remaining, 0)
})
