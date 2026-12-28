import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { day, digest, hex, requireThat } from './common.mjs'
import { projects, retentionHours } from './src/catalog.ts'

const maxUses = 100000
const maxPending = 6
const blocked = '使用码无效，请核对收到的完整使用码。'
// A code stays pending through a pause/resume. Once funded, zero means used up.
const accountQuery = `SELECT balances.*,
    remaining = 0 AND used = 0
    AND EXISTS (SELECT 1 FROM edits WHERE code=balances.id AND action='claim')
    AND NOT EXISTS (SELECT 1 FROM edits WHERE code=balances.id AND value>0) AS pending
  FROM balances`

function codeHash(value) {
  const compact = value.toUpperCase().replace(/[\s-]/g, '')
  requireThat(/^WC[0-9A-F]{40}$/.test(compact), 403, blocked)
  return digest(compact)
}

export function ticketHash(ticket) {
  requireThat(/^[0-9a-f]{48}$/.test(ticket), 400, '请粘贴完整的取件码。')
  return digest(ticket)
}

// The public server owns the sole queue. CLI and local admin have independent
// connections to ledger.sqlite. The OS releases this separate lock on exit.
export function ownQueue(state) {
  const lock = new DatabaseSync(join(state, 'worker.lock'))
  try {
    lock.exec('BEGIN EXCLUSIVE')
    return lock
  }
  catch {
    lock.close()
    requireThat(false, 409, '这个任务目录已有一个演示服务在运行。')
  }
}

export class Store {
  constructor(state) {
    this.db = new DatabaseSync(join(state, 'ledger.sqlite'), { timeout: 5000 })
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS codes (
        id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, project TEXT NOT NULL,
        label TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER,
        remaining INTEGER NOT NULL CHECK(remaining >= 0), used INTEGER NOT NULL DEFAULT 0,
        pause TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY, receipt TEXT NOT NULL UNIQUE,
        code TEXT NOT NULL REFERENCES codes(id), project TEXT NOT NULL,
        state TEXT NOT NULL CHECK(state IN ('queued','running','done','failed','removed')),
        created INTEGER NOT NULL, finished INTEGER, expires INTEGER, message TEXT,
        balance_after INTEGER
      ) STRICT;
      CREATE INDEX IF NOT EXISTS jobs_state ON jobs(state, created);
      CREATE INDEX IF NOT EXISTS code_jobs ON jobs(code,created DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS one_active ON jobs(code) WHERE state IN ('queued','running');
      CREATE TABLE IF NOT EXISTS images (
        job TEXT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
        attempts INTEGER NOT NULL, complete INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS edits (
        code TEXT NOT NULL REFERENCES codes(id), at INTEGER NOT NULL,
        action TEXT NOT NULL, value INTEGER NOT NULL, previous INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS code_edits ON edits(code,at DESC);
      CREATE INDEX IF NOT EXISTS claim_time ON edits(at) WHERE action='claim';
      CREATE VIEW IF NOT EXISTS balances AS
        SELECT id, project, label, created, expires, remaining, used, pause,
          (SELECT count(*) FROM jobs WHERE code=codes.id AND state IN ('queued','running')) AS held
        FROM codes;
    `)
  }

  atomic(fn) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    }
    catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  issue(project, count, days = 0, label = '') {
    requireThat(projects.includes(project), 400, '请选择一个项目。')
    requireThat(Number.isInteger(count) && count > 0 && count <= maxUses, 400, '使用次数应为 1 到 100000 的整数。')
    requireThat(Number.isInteger(days) && days >= 0 && days <= 3650, 400, '有效期可填 0 到 3650 天，0 表示长期有效。')
    requireThat(typeof label === 'string' && label.length <= 40 && !/\p{C}/u.test(label), 400, '备注最多 40 个字符，请勿填写敏感信息。')
    return this.#create(project, count, days, label.trim(), 'issue')
  }

  claim() {
    // Public requests never choose the product, credit, validity or label.
    const { n } = this.db.prepare('SELECT count(*) AS n FROM edits WHERE action=\'claim\' AND at>?').get(Date.now() - 3600000)
    requireThat(n < 150, 429, '当前领取人数较多，请稍后重试或联系我。')
    return this.#create('onecap', 0, 0, '自助领取', 'claim')
  }

  #create(project, count, days, label, action) {
    const now = Date.now()
    return this.atomic(() => {
      const insert = this.db.prepare('INSERT INTO codes(id,hash,project,label,created,expires,remaining) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
      let id, code
      do {
        const parts = hex(20).toUpperCase().match(/.{8}/g)
        id = parts[0]
        code = `WC-${parts.join('-')}`
      } while (!insert.run(id, codeHash(code), project, label, now, days ? now + day * days : null, count).changes)
      this.db.prepare('INSERT INTO edits VALUES(?,?,?,?,?)').run(id, now, action, count, 0)
      return { id, code }
    })
  }

  list() {
    return this.db.prepare(`${accountQuery} ORDER BY created DESC, id`).all()
  }

  // Support requests quote the public task number. Leave receipts, inputs and
  // file paths out of the local management API, even when searching a job.
  references() {
    return this.db.prepare('SELECT code,substr(id,1,10) AS ref FROM jobs').all()
  }

  activity(id) {
    // A cleared file can belong to either a successful or a failed job.
    // Keep its debit visible until the job metadata itself expires.
    return this.db.prepare(`
      SELECT at,action,value,previous,ref,attempts,complete FROM (
        SELECT at,action,value,previous,NULL AS ref,NULL AS attempts,NULL AS complete,rowid AS seq FROM edits WHERE code=?
        UNION ALL
        SELECT coalesce(finished,created),state,balance_after,NULL,substr(id,1,10),attempts,complete,jobs.rowid
          FROM jobs LEFT JOIN images ON images.job=jobs.id WHERE code=?
      ) ORDER BY at DESC,ref IS NOT NULL DESC,seq DESC LIMIT 30`).all(id, id)
  }

  recordImages(id, { attempts, complete }) {
    this.db.prepare('INSERT OR IGNORE INTO images VALUES(?,?,?)').run(id, attempts, complete)
  }

  edit(id, action, value, expected) {
    return this.atomic(() => {
      const row = this.db.prepare('SELECT * FROM balances WHERE id=?').get(id)
      requireThat(row, 404, '找不到这个编号。')
      let count = row.remaining
      let pause = row.pause
      if (action === 'set' || action === 'total' || action === 'add') {
        if (expected) {
          requireThat(!Object.hasOwn(expected, 'pause') || expected.pause === row.pause, 409, '使用码状态已变化。请刷新列表，核对后再操作。')
          requireThat(expected.remaining === row.remaining && expected.held === row.held && expected.used === row.used, 409, '编辑期间次数发生了变化。请关闭窗口并刷新列表，再确认次数。')
        }
        requireThat(Number.isSafeInteger(value), 400, '次数必须是整数。')
        if (action === 'total') {
          requireThat(value >= row.used + row.held, 409, `总次数不能少于已用和占用的 ${row.used + row.held} 次。`)
          count = value - row.used
        }
        else {
          count = action === 'set' ? value : count + value
        }
        requireThat(count >= row.held && count <= maxUses, 409, `剩余次数需在 ${row.held} 到 ${maxUses} 之间，含任务占用的次数。`)
      }
      else if (action === 'pause' || action === 'resume') {
        // A job may have failed after the owner opened this page. In that case
        // the next resume needs the review prompt, even if it was paused before.
        if (expected)
          requireThat(expected.pause === row.pause, 409, '使用码状态已变化。请刷新列表，核对后再操作。')
        pause = action === 'pause' ? (row.pause || 'owner') : null
      }
      else {
        requireThat(false, 400, '未知的操作。')
      }
      this.db.prepare('UPDATE codes SET remaining=?,pause=? WHERE id=?').run(count, pause, id)
      this.db.prepare('INSERT INTO edits VALUES(?,?,?,?,?)').run(id, Date.now(), action, count, row.remaining)
      return this.db.prepare(`${accountQuery} WHERE id=?`).get(id)
    })
  }

  verify(raw) {
    const row = this.db.prepare('SELECT * FROM codes WHERE hash=?').get(codeHash(raw))
    requireThat(row, 403, blocked)
    return this.balance(row.id)
  }

  balance(id) {
    const row = this.db.prepare(`${accountQuery} WHERE id=?`).get(id)
    return {
      project: row.project,
      remaining: row.remaining,
      held: row.held,
      paused: !!row.pause,
      pending: !!row.pending,
      expires: row.expires,
      expired: row.expires !== null && row.expires <= Date.now(),
      id,
    }
  }

  // Check before reading any bytes, then again in the transaction after decoding.
  canSubmit(code) {
    requireThat(!code.paused, 403, '这个码已暂停，请联系我核对。')
    requireThat(!code.expired, 403, '这个码已过期，请联系我。')
    requireThat(!code.held, 409, '这个码已有一个任务在处理，请稍后再提交。')
    requireThat(!code.pending, 409, '这个码还未开通，请私下联系我并提供开通编号。')
    requireThat(code.remaining > 0, 409, '次数已用完，若需增加请通过个人 QQ 私聊联系我。')
    const { n } = this.db.prepare('SELECT count(*) AS n FROM jobs WHERE state IN (\'queued\',\'running\')').get()
    requireThat(n < maxPending, 503, '队列暂时已满，请稍后再试。')
  }

  reserve(id, receipt, code) {
    this.atomic(() => {
      this.canSubmit(this.balance(code))
      this.db.prepare('INSERT INTO jobs(id,receipt,code,project,state,created) SELECT ?,?,id,project,\'queued\',? FROM codes WHERE id=?')
        .run(id, receipt, Date.now(), code)
    })
  }

  byReceipt(receipt) {
    return this.db.prepare('SELECT * FROM jobs WHERE receipt=?').get(receipt)
  }

  next() {
    return this.atomic(() => {
      const job = this.db.prepare('SELECT * FROM jobs WHERE state=\'queued\' ORDER BY created,rowid LIMIT 1').get()
      if (job)
        this.db.prepare('UPDATE jobs SET state=\'running\' WHERE id=?').run(job.id)
      return job
    })
  }

  settle(id, message = '', review = false) {
    const now = Date.now()
    this.atomic(() => {
      const job = this.db.prepare('SELECT code FROM jobs WHERE id=? AND state=\'running\'').get(id)
      requireThat(job, 409, '该任务已经结束。')
      let remaining = null
      if (!message) {
        remaining = this.db.prepare('UPDATE codes SET remaining=remaining-1, used=used+1 WHERE id=? RETURNING remaining').get(job.code).remaining
      }
      else if (review) {
        // A failed external call may already have cost money. No automatic retry.
        this.db.prepare('UPDATE codes SET pause=\'review\' WHERE id=?').run(job.code)
      }
      this.db.prepare('UPDATE jobs SET state=?,message=?,finished=?,expires=?,balance_after=? WHERE id=?')
        .run(message ? 'failed' : 'done', message, now, now + retentionHours * 3600000, remaining, id)
    })
  }

  status(job) {
    const { id, project, code, created, state, expires, message } = job
    requireThat(state !== 'removed' && (!expires || expires > Date.now()), 410, '任务已清理，结果不再保留。')
    const ahead = state === 'queued'
      ? this.db.prepare('SELECT count(*) AS n FROM jobs WHERE state=\'running\' OR (state=\'queued\' AND created < ?)').get(created).n
      : 0
    const elapsed = Math.max(0, Math.floor(((job.finished ?? Date.now()) - created) / 1000))
    return { ref: id.slice(0, 10), project, state, created, expires, message, ahead, elapsed, balance: this.balance(code) }
  }

  forget(id) {
    this.db.prepare('UPDATE jobs SET state=\'removed\',message=NULL WHERE id=? AND state IN (\'done\',\'failed\')').run(id)
  }

  close() {
    this.db.close()
  }
}
