import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { day, digest, hex } from '../common.mjs'
import { pricing } from '../src/pricing.ts'
import { Store, ticketHash } from '../store.mjs'

// Build the former schema independently so the test starts without point columns.
function legacyLedger(state) {
  const db = new DatabaseSync(join(state, 'ledger.sqlite'))
  try {
    db.exec(`
      CREATE TABLE codes (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, project TEXT,
        label TEXT, created INTEGER, expires INTEGER, remaining INTEGER, used INTEGER, pause TEXT) STRICT;
      CREATE TABLE jobs (id TEXT PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, code TEXT REFERENCES codes(id),
        project TEXT, state TEXT, created INTEGER, finished INTEGER, expires INTEGER,
        message TEXT, balance_after INTEGER) STRICT;
      CREATE TABLE edits (code TEXT REFERENCES codes(id), at INTEGER, action TEXT,
        value INTEGER, previous INTEGER) STRICT;
      CREATE VIEW balances AS SELECT codes.*,
        (SELECT count(*) FROM jobs WHERE code=codes.id AND state IN ('queued','running')) AS held FROM codes;
    `)
    const now = Date.now()
    const expires = now + day
    return ['onecap', 'swiftcap', 'eyegaze'].map((project) => {
      const key = hex(20).toUpperCase()
      const id = key.slice(0, 8)
      const code = `WC-${key.match(/.{8}/g).join('-')}`
      const ticket = hex(24)
      const done = hex(16)
      const queued = hex(16)
      db.prepare('INSERT INTO codes VALUES(?,?,?,?,?,?,?,?,?)')
        .run(id, digest(`WC${key}`), project, '旧用户', now - 500, expires, 4, 1, null)
      const edit = db.prepare('INSERT INTO edits VALUES(?,?,?,?,?)')
      edit.run(id, now - 500, 'issue', 3, 0)
      edit.run(id, now - 400, 'add', 5, 3)
      const job = db.prepare('INSERT INTO jobs VALUES(?,?,?,?,?,?,?,?,?,?)')
      job.run(done, ticketHash(ticket), id, project, 'done', now - 300, now - 200, expires, '', 4)
      job.run(queued, ticketHash(hex(24)), id, project, 'queued', now - 100, null, null, null, null)
      return { project, id, code, ticket, expires, done, queued }
    })
  }
  finally {
    db.close()
  }
}

test('旧账本只换算一次 OneCap 额度、历史和排队费用，保留原码、取件码与其他项目次数', async (t) => {
  const state = await mkdtemp(join(tmpdir(), 'walnut-migration-'))
  t.after(() => rm(state, { recursive: true, force: true }))
  const original = legacyLedger(state)
  for (let open = 0; open < 2; open++) {
    const store = new Store(state)
    try {
      assert.equal(store.list().length, original.length)
      for (const { project, id, code, ticket, expires, done, queued } of original) {
        const unit = project === 'onecap' ? pricing.front : 1
        assert.partialDeepStrictEqual(store.verify(code), { id, project, expires, held: unit, remaining: 4 * unit })
        const row = store.list().find(item => item.id === id)
        assert.equal(row.used, unit)
        assert.equal(row.label, '旧用户')
        const job = store.byReceipt(ticketHash(ticket))
        assert.partialDeepStrictEqual(job, { id: done, code: id, state: 'done', cost: unit, balance_after: 4 * unit })
        assert.partialDeepStrictEqual(store.ownedJob(id, queued), { state: 'queued', mode: 'front', cost: unit, balance_after: null })
        assert.deepEqual(store.activity(id).map(event => [event.action, event.value, event.previous]), [
          ['queued', null, null],
          ['done', 4 * unit, null],
          ['add', 5 * unit, 3 * unit],
          ['issue', 3 * unit, 0],
        ])
      }
    }
    finally {
      store.close()
    }
  }
})
