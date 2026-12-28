import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { json } from 'node:stream/consumers'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import sharp from 'sharp'
import { hex } from '../common.mjs'
import { serve } from '../server.mjs'
import { pricing } from '../src/pricing.ts'
import { Store } from '../store.mjs'

const auth = code => ({ authorization: `Bearer ${code}` })

async function start(t, { enabled = ['onecap'], origin = '' } = {}) {
  const state = await mkdtemp(join(tmpdir(), 'walnut-claim-'))
  const runner = t.mock.fn(async (_, project, folder) => {
    assert.equal(project, 'onecap')
    await mkdir(join(folder, 'result'))
    await writeFile(join(folder, 'result', 'head.glb'), 'test model')
  })
  const server = await serve({ state, enabled, origin, port: 0 }, runner)
  const store = new Store(state)
  t.after(async () => {
    await server.stop()
    store.close()
    await rm(state, { recursive: true, force: true })
  })
  const source = origin
    ? { 'host': new URL(origin).host, origin, 'x-forwarded-proto': 'https', 'cf-connecting-ip': '192.0.2.1' }
    : { origin: `http://127.0.0.1:${server.port}` }
  async function api(path, headers, body, method = 'POST') {
    const req = request({ host: '127.0.0.1', port: server.port, path, method, headers: { ...source, ...headers } })
    req.end(body)
    const [res] = await once(req, 'response')
    return { status: res.statusCode, data: await json(res), headers: res.headers, setCookie: res.headers['set-cookie']?.[0] }
  }
  async function claim(headers) {
    const response = await api('/api/claim', headers)
    assert.equal(response.status, 200)
    return { ...response, ...response.data, cookie: response.setCookie.split(';')[0] }
  }
  return { api, claim, store, runner }
}

test('首次访问不自动领码，跨设备恢复只需原码，不能无意覆盖本机的码', async (t) => {
  const { api, claim, store } = await start(t)
  const current = headers => api('/api/claim/current', headers)
  const use = headers => api('/api/claim/use', headers)
  const empty = await current()
  assert.equal(empty.status, 200)
  assert.deepEqual(empty.data, { code: '', balance: null })
  assert.equal(empty.setCookie, undefined)
  assert.equal(store.list().length, 0)
  const { code, cookie, balance: { id } } = await claim()
  assert.equal((await use(auth(id))).status, 403)
  const restored = await use(auth(code.replaceAll('-', ' ').toLowerCase()))
  assert.equal(restored.status, 200)
  assert.equal(restored.data.code, code)
  assert.equal(restored.setCookie.split(';')[0], cookie)
  assert.equal(store.list().length, 1)
  store.edit(id, 'add', pricing.pair)
  const refreshed = await current({ cookie })
  assert.partialDeepStrictEqual(refreshed.data, { code, balance: { remaining: pricing.pair, pending: false } })
  const second = await claim()
  const conflict = await use({ cookie: second.cookie, ...auth(code) })
  assert.equal(conflict.status, 409)
  assert.equal(conflict.setCookie, undefined)
  assert.equal((await current({ cookie: second.cookie })).data.code, second.code)
})

test('同一浏览器反复领取只产生一条待充值记录，另一个浏览器独立领取', async (t) => {
  const { api, claim, store } = await start(t)
  const { code, balance, cookie, setCookie, headers, data } = await claim()
  const id = code.split('-')[1]
  assert.partialDeepStrictEqual(balance, { id, project: 'onecap', remaining: 0, pending: true })
  assert.match(headers['cache-control'], /no-store/)
  assert.match(setCookie, /Max-Age=[1-9]\d*/)
  assert.match(setCookie, /Path=\/api\/claim;/)
  assert.match(setCookie, /SameSite=Strict/)
  assert.match(setCookie, /HttpOnly/)
  const repeats = await Promise.all([claim({ cookie }), claim({ cookie: `other=x; ${cookie}` })])
  for (const repeat of repeats)
    assert.deepEqual(repeat.data, data)
  const log = store.activity(id)
  assert.deepEqual(log.map(row => [row.action, row.value]), [['claim', 0]])
  assert.equal(store.list().length, 1)
  const { hash } = store.db.prepare('SELECT hash FROM codes WHERE id=?').get(id)
  const checked = await api('/api/code', auth(code))
  assert.deepEqual(checked.data, balance)
  assert.ok(!JSON.stringify([balance, store.list(), log]).includes(code))
  assert.ok(!JSON.stringify([data, store.list(), log]).includes(hash))
  assert.equal((await api('/api/code', auth(id))).status, 403)
  const other = await claim()
  assert.notEqual(other.code, code)
  assert.notEqual(other.cookie, cookie)
  assert.equal(store.list().length, 2)
})

test('充值前不能运行，成功交付按单图扣分，用尽或暂停仍返回原码', async (t) => {
  const { api, claim, store, runner } = await start(t)
  const { code, cookie, balance: { id } } = await claim()
  const photo = await sharp({ create: { width: 256, height: 256, channels: 3, background: 'white' } }).png().toBuffer()
  const submit = ticket => api('/api/jobs', {
    ...auth(code),
    'x-ticket': ticket,
    'x-project': 'onecap',
    'x-mode': 'front',
    'x-points': String(pricing.front),
    'x-consent': 'authorized,openai-images',
    'x-file-sizes': String(photo.length),
    'content-type': 'application/octet-stream',
  }, photo)
  assert.equal((await submit(hex(24))).status, 409)
  assert.equal(runner.mock.callCount(), 0)
  store.edit(id, 'pause')
  assert.partialDeepStrictEqual(await claim({ cookie }), { code, balance: { paused: true, pending: true } })
  store.edit(id, 'resume')
  store.edit(id, 'add', pricing.front)
  assert.partialDeepStrictEqual(await claim({ cookie }), { code, balance: { remaining: pricing.front, pending: false } })
  const ticket = hex(24)
  assert.equal((await submit(ticket)).status, 202)
  for (let i = 0; i < 100 && store.balance(id).held; i++)
    await delay(20)
  const { data } = await api('/api/status', auth(ticket))
  const balance = { id, remaining: 0, pending: false }
  assert.partialDeepStrictEqual(data, { state: 'done', balance })
  assert.partialDeepStrictEqual(await claim({ cookie }), { code, balance })
  assert.equal((await submit(hex(24))).status, 409)
  assert.equal(runner.mock.callCount(), 1)
  assert.deepEqual(store.list().map(row => row.used), [pricing.front])
})

test('忘记本机使用码需要匹配完整凭据，清除后原码仍可单独充值', async (t) => {
  const { api, claim, store } = await start(t)
  const { code, cookie, balance: { id } } = await claim()
  const forget = headers => api('/api/claim/forget', headers)
  const other = await claim()
  for (const [headers, status] of [
    [auth(code), 409],
    [{ cookie }, 401],
    [{ cookie, ...auth(other.code) }, 409],
    [{ cookie: cookie.replace(code, id), ...auth(id) }, 403],
    [{ cookie, ...auth(code), origin: 'https://other.example' }, 403],
  ]) {
    const result = await forget(headers)
    assert.equal(result.status, status)
    assert.equal(result.setCookie, undefined)
  }
  const cleared = await forget({ cookie, ...auth(code) })
  assert.deepEqual(cleared.data, { forgotten: true })
  assert.equal(cleared.setCookie.split('=')[0], cookie.split('=')[0])
  assert.match(cleared.setCookie, /Max-Age=0;/)
  assert.match(cleared.setCookie, /Path=\/api\/claim;/)
  const replacement = await claim()
  assert.notEqual(replacement.code, code)
  store.edit(id, 'add', 1)
  assert.equal((await api('/api/code', auth(code))).data.remaining, 1)
  assert.equal((await claim({ cookie: replacement.cookie })).balance.pending, true)
})

test('浏览器留有无效记录时清除旧 Cookie，不替用户自动领新码', async (t) => {
  const { api, store } = await start(t)
  const response = await api('/api/claim', { cookie: 'walnut-onecap=invalid' })
  assert.equal(response.status, 403)
  assert.match(response.setCookie, /^walnut-onecap=; Max-Age=0; Path=\/api\/claim;/)
  assert.equal(store.list().length, 0)
})

test('只接受同源空 POST，访客不能指定额度或访问调账接口', async (t) => {
  const { api, claim, store } = await start(t)
  const path = '/api/claim'
  assert.equal((await api(path, {}, undefined, 'GET')).status, 404)
  assert.equal((await api(path, { origin: 'https://other.example' })).status, 403)
  assert.equal((await api(path, { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await api(path, {}, '{"count":10}')).status, 400)
  assert.equal((await api(path, { 'transfer-encoding': 'chunked' }, 'x')).status, 400)
  assert.equal(store.list().length, 0)
  const { code, cookie, balance: { id } } = await claim({ 'transfer-encoding': 'chunked' })
  const body = JSON.stringify({ action: 'add', id, value: 10 })
  assert.equal((await api('/codes', {}, body)).status, 404)
  assert.equal((await api('/api/code', auth(code), body)).status, 400)
  assert.equal((await api(path, { cookie }, body)).status, 400)
  assert.equal(store.balance(id).remaining, 0)
})

test('HTTPS 下仅限制每个 IP 每小时新领五个码，原码可继续查看', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const { api, claim, store } = await start(t, { origin: 'https://demo.example.org' })
  const { cookie, code, setCookie } = await claim()
  assert.match(setCookie, /; Secure\b/)
  await claim({ cookie })
  for (let i = 1; i < 5; i++)
    await claim()
  t.mock.timers.tick(3599999)
  assert.equal((await api('/api/claim')).status, 429)
  assert.equal((await claim({ cookie })).code, code)
  assert.equal(store.list().length, 5)
  await claim({ 'cf-connecting-ip': '192.0.2.2' })
  t.mock.timers.tick(1)
  await claim()
  assert.equal(store.list().length, 7)
})

test('OneCap 关闭时不签发新码，浏览器仍可找回已领的码', async (t) => {
  const { api, store, claim } = await start(t, { enabled: [] })
  const response = await api('/api/claim')
  assert.equal(response.status, 503)
  assert.equal(response.setCookie, undefined)
  assert.equal(store.list().length, 0)
  const { code } = store.claim()
  const saved = await claim({ cookie: `walnut-onecap=${code}` })
  assert.equal(saved.code, code)
  assert.equal(saved.balance.available, false)
  assert.equal(store.list().length, 1)
})
