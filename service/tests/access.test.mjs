import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { admin } from '../admin.mjs'
import { execute, imageReceipts, results } from '../algorithms.mjs'
import { day, hex, privateState, repo, settings } from '../common.mjs'
import { Queue } from '../queue.mjs'
import { serve } from '../server.mjs'
import { pricing } from '../src/pricing.ts'
import { ownQueue, Store, ticketHash } from '../store.mjs'

async function setup(t) {
  const state = await mkdtemp(join(tmpdir(), 'walnut-code-'))
  const store = new Store(privateState(state))
  t.after(async () => {
    store.close()
    await rm(state, { recursive: true, force: true })
  })
  return { state, store }
}

test('数次使用同一码，修改剩余次数不清空历史，不能扣掉占用中的名额', async (t) => {
  const { state, store } = await setup(t)
  const { id, code } = store.issue('eyegaze', 3, 30, '视频')
  const editor = new Store(state)
  try {
    assert.equal(store.verify(code.toLowerCase().replaceAll('-', ' ')).id, id)
    assert.throws(() => store.verify(id))
    assert.equal(store.verify(code).remaining, 3)
    assert.equal(JSON.stringify(store.list()).includes(code), false)
    for (let i = 0; i < 2; i++) {
      const job = hex(16)
      store.reserve(job, ticketHash(hex(24)), id)
      assert.equal(editor.balance(id).held, 1)
      assert.throws(() => editor.edit(id, 'set', 0))
      assert.throws(() => editor.reserve(hex(16), ticketHash(hex(24)), id))
      assert.equal(store.next().id, job)
      store.settle(job)
      assert.throws(() => store.settle(job))
    }
    assert.equal(store.verify(code).remaining, 1)
    assert.equal(editor.edit(id, 'add', 4).remaining, 5)
    assert.equal(editor.edit(id, 'add', -2).remaining, 3)
    assert.equal(editor.edit(id, 'set', 6).used, 2)
    assert.equal(store.verify(code).remaining, 6)
    const history = store.activity(id)
    assert.deepEqual(history.filter(row => row.action === 'issue').map(row => row.value), [3])
    assert.deepEqual(history.filter(row => row.action === 'add').map(row => [row.previous, row.value]), [[5, 3], [1, 5]])
    assert.ok(history.some(row => row.action === 'set' && row.previous === 3 && row.value === 6))
    for (const n of [-1, 0.5, Number.NaN, 100001, '1'])
      assert.throws(() => editor.edit(id, 'set', n))
    editor.edit(id, 'pause')
    assert.throws(() => store.canSubmit(store.verify(code)))
    editor.edit(id, 'resume')
    store.canSubmit(store.verify(code))
    editor.edit(id, 'set', 0)
    assert.throws(() => store.canSubmit(store.verify(code)))
    editor.edit(id, 'set', 1)
    editor.db.prepare('UPDATE codes SET expires=? WHERE id=?').run(Date.now() - 1, id)
    assert.throws(() => store.canSubmit(store.verify(code)))
    const wal = await readFile(join(state, 'ledger.sqlite-wal'))
    assert.equal(wal.includes(Buffer.from(code.replaceAll('-', ''))), false)
    assert.equal(wal.includes(Buffer.from(code)), false)
  }
  finally {
    editor.close()
  }
})

test('总次数含已用，修改时保留占用和到期日，不能覆盖刚结束的扣次', async (t) => {
  const { state, store } = await setup(t)
  const { id } = store.issue('swiftcap', 5, 30)
  const editor = new Store(state)
  t.after(() => editor.close())
  const expires = store.balance(id).expires
  for (let i = 0; i < 2; i++) {
    store.reserve(hex(16), ticketHash(hex(24)), id)
    store.settle(store.next().id)
  }
  const before = editor.list()[0]
  assert.equal(before.used, 2)
  assert.equal(before.remaining, 3)
  assert.equal(editor.edit(id, 'total', 10, before).remaining, 8)
  assert.equal(editor.edit(id, 'set', 10).remaining, 10)
  assert.equal(editor.edit(id, 'total', 5).remaining, 3)
  assert.equal(editor.edit(id, 'add', 10).remaining, 13)
  assert.throws(() => editor.edit(id, 'total', 1), { status: 409 })
  assert.throws(() => editor.edit(id, 'total', 2.5), { status: 400 })
  assert.equal(editor.edit(id, 'total', 2).remaining, 0)
  editor.edit(id, 'total', 5)
  store.reserve(hex(16), ticketHash(hex(24)), id)
  assert.throws(() => editor.edit(id, 'total', 2), { status: 409 })
  const active = editor.edit(id, 'total', 3)
  assert.equal(active.held, 1)
  assert.equal(active.remaining, 1)
  store.settle(store.next().id)
  assert.throws(() => editor.edit(id, 'total', 10, active), { status: 409 })
  const current = editor.list()[0]
  assert.equal(current.used, 3)
  assert.equal(current.remaining, 0)
  assert.equal(current.expires, expires)
  assert.ok(store.activity(id).some(row => row.action === 'total' && row.previous === 3 && row.value === 8))
})

test('管理员暂停后付费任务失败，旧页面不能跳过待核账状态', async (t) => {
  const { store } = await setup(t)
  const { id } = store.issue('onecap', 2 * pricing.front)
  store.reserve(hex(16), ticketHash(hex(24)), id)
  const job = store.next()
  const before = store.edit(id, 'pause')
  store.settle(job.id, '生成中断', true)
  assert.throws(() => store.edit(id, 'resume', undefined, before), { status: 409 })
  const current = store.list()[0]
  assert.equal(current.pause, 'review')
  assert.equal(current.remaining, 2 * pricing.front)
  assert.equal(store.edit(id, 'resume', undefined, current).pause, null)
})

test('只允许指定项目和独占队列，拒绝仓库中的数据目录，付费调用需单独开启', async (t) => {
  const { state, store } = await setup(t)
  const lock = ownQueue(state)
  assert.throws(() => ownQueue(state))
  lock.close()
  ownQueue(state).close()
  assert.throws(() => privateState(join(repo, 'public')))
  assert.throws(() => settings({ WALNUT_ORIGIN: 'http://example.com' }))
  assert.throws(() => settings({ WALNUT_PROJECTS: 'onecap' }))
  assert.throws(() => settings({ WALNUT_PROJECTS: 'unknown' }))
  assert.throws(() => store.issue('__proto__', 2))
  assert.throws(() => store.issue('swiftcap', 0))
  assert.throws(() => store.issue('onecap', 1, -1))
})

test('端口被占用时不启动排队的付费任务', async (t) => {
  const { state, store } = await setup(t)
  const { id } = store.issue('onecap', pricing.front)
  const job = hex(16)
  const receipt = ticketHash(hex(24))
  store.reserve(job, receipt, id)
  const listener = await admin({ state, adminPort: 0 })
  try {
    const port = Number(new URL(listener.url).port)
    let runs = 0
    await assert.rejects(serve({ state, port, enabled: ['onecap'] }, async () => runs++), { code: 'EADDRINUSE' })
    assert.equal(runs, 0)
    assert.equal(store.byReceipt(receipt).state, 'queued')
    assert.equal(store.balance(id).remaining, pricing.front)
  }
  finally {
    await listener.stop()
  }
})

test('OneCap 使用独立工作目录，交付头模和配套环境光，生图回执只计数', async (t) => {
  const { state } = await setup(t)
  const one = join(state, 'fixture')
  const work = join(state, 'work')
  await mkdir(one)
  await mkdir(work)
  await writeFile(join(work, '0.png'), 'sample')
  // A local stub checks the command contract without calling any model or network.
  await writeFile(join(one, 'onecap'), `#!/bin/sh
set -eu
test "$#" = 4
test "$1" = run
test "$2" = "$TMPDIR/0.png"
test "$3" = -o
test "$4" = "$TMPDIR/output"
test "$CUDA_VISIBLE_DEVICES" = 1
mkdir -p "$4/input/records"
for view in head front profiles
do
  printf '{"state":"complete","details":"private"}' > "$4/input/records/$view.json"
done
printf 'private parameters' > "$4/head.npz"
printf 'model for download' > "$4/head.glb"
printf 'environment' > "$4/head.hdr"
`, { mode: 0o700 })
  await execute({ one, enabled: ['onecap'], gpu: '1' }, 'onecap', state, new AbortController().signal)
  assert.deepEqual(results('eyegaze'), ['gaze.mp4'])
  assert.deepEqual(results('onecap'), ['head.glb', 'head.hdr'])
  assert.equal(await readFile(join(state, 'result/head.glb'), 'utf8'), 'model for download')
  assert.equal(await readFile(join(state, 'result/head.hdr'), 'utf8'), 'environment')
  await assert.rejects(readFile(join(state, 'result/head.npz')), { code: 'ENOENT' })
  assert.deepEqual(await imageReceipts(state), { attempts: 3, complete: 3 })
})

test('重启不重放中断的付费任务，正常排队任务继续，清理过期结果和意外残留的上传', async (t) => {
  const { state, store } = await setup(t)
  const first = store.issue('onecap', 2 * pricing.front)
  const second = store.issue('eyegaze', 1)
  const paid = hex(16)
  const waiting = hex(16)
  const abandoned = hex(16)
  const ticket = ticketHash(hex(24))
  const other = ticketHash(hex(24))
  store.reserve(paid, ticket, first.id)
  store.next()
  store.reserve(waiting, other, second.id)
  for (const id of [paid, waiting, abandoned]) {
    const path = join(state, 'jobs', id, 'work')
    await mkdir(path, { recursive: true, mode: 0o700 })
    await writeFile(join(path, 'input'), 'private')
  }
  const receipts = join(state, 'jobs', paid, 'work/output/input/records')
  await mkdir(receipts, { recursive: true })
  await writeFile(join(receipts, 'head.json'), '{"state":"complete","reference_sha256":["private"]}')
  await writeFile(join(receipts, 'front.json'), '{"state":"submitted"}')
  await writeFile(join(receipts, 'profiles.json'), '{"sta')
  const started = []
  const queue = new Queue({ state, enabled: ['onecap', 'eyegaze'] }, store, async (_, project, folder) => {
    started.push(project)
    await mkdir(join(folder, 'result'))
    await writeFile(join(folder, 'result', 'review.zip'), 'complete')
  })
  try {
    await queue.recover()
    queue.kick()
    await queue.active
    assert.deepEqual(started, ['eyegaze'])
    assert.equal(store.status(store.byReceipt(ticket)).state, 'failed')
    assert.equal(store.balance(first.id).remaining, 2 * pricing.front)
    assert.equal(store.balance(first.id).paused, true)
    const events = store.activity(first.id)
    assert.deepEqual([events[0].attempts, events[0].complete], [3, 1])
    assert.ok(!JSON.stringify(events).includes('private'))
    assert.ok(!JSON.stringify(store.status(store.byReceipt(ticket))).includes('attempts'))
    assert.equal(store.status(store.byReceipt(other)).state, 'done')
    assert.equal(store.balance(second.id).remaining, 0)
    for (const id of [paid, waiting, abandoned])
      await assert.rejects(readFile(join(state, 'jobs', id, 'work', 'input')))
    store.db.prepare('UPDATE jobs SET expires=? WHERE id=?').run(Date.now() - day, waiting)
    assert.throws(() => store.status(store.byReceipt(other)))
    await queue.clean()
    await assert.rejects(readFile(join(state, 'jobs', waiting, 'result', 'review.zip')))
    assert.equal(store.byReceipt(other).state, 'removed')
    const deduction = store.activity(second.id).find(row => row.action === 'removed')
    assert.equal(deduction.value, 0)
    store.forget(paid)
    const released = store.activity(first.id).find(row => row.action === 'removed')
    assert.equal(released.value, null)
  }
  finally {
    await queue.stop()
  }
})

test('仅本机管理链接可修改积分，列表从不回传完整码或摘要', async (t) => {
  const { state, store } = await setup(t)
  const listener = await admin({ state, adminPort: 0 })
  const url = new URL(listener.url)
  const request = (body, token = url.hash.slice(1), origin = url.origin) => fetch(`${url.origin}/codes`, {
    method: 'POST',
    headers: { 'Origin': origin, 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  try {
    const command = { action: 'issue', project: 'onecap', count: pricing.front }
    assert.equal((await request(command, hex(24))).status, 401)
    assert.equal((await request(command, undefined, 'https://invalid.test')).status, 403)
    assert.equal(store.list().length, 0)
    const { issued } = await (await request(command)).json()
    const value = pricing.front + 9
    const { codes } = await (await request({ action: 'set', id: issued.id, value })).json()
    assert.equal(store.verify(issued.code).remaining, value)
    assert.ok(!('hash' in codes[0]) && !('code' in codes[0]))
    assert.equal((await request({ action: 'set', id: issued.id, value: 20, expected: { remaining: pricing.front, held: 0, used: 0 } })).status, 409)
    assert.equal(store.balance(issued.id).remaining, value)
    const receipt = ticketHash(hex(24))
    const id = hex(16)
    store.reserve(id, receipt, issued.id)
    store.next()
    store.settle(id)
    const listed = await (await request({ action: 'list' })).json()
    assert.deepEqual(listed.refs, [{ ref: id.slice(0, 10), code: issued.id }])
    const log = await (await request({ action: 'activity', id: issued.id })).json()
    assert.ok(log.events.some(event => event.action === 'done' && event.ref === id.slice(0, 10)))
    assert.ok(log.events.some(event => event.action === 'set' && event.value === value))
    for (const secret of [issued.code, receipt, id])
      assert.ok(!JSON.stringify([listed, log]).includes(secret))
    assert.equal((await request({ action: 'add', id: issued.id, value: -10 })).status, 409)
    assert.equal((await request({ action: 'set', id: issued.id, value: 0 })).status, 200)
  }
  finally {
    await listener.stop()
  }
})
