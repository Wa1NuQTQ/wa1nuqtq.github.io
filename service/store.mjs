import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { day, digest, hex, requireThat } from './common.mjs'
import { projects, retentionHours } from './src/catalog.ts'
import { pricing, views } from './src/pricing.ts'

const limit = project => project === 'onecap' ? 10000000 : 100000
const maxPending = 6

// "onecap" in codes is the original points wallet. Keep its id and ledger
// intact. jobs.project always identifies the actual service being run.
export function jobPrice(project, mode, wallet = 'onecap') {
  requireThat(projects.includes(project), 400, '请选择一个项目。')
  if (wallet !== 'onecap') {
    requireThat(wallet === project, 403, '旧次数码仅限原项目使用。')
    return 1
  }
  if (project !== 'onecap')
    return pricing[project]
  requireThat(Object.hasOwn(views, mode), 400, '请选择有效的照片组合。')
  return views[mode].cost
}
const blocked = '使用码无效，请核对保存的完整使用码。'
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
  requireThat(/^[0-9a-f]{48}$/.test(ticket), 400, '任务凭据无效，请在「我的任务」中重新选择。')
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
    `)
    // Every prior OneCap use keeps its purchasing power for one front view.
    // The version check runs inside the same write transaction as the conversion.
    this.atomic(() => {
      if (this.db.prepare('PRAGMA user_version').get().user_version !== 0)
        return
      const rate = pricing.front
      this.db.exec(`
        ALTER TABLE jobs ADD COLUMN cost INTEGER NOT NULL DEFAULT 1 CHECK(cost > 0);
        ALTER TABLE jobs ADD COLUMN mode TEXT NOT NULL DEFAULT 'front';
        ALTER TABLE edits ADD COLUMN request_id TEXT;
        ALTER TABLE edits ADD COLUMN amount_jiao INTEGER;
        ALTER TABLE edits ADD COLUMN reference TEXT;
        CREATE UNIQUE INDEX edit_request ON edits(request_id);
        CREATE UNIQUE INDEX edit_reference ON edits(reference);
        UPDATE codes SET remaining=remaining*${rate},used=used*${rate} WHERE project='onecap';
        UPDATE jobs SET cost=${rate},balance_after=balance_after*${rate} WHERE project='onecap';
        UPDATE edits SET value=value*${rate},previous=previous*${rate}
          WHERE code IN (SELECT id FROM codes WHERE project='onecap');
        DROP VIEW IF EXISTS balances;
        CREATE VIEW balances AS
          SELECT id, project, label, created, expires, remaining, used, pause,
            COALESCE((SELECT cost FROM jobs WHERE code=codes.id AND state IN ('queued','running')),0) AS held
          FROM codes;
        PRAGMA user_version = 1;
      `)
    })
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
    requireThat(Number.isInteger(count) && count > 0 && count <= limit(project), 400, `初始额度应为 1 到 ${limit(project)} 的整数。`)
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
      this.db.prepare('INSERT INTO edits(code,at,action,value,previous) VALUES(?,?,?,?,?)').run(id, now, action, count, 0)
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
      SELECT at,action,value,previous,ref,attempts,complete,cost,amount_jiao AS amountJiao,reference,project FROM (
        SELECT at,action,value,previous,NULL AS ref,NULL AS attempts,NULL AS complete,NULL AS cost,amount_jiao,reference,rowid AS seq,NULL AS project FROM edits WHERE code=?
        UNION ALL
        SELECT coalesce(finished,created),state,balance_after,NULL,substr(id,1,10),attempts,complete,cost,NULL,NULL,jobs.rowid,project
          FROM jobs LEFT JOIN images ON images.job=jobs.id WHERE code=?
      ) ORDER BY at DESC,ref IS NOT NULL DESC,seq DESC LIMIT 30`).all(id, id)
  }

  recordImages(id, { attempts, complete }) {
    this.db.prepare('INSERT OR IGNORE INTO images VALUES(?,?,?)').run(id, attempts, complete)
  }

  recharge({ id, value, amountJiao, reference = '', requestId, expected }) {
    requireThat(typeof requestId === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestId), 400, '充值请求编号无效。')
    requireThat(typeof id === 'string' && /^[0-9A-F]{8}$/.test(id), 400, '请输入 8 位编号。')
    requireThat(typeof reference === 'string' && /^[\w-]{0,40}$/.test(reference), 400, '请核对收款单号。')
    requireThat(Number.isSafeInteger(value) && value > 0 && value <= limit('onecap'), 400, '请填写要增加的正整数积分。')
    requireThat(Number.isSafeInteger(amountJiao) && (amountJiao === 0 || amountJiao * pricing.pointsPerYuan === value * 10), 400, '金额与积分不符。')
    const ref = reference.toUpperCase() || null
    return this.atomic(() => {
      const prior = this.db.prepare('SELECT * FROM edits WHERE request_id=?').get(requestId)
      if (prior) {
        requireThat(prior.code === id && prior.value - prior.previous === value && prior.amount_jiao === amountJiao && prior.reference === ref, 409, '本次请求已使用，请核对历史记录。')
        return
      }
      if (ref)
        requireThat(!this.db.prepare('SELECT 1 FROM edits WHERE reference=?').get(ref), 409, '此单号已入账，请核对历史记录。')
      const row = this.db.prepare('SELECT * FROM balances WHERE id=?').get(id)
      requireThat(row?.project === 'onecap', 404, '未找到积分账户。')
      requireThat(!row.pause && (!row.expires || row.expires > Date.now()), 409, '该码已暂停或过期。')
      requireThat(expected && ['remaining', 'held', 'used', 'pause'].every(k => row[k] === expected[k]), 409, '余额或状态已变化，请刷新后核对。')
      const after = row.remaining + value
      requireThat(after <= limit(row.project), 409, '超过余额上限。')
      this.db.prepare('UPDATE codes SET remaining=? WHERE id=?').run(after, id)
      this.db.prepare(`INSERT INTO edits(code,at,action,value,previous,request_id,amount_jiao,reference)
        VALUES(?,?,'recharge',?,?,?,?,?)`).run(id, Date.now(), after, row.remaining, requestId, amountJiao, ref)
    })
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
          requireThat(expected.remaining === row.remaining && expected.held === row.held && expected.used === row.used, 409, '编辑期间余额已变化。请刷新列表后重新核对。')
        }
        requireThat(Number.isSafeInteger(value), 400, '额度必须是整数。')
        if (action === 'total') {
          requireThat(value >= row.used + row.held, 409, `总额不能少于已用和占用的 ${row.used + row.held}。`)
          count = value - row.used
        }
        else {
          count = action === 'set' ? value : count + value
        }
        requireThat(count >= row.held && count <= limit(row.project), 409, `余额需在 ${row.held} 到 ${limit(row.project)} 之间，包含占用额度。`)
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
      this.db.prepare('INSERT INTO edits(code,at,action,value,previous) VALUES(?,?,?,?,?)').run(id, Date.now(), action, count, row.remaining)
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
  canSubmit(code, mode = 'front', project = code.project) {
    requireThat(!code.paused, 403, '这个码已暂停，请联系我核对。')
    requireThat(!code.expired, 403, '这个码已过期，请联系我。')
    requireThat(!code.held, 409, '这个码已有一个任务在处理，请稍后再提交。')
    const cost = jobPrice(project, mode, code.project)
    requireThat(!code.pending, 409, '这个码还未充值，请私聊发送 8 位编号。')
    requireThat(code.remaining >= cost, 409, code.project === 'onecap' ? `积分不足，本次需要 ${cost} 积分。` : '次数已用完。')
    const { n } = this.db.prepare('SELECT count(*) AS n FROM jobs WHERE state IN (\'queued\',\'running\')').get()
    requireThat(n < maxPending, 503, '队列暂时已满，请稍后再试。')
    return cost
  }

  reserve(id, receipt, code, mode = 'front', project) {
    this.atomic(() => {
      const balance = this.balance(code)
      const service = project ?? balance.project
      const cost = this.canSubmit(balance, mode, service)
      this.db.prepare(`INSERT INTO jobs(id,receipt,code,project,state,created,mode,cost)
        VALUES(?,?,?,?,'queued',?,?,?)`)
        .run(id, receipt, code, service, Date.now(), mode, cost)
    })
  }

  history(code) {
    const jobs = this.db.prepare(`SELECT * FROM jobs WHERE code=? AND state!='removed'
      AND (expires IS NULL OR expires > ?) ORDER BY created DESC, rowid DESC`).all(code, Date.now())
    return jobs.map(job => ({ ...this.status(job), id: job.id }))
  }

  ownedJob(code, id) {
    requireThat(/^[0-9a-f]{32}$/.test(id), 400, '任务编号不正确。')
    return this.db.prepare('SELECT * FROM jobs WHERE id=? AND code=?').get(id, code)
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
      const job = this.db.prepare('SELECT code,cost FROM jobs WHERE id=? AND state=\'running\'').get(id)
      requireThat(job, 409, '该任务已经结束。')
      let remaining = null
      if (!message) {
        remaining = this.db.prepare('UPDATE codes SET remaining=remaining-?, used=used+? WHERE id=? RETURNING remaining').get(job.cost, job.cost, job.code).remaining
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
    return { ref: id.slice(0, 10), mode: job.mode, cost: job.cost, project, state, created, expires, message, ahead, elapsed, balance: this.balance(code) }
  }

  forget(id) {
    this.db.prepare('UPDATE jobs SET state=\'removed\',message=NULL WHERE id=? AND state IN (\'done\',\'failed\')').run(id)
  }

  close() {
    this.db.close()
  }
}
