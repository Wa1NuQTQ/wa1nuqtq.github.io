import { log, table } from 'node:console'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { admin } from './admin.mjs'
import { available } from './algorithms.mjs'
import { DemoError, privateState, repo, settings } from './common.mjs'
import { serve } from './server.mjs'
import { catalog } from './src/catalog.ts'
import { Store } from './store.mjs'

process.umask(0o077)
const envFile = join(repo, '.env.demo')
if (existsSync(envFile))
  process.loadEnvFile(envFile)

function describe(row) {
  return {
    编号: row.id,
    账户: row.project === 'onecap' ? '通用积分' : `${catalog[row.project].name} 旧次数码`,
    单位: row.project === 'onecap' ? '积分' : '次',
    总额: row.used + row.remaining,
    剩余: row.remaining,
    占用: row.held,
    已用: row.used,
    状态: row.pause === 'review' ? '待核账' : row.pause ? '已暂停' : row.expires && row.expires <= Date.now() ? '已过期' : row.pending ? '待充值' : row.remaining ? '有效' : '已用完',
    到期: row.expires ? new Date(row.expires).toLocaleString('zh-CN') : '长期',
    备注: row.label,
  }
}

async function main() {
  const [command = 'start', key, amount, days, label] = process.argv.slice(2)
  const config = settings()
  if (command === 'start' || command === 'admin') {
    if (command === 'admin')
      config.enabled = await available(config)
    const instance = command === 'admin' ? await admin(config) : await serve(config)
    if (command === 'admin') {
      log('仅限本人。请完整打开下面的本机管理链接，勿转发或配置到隧道。')
      log(instance.url)
    }
    else {
      log('演示页', `${config.origin || `http://127.0.0.1:${instance.port}`}/`)
      log('已启用', instance.projects.map(id => catalog[id].name).join('、') || '无')
    }
    const stop = async () => {
      process.off('SIGTERM', stop)
      process.off('SIGINT', stop)
      await instance.stop()
    }
    process.on('SIGTERM', stop)
    process.on('SIGINT', stop)
    return
  }
  const store = new Store(privateState(config.state))
  try {
    if (command === 'issue') {
      if (!['points', 'onecap'].includes(key))
        throw new DemoError(400, '三个项目共用积分码。请用 demo issue points <积分> [天数] [备注]。')
      const issued = store.issue('onecap', Number(amount), Number(days ?? 0), label)
      log(`通用积分码 · ${amount} 积分 · 编号 ${issued.id} · ${Number(days) ? `${days} 天` : '长期有效'}`)
      log('完整使用码只显示一次，请现在复制。')
      log(issued.code)
    }
    else if (command === 'list') {
      table(store.list().map(describe))
    }
    else if (['set', 'total', 'add', 'pause', 'resume'].includes(command) && key) {
      const row = store.edit(key.toUpperCase(), command, amount ? Number(amount) : undefined)
      table([describe(row)])
    }
    else {
      log(`OneCap、SwiftCap 和 EyeGaze 共用积分。
corepack pnpm demo start
corepack pnpm demo admin
corepack pnpm demo issue points <积分> [天数，0 表示长期] [备注]
corepack pnpm demo list
corepack pnpm demo total <编号> <总额度，含已用>
corepack pnpm demo set <编号> <剩余额度>
corepack pnpm demo add <编号> <增减额度>
corepack pnpm demo pause <编号>
corepack pnpm demo resume <编号>`)
      process.exitCode = command === 'help' ? 0 : 1
    }
  }
  finally {
    store.close()
  }
}

main().catch((error) => {
  console.error(error instanceof DemoError ? error.message : `启动或操作失败，错误类型 ${error.code || error.name}。请检查端口、磁盘空间和目录权限。`)
  process.exitCode = 1
})
