import type { Task } from './request'
import { accessPanel } from './access'
import { inspectHead } from './model'
import { views } from './pricing'
import { button, element, errorText, history, input, note, remove, RequestError, status, submit, verify } from './request'
import { delivery } from './results'
import { showcase } from './showcase'
import { uploader } from './upload'

const stages = ['references', 'geometry', 'material', 'hair', 'export']
const labels = { queued: '排队中', running: '重建中', failed: '未完成', done: '查看模型' }

export function init() {
  showcase()
  const desk = element('desk')
  const task = element('task')
  const records = element<HTMLDialogElement>('records')
  const order = element<HTMLDialogElement>('confirm-job')
  const deletion = element<HTMLDialogElement>('confirm-removal')
  const progress = element<HTMLProgressElement>('progress')
  const start = button('submit-job')
  const active = button('in-progress')
  const steps = Array.from(document.querySelectorAll('#steps li'))
  const nav = element('wallet').parentElement!
  const online = document.documentElement.dataset.workbench?.split(',').includes('onecap')
  const upload = uploader(update)
  const access = accessPanel((switched) => {
    if (switched) {
      if (!task.hidden)
        exit()
      if (!access.code())
        upload.clear()
      records.close()
      element('jobs').replaceChildren()
    }
    update()
  })
  let timer = 0
  let selected = ''
  let revision = 0
  let dispose: (() => void) | undefined
  let uploading = false
  let checking = false

  for (const closer of document.querySelectorAll<HTMLButtonElement>('[data-close]'))
    closer.onclick = () => closer.closest('dialog')?.close()

  function update() {
    const balance = access.balance()
    const cost = views[upload.mode()].cost
    const available = balance ? balance.remaining - balance.held : 0
    const stopped = !online || balance?.available === false || balance?.paused || balance?.expired
    note('price', `${cost} 积分`)
    note('credit-label', balance ? `可用 ${available} 积分` : '专属使用码')
    note('top-up', balance ? '充值积分' : '领取或导入')
    active.hidden = !balance?.held
    if (balance?.held)
      active.textContent = `有一项重建正在进行，已预留 ${balance.held} 积分 · 查看进度 →`
    start.disabled = stopped || (!balance?.held && !upload.ready()) || uploading
    start.textContent = stopped ? '暂停提交' : balance?.held ? '查看进行中的任务' : !balance && upload.ready() ? '使用专属码重建' : balance && available < cost ? '充值积分' : '开始重建'
    let hint = '成功扣分 · 结果保留 24 小时'
    if (stopped)
      hint = balance?.paused ? '使用码已暂停，请私聊核对。' : balance?.expired ? '使用码已过期。' : '暂停接收新任务，已有结果仍可查看。'
    else if (balance && !balance.held)
      hint = available < cost ? `还差 ${cost - available} 积分 · 私聊 QQ 充值` : `成功后剩余 ${available - cost} 积分 · 结果保留 24 小时`
    note('estimate', hint)
  }

  function exit() {
    revision++
    clearTimeout(timer)
    selected = ''
    dispose?.()
    dispose = undefined
    desk.hidden = false
    task.hidden = true
    for (const key of ['steps', 'elapsed', 'reference', 'result', 'retry', 'download', 'another', 'remove', 'deadline', 'progress', 'task-warning'])
      element(key).hidden = true
    element('waiting').hidden = false
    note('entry-message')
    note('local-error')
    update()
    window.scrollTo(0, 0)
  }

  function phase(title: string, hint = '', spinning = true) {
    element('waiting').classList.toggle('still', !spinning)
    note('phase', title)
    note('phase-note', hint)
  }

  function render(job: Task) {
    clearTimeout(timer)
    access.sync(job.balance)
    button('retry').hidden = true
    note('reference', `任务 ${job.ref}`)
    note('task-head', views[job.mode].label)
    const running = job.state === 'running'
    element('steps').hidden = !running
    if (running || job.state === 'queued') {
      const index = stages.indexOf(job.stage ?? '')
      steps.forEach((step, i) => {
        step.className = i === index ? 'current' : i < index ? 'complete' : ''
      })
      const title = !running ? '等待处理' : index < 0 ? '启动重建' : steps[index].textContent!
      const extra = job.stage === 'references' ? `已完成 ${job.complete ?? 0} 张参考图` : ''
      phase(title, !running && job.ahead ? `前面还有 ${job.ahead} 个任务` : extra)
      note('elapsed', `已用时 ${Math.floor(job.elapsed / 60)} 分 ${job.elapsed % 60} 秒`)
      note('task-note', `已预留 ${job.cost} 积分。可关闭页面，稍后在「我的任务」查看。`)
      timer = window.setTimeout(poll, document.hidden ? 12000 : 2000)
      return
    }
    button('another').hidden = false
    note('elapsed')
    if (job.state === 'failed') {
      phase('重建未完成', '未扣积分', false)
      note('task-note', job.message)
      return
    }
    element('waiting').hidden = true
    element('result').hidden = false
    button('remove').hidden = false
    note('task-note', `已扣 ${job.cost} 积分，余额 ${job.balance.remaining} 积分。`)
    if (job.expires) {
      const time = new Date(job.expires).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      note('deadline', `${time} 前可下载，过期自动清理。`)
      timer = window.setTimeout(() => {
        exit()
        note('entry-message', '结果已到期。')
      }, Math.max(0, job.expires - Date.now()))
    }
    dispose = delivery(job.project, access.code(), selected, job.ref)
  }

  async function poll() {
    clearTimeout(timer)
    const id = selected
    if (!id)
      return
    const version = ++revision
    button('retry').disabled = true
    try {
      const job = await status(access.code(), id)
      if (version === revision)
        render(job)
    }
    catch (error) {
      if (version !== revision)
        return
      if (error instanceof RequestError && [400, 403, 404, 410].includes(error.status)) {
        exit()
        note('entry-message', error.message)
        return
      }
      phase('等待重新连接', '正在重查进度，不会重复提交。', false)
      button('retry').hidden = false
      timer = window.setTimeout(poll, 8000)
    }
    finally {
      button('retry').disabled = false
    }
  }

  function open(job: Task) {
    records.close()
    exit()
    selected = job.id
    desk.hidden = true
    task.hidden = false
    render(job)
    if (job.state === 'running')
      void poll()
  }

  async function showJobs(resume = false) {
    const code = access.code()
    if (!code)
      return access.show()
    const list = element('jobs')
    if (!resume) {
      records.showModal()
      list.textContent = '正在查询…'
    }
    try {
      const jobs = await history(code)
      if (access.code() !== code || (!resume && !records.open))
        return
      if (resume) {
        if (!selected && !uploading && !desk.hidden && jobs.length)
          open(jobs[0])
        else if (!jobs.length)
          await access.load()
        return
      }
      if (!jobs.length) {
        list.textContent = '暂无任务'
        return
      }
      list.replaceChildren()
      for (const job of jobs) {
        const row = document.createElement('button')
        const when = new Date(job.created).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
        for (const text of [views[job.mode].label, when, labels[job.state]]) {
          const col = document.createElement('span')
          col.textContent = text
          row.append(col)
        }
        row.onclick = () => open(job)
        list.append(row)
      }
    }
    catch (error) {
      if (resume)
        note('entry-message', errorText(error))
      else
        list.textContent = errorText(error)
    }
  }

  start.onclick = () => {
    const balance = access.balance()
    const mode = upload.mode()
    const { cost, label } = views[mode]
    if (balance?.held)
      return showJobs(true)
    if (!balance || balance.remaining < cost)
      return access.show()
    note('order-mode', label)
    note('order-price', `${cost} 积分`)
    note('after', `本次成功后将剩余 ${balance.remaining - cost} 积分。`)
    note('requests', views[mode].count === 2 ? '通常 3 次付费生图请求，最多 4 次，积分固定。' : '会发起 3 次付费生图请求。')
    input('authorized').checked = input('paid').checked = false
    button('confirm-submit').disabled = true
    order.showModal()
  }
  order.onchange = () => {
    button('confirm-submit').disabled = !input('authorized').checked || !input('paid').checked
  }
  button('confirm-submit').onclick = async () => {
    if (!order.open || uploading || !upload.ready() || !input('authorized').checked || !input('paid').checked)
      return
    order.close()
    exit()
    uploading = true
    nav.inert = true
    desk.hidden = true
    task.hidden = false
    button('exit-studio').disabled = true
    phase('上传照片', '0%')
    note('task-head', views[upload.mode()].label)
    note('task-note', '请先保持页面打开。')
    progress.hidden = false
    progress.value = 0
    try {
      const job = await submit(access.code(), upload.mode(), upload.files(), (percent) => {
        progress.value = percent
        phase(percent < 100 ? '上传照片' : '检查照片', `${percent}%`)
      })
      upload.clear()
      open(job)
    }
    catch (error) {
      exit()
      await access.load()
      note('entry-message', error instanceof RequestError && error.status ? error.message : '连接中断，请先查看「我的任务」，避免重复提交。')
    }
    finally {
      uploading = false
      nav.inert = false
      button('exit-studio').disabled = false
      update()
    }
  }

  const local = input('local-model')
  button('open-model').onclick = () => local.click()
  local.onchange = async () => {
    const file = local.files?.[0]
    local.value = ''
    if (!file)
      return
    note('local-error')
    try {
      if (file.size > 256 * 1024 * 1024)
        throw new Error('头模大小超过限制。')
      await inspectHead(file)
      if (!deskIsActive())
        return
      exit()
      desk.hidden = true
      task.hidden = false
      element('waiting').hidden = true
      element('result').hidden = false
      note('task-head', '本地头模')
      note('task-note', '文件仅在本机处理，不上传、不扣积分。')
      dispose = delivery('onecap', '', '', 'local', file)
    }
    catch {
      note('local-error', '请打开 OneCap 导出的原始头模 GLB（最大 256 MB）。')
    }
  }

  button('history').onclick = () => showJobs()
  active.onclick = () => showJobs(true)
  button('retry').onclick = poll
  button('exit-studio').onclick = exit
  button('another').onclick = exit
  button('remove').onclick = () => deletion.showModal()
  button('cancel-removal').onclick = () => deletion.close()
  button('confirm-delete').onclick = async () => {
    deletion.close()
    const id = selected
    button('remove').disabled = true
    try {
      await remove(access.code(), id)
      if (selected === id) {
        exit()
        note('entry-message', '结果已删除。')
      }
    }
    catch (error) {
      if (selected === id)
        note('task-warning', errorText(error))
    }
    finally {
      button('remove').disabled = false
    }
  }
  // A top-up often arrives while the visitor is in QQ. Recheck on return
  // without resetting the selected images or sending anything for inference.
  async function refresh() {
    const balance = access.balance()
    if (checking || !balance || !deskIsActive() || document.hidden)
      return
    checking = true
    try {
      const refreshed = await verify(access.code())
      if (balance === access.balance() && deskIsActive())
        access.sync(refreshed)
    }
    catch {
      // Keep the last known balance until the next refresh. Submission
      // always checks the live ledger before accepting any files.
    }
    finally {
      checking = false
    }
  }
  function deskIsActive() {
    return !uploading && !desk.hidden && !order.open
  }
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('focus', refresh)
  window.setInterval(() => {
    if (element<HTMLDialogElement>('account').open || access.balance()?.held)
      void refresh()
  }, 8000)

  upload.draw()
  void access.load().then((ok) => {
    if (ok && access.balance()?.held)
      void showJobs(true)
  })
}
