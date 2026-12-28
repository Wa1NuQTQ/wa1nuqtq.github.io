import { readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { imageReceipts } from './algorithms.mjs'
import { day, DemoError, privateState } from './common.mjs'

const rmTree = path => rm(path, { recursive: true, force: true, maxRetries: 2 })
const failed = '这次处理没有完成，未扣费。请检查输入，或将任务编号发给我。'
const review = '处理已中断，未扣费。由于生成服务可能已计费，这个码已暂停，请将任务编号发给我核对。'

export class Queue {
  constructor(config, store, runner) {
    this.root = join(config.state, 'jobs')
    this.config = config
    this.store = store
    this.runner = runner
    this.control = new AbortController()
    this.active = null
  }

  async progress(job) {
    const stage = this.current?.id === job.id ? this.current.stage : 'starting'
    if (stage === 'references') {
      const { complete } = await imageReceipts(join(this.root, job.id))
      return { stage, complete }
    }
    return { stage }
  }

  async recover() {
    privateState(this.root)
    // A previous worker may have crashed after sending a paid request.
    // Only queued jobs may be started. Never replay a running one.
    for (const job of this.store.db.prepare('SELECT * FROM jobs WHERE state=\'running\'').all()) {
      const paid = job.project === 'onecap'
      if (paid)
        this.store.recordImages(job.id, await imageReceipts(join(this.root, job.id)))
      this.store.settle(job.id, paid ? review : failed, paid)
    }
    const pending = this.store.db.prepare('SELECT state FROM jobs WHERE id=?')
    for (const id of await readdir(this.root)) {
      if (!/^[0-9a-f]{32}$/.test(id))
        continue
      const entry = pending.get(id)
      if (entry?.state !== 'queued' && entry?.state !== 'done')
        await rmTree(join(this.root, id))
    }
    await this.clean()
    this.timer = setInterval(() => this.clean().catch(() => console.warn('清理未完成，将在下次检查时重试。')), 60000)
    this.timer.unref()
  }

  async clean() {
    const now = Date.now()
    for (const { id } of this.store.db.prepare('SELECT id FROM jobs WHERE expires<=? AND state!=\'removed\'').all(now))
      await this.remove(id)
    this.store.db.prepare('DELETE FROM jobs WHERE state=\'removed\' AND finished<?').run(now - 30 * day)
  }

  async remove(id) {
    await rmTree(join(this.root, id))
    this.store.forget(id)
  }

  kick() {
    if (this.active || this.control.signal.aborted)
      return
    this.active = this.process().catch(() => {
      console.error('队列写入失败。请检查任务目录和磁盘空间，排除故障后重启。')
      this.control.abort()
    }).finally(() => {
      this.active = null
    })
  }

  async process() {
    const { signal } = this.control
    while (!signal.aborted) {
      const job = this.store.next()
      if (!job)
        break
      const folder = join(this.root, job.id)
      const paid = job.project === 'onecap'
      const enabled = this.config.enabled.includes(job.project) && !this.store.balance(job.code).paused
      const current = { id: job.id, stage: 'starting' }
      this.current = current
      let message = ''
      try {
        if (enabled)
          await this.runner(this.config, job.project, folder, signal, job.mode, (stage) => { current.stage = stage })
        else
          message = '当前项目或使用码已暂停，未扣费。'
      }
      catch (error) {
        message = paid ? review : error instanceof DemoError ? error.message : failed
        console.warn(`${job.project} 任务 ${job.id.slice(0, 10)} 未完成。`)
      }
      if (enabled && paid)
        this.store.recordImages(job.id, await imageReceipts(folder))
      // Only the finished deliverables survive a successful job.
      if (message)
        await rmTree(folder)
      else
        await rmTree(join(folder, 'work'))
      this.store.settle(job.id, message, enabled && paid && !!message)
      this.current = null
    }
  }

  async stop() {
    clearInterval(this.timer)
    this.control.abort()
    await this.active
  }
}
