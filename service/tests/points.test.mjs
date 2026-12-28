import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { admin } from '../admin.mjs'
import { hex } from '../common.mjs'
import { serve } from '../server.mjs'
import { pricing } from '../src/pricing.ts'
import { Store, ticketHash } from '../store.mjs'

async function setup(t) {
  const state = await mkdtemp(join(tmpdir(), 'walnut-points-'))
  const store = new Store(state)
  const panel = await admin({ state, adminPort: 0, enabled: ['onecap'] })
  const { origin, hash } = new URL(panel.url)
  t.after(async () => {
    await panel.stop()
    store.close()
    await rm(state, { recursive: true, force: true })
  })
  const send = (body, token = hash.slice(1)) => fetch(`${origin}/codes`, {
    method: 'POST',
    headers: { 'Origin': origin, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  function recharge(id, amountJiao, reference = '') {
    const { remaining, held, used, pause } = store.list().find(row => row.id === id)
    return {
      action: 'recharge',
      id,
      value: amountJiao * pricing.pointsPerYuan / 10,
      amountJiao,
      reference,
      requestId: randomUUID(),
      expected: { remaining, held, used, pause },
    }
  }
  return { store, recharge, send }
}

test('同一笔实收并发提交只到账一次，重试不重复充值，收款单号不可跨码复用', async (t) => {
  const { store, recharge, send } = await setup(t)
  const first = store.claim()
  const second = store.claim()
  const order = recharge(first.id, 125, 'QQ-12345')
  assert.equal((await send(order, first.code)).status, 401)
  const replies = await Promise.all([send(order), send(order)])
  for (const response of replies) {
    assert.equal(response.status, 200)
    const data = await response.json()
    assert.deepEqual(data.pricing, pricing)
    assert.ok(!JSON.stringify(data).includes(first.code))
  }
  assert.partialDeepStrictEqual(store.verify(first.code), { remaining: order.value, pending: false })
  assert.equal((await send(recharge(second.id, 125, 'qq-12345'))).status, 409)
  assert.equal((await send({ ...order, id: second.id })).status, 409)
  assert.equal(store.balance(second.id).remaining, 0)
  const gift = { ...recharge(first.id, 0), value: 7 }
  assert.equal((await send(gift)).status, 200)
  assert.equal((await send(order)).status, 200)
  assert.equal(store.balance(first.id).remaining, order.value + 7)
  const history = await (await send({ action: 'activity', id: first.id })).json()
  const payments = history.events.filter(item => item.action === 'recharge')
  assert.equal(payments.length, 2)
  assert.partialDeepStrictEqual(payments[0], { amountJiao: 0, previous: order.value, value: order.value + 7 })
  assert.partialDeepStrictEqual(payments[1], { amountJiao: 125, reference: 'QQ-12345', previous: 0, value: order.value })
})

test('充值须核对实收、当前余额及状态，错误或过期请求不会留下入账记录', async (t) => {
  const { store, recharge, send } = await setup(t)
  const { id } = store.claim()
  const order = recharge(id, 100)
  for (const invalid of [
    { value: order.value + 1 },
    { amountJiao: 1.2 },
    { amountJiao: 0, value: 0 },
    { amountJiao: 0, value: -1 },
    { amountJiao: 0, value: 2.5 },
    { reference: 'a'.repeat(41) },
    { requestId: '' },
  ])
    assert.equal((await send({ ...order, ...invalid })).status, 400)
  assert.equal((await send({ ...order, expected: undefined })).status, 409)
  store.edit(id, 'pause')
  assert.equal((await send(recharge(id, 100))).status, 409)
  store.edit(id, 'resume')
  store.edit(id, 'add', 10)
  assert.equal((await send(order)).status, 409)
  assert.equal(store.balance(id).remaining, 10)
  assert.ok(!store.activity(id).some(event => event.action === 'recharge'))
  assert.equal((await send(recharge(id, 100))).status, 200)
  assert.equal(store.balance(id).remaining, order.value + 10)
})

test('三视图按报价占用积分，排队时可充值，成功只扣一笔，失败释放占用', async (t) => {
  const { store, send, recharge } = await setup(t)
  const { id } = store.issue('onecap', pricing.triple)
  const stale = recharge(id, 100)
  const job = hex(16)
  store.reserve(job, ticketHash(hex(24)), id, 'front-left-right')
  assert.partialDeepStrictEqual(store.balance(id), { held: pricing.triple, remaining: pricing.triple })
  assert.throws(() => store.edit(id, 'set', pricing.triple - 1), { status: 409 })
  assert.throws(() => store.reserve(hex(16), ticketHash(hex(24)), id), { status: 409 })
  assert.equal((await send(stale)).status, 409)
  const topup = recharge(id, 200)
  assert.equal((await send(topup)).status, 200)
  assert.partialDeepStrictEqual(store.next(), { id: job, mode: 'front-left-right', cost: pricing.triple })
  store.settle(job)
  assert.throws(() => store.settle(job), { status: 409 })
  assert.partialDeepStrictEqual(store.balance(id), { held: 0, remaining: topup.value })
  store.reserve(hex(16), ticketHash(hex(24)), id, 'front-right')
  assert.equal(store.balance(id).held, pricing.pair)
  store.settle(store.next().id, '处理失败', true)
  assert.partialDeepStrictEqual(store.balance(id), { held: 0, remaining: topup.value, paused: true })
  assert.equal(store.list()[0].used, pricing.triple)
  assert.equal(store.activity(id).find(event => event.action === 'done').cost, pricing.triple)
})

test('运行中按执行器回报显示真实阶段，只在生成参考图时展示已完成数量，交付后停止', async (t) => {
  const state = await mkdtemp(join(tmpdir(), 'walnut-progress-'))
  const store = new Store(state)
  const { id, code } = store.issue('onecap', pricing.front)
  const job = hex(16)
  store.reserve(job, ticketHash(hex(24)), id)
  const release = Promise.withResolvers()
  let report
  const service = await serve({ state, enabled: ['onecap'], port: 0 }, async (_, __, folder, signal, mode, update) => {
    report = update
    await release.promise
    await mkdir(join(folder, 'result'))
    await writeFile(join(folder, 'result', 'head.glb'), 'finished')
  })
  t.after(async () => {
    release.resolve()
    await service.stop()
    store.close()
    await rm(state, { recursive: true, force: true })
  })
  const origin = `http://127.0.0.1:${service.port}`
  async function status() {
    const response = await fetch(`${origin}/api/status`, {
      method: 'POST',
      headers: { 'Origin': origin, 'Authorization': `Bearer ${code}`, 'X-Job': job },
    })
    assert.equal(response.status, 200)
    return response.json()
  }
  assert.partialDeepStrictEqual(await status(), { state: 'running', stage: 'starting' })
  report('references')
  const records = join(state, 'jobs', job, 'work/output/input/records')
  await mkdir(records, { recursive: true })
  await writeFile(join(records, 'head.json'), '{"state":"complete","private":"secret"}')
  await writeFile(join(records, 'front.json'), '{"state":"submitted"}')
  const progress = await status()
  assert.partialDeepStrictEqual(progress, { state: 'running', stage: 'references', complete: 1 })
  assert.ok(!JSON.stringify(progress).includes('secret'))
  await writeFile(join(records, 'front.json'), '{"state":"complete"}')
  assert.equal((await status()).complete, 2)
  for (const stage of ['geometry', 'material', 'hair', 'export']) {
    report(stage)
    const running = await status()
    assert.partialDeepStrictEqual(running, { state: 'running', stage })
    assert.ok(!('complete' in running))
  }
  release.resolve()
  for (let i = 0; i < 100 && store.balance(id).held; i++)
    await delay(20)
  const done = await status()
  assert.partialDeepStrictEqual(done, { state: 'done', balance: { remaining: 0, held: 0 } })
  assert.ok(!('stage' in done) && !('complete' in done))
})
