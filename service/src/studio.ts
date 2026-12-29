import type { Task } from './request'
import type { TrialEdits } from './samples'
import type { ReferencePhoto } from './upload'
import { accessPanel } from './access'
import { consultation } from './consult'
import { setupDeliveryOptions } from './deliverables'
import { icon } from './icons'
import { inspectHead } from './model'
import { pricing, views } from './pricing'
import { button, element, errorText, history, input, note, remove, RequestError, status, submit, verify } from './request'
import { delivery } from './results'
import { sampleShelf, trialModel } from './samples'
import { showcase } from './showcase'
import { uploader } from './upload'

const stages = ['references', 'geometry', 'material', 'hair', 'export']
const labels = { queued: '排队中', running: '重建中', failed: '未完成', done: '查看模型' }

export function init() {
  showcase()
  setupDeliveryOptions()
  const desk = element('desk')
  const task = element('task')
  const records = element<HTMLDialogElement>('records')
  const order = element<HTMLDialogElement>('confirm-job')
  const deletion = element<HTMLDialogElement>('confirm-removal')
  const progress = element<HTMLProgressElement>('progress')
  const start = button('submit-job')
  const steps = Array.from(document.querySelectorAll('#steps li'))
  const nav = element('wallet').parentElement!
  const online = document.documentElement.dataset.workbench?.split(',').includes('onecap')
  const upload = uploader(update)
  const access = accessPanel(() => views[upload.mode()].cost, (switched) => {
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
  let refreshJobs = 0
  let selected = ''
  let sample: HTMLElement | undefined
  let edits: TrialEdits | undefined
  let fromShowcase = false
  let fullResolution = false
  let references: ReferencePhoto[] = []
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
    const short = balance && !balance.held && available < cost
    const ready = upload.ready()
    button('history').classList.toggle('in-progress', !!balance?.held)
    note('quote', `${cost} 积分 · ¥${cost / pricing.pointsPerYuan}`)
    note('top-up', !balance ? '领取或导入使用码' : short ? `还差 ${cost - available} 积分` : '充值积分')
    const local = ready && !short && !balance?.held && !stopped
    button('top-up').hidden = local
    element('local-only').hidden = !local
    start.disabled = uploading || (!balance?.held && (stopped || upload.busy()))
    let label = '开始重建'
    if (balance?.held)
      label = '查看进度'
    else if (stopped)
      label = '暂停提交'
    else if (upload.busy())
      label = '检查照片…'
    else if (!ready)
      label = upload.files().length ? '补充照片' : '选择照片'
    else if (!balance)
      label = '领取或导入使用码'
    else if (short)
      label = '充值积分'
    note('submit-label', label)
    note('estimate', !stopped ? '' : balance?.paused ? '使用码已暂停，请私聊核对。' : balance?.expired ? '使用码已过期。' : '暂停接收新任务，已有结果仍可查看。')
  }

  function exit() {
    sample = undefined
    edits = undefined
    fromShowcase = false
    fullResolution = false
    element('sample-actions').hidden = true
    revision++
    clearTimeout(timer)
    selected = ''
    references = []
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

  function phase(title: string, hint = '', spinning = true, index = -1) {
    element('waiting').classList.toggle('still', !spinning)
    note('phase', title)
    note('phase-note', hint)
    note('phase-count', index >= 0 ? `阶段 ${index + 1} / ${steps.length}` : '')
  }

  function render(job: Task) {
    clearTimeout(timer)
    access.sync(job.balance)
    button('retry').hidden = true
    note('reference', job.state === 'done' ? '' : `任务 ${job.ref}`)
    note('task-head', views[job.mode].label)
    const running = job.state === 'running'
    element('steps').hidden = !running
    if (running || job.state === 'queued') {
      const index = stages.indexOf(job.stage ?? '')
      steps.forEach((step, i) => {
        step.className = i === index ? 'current' : i < index ? 'complete' : ''
        step.setAttribute('aria-current', i === index ? 'step' : 'false')
      })
      const title = !running ? '等待处理' : index < 0 ? '启动重建' : steps[index].textContent!
      const extra = job.stage === 'references' ? `已完成 ${job.complete ?? 0} 张参考图` : ''
      phase(title, !running && job.ahead ? `前面还有 ${job.ahead} 个任务` : extra, true, index)
      note('elapsed', `已用时 ${Math.floor(job.elapsed / 60)} 分 ${job.elapsed % 60} 秒`)
      note('task-note', `已预留 ${job.cost} 积分，可在「我的任务」查看进度。`)
      timer = window.setTimeout(poll, document.hidden ? 12000 : 2000)
      return
    }
    button('another').hidden = job.state !== 'failed'
    note('elapsed')
    if (job.state === 'failed') {
      references = []
      phase('重建未完成', '未扣积分', false)
      note('task-note', job.message)
      return
    }
    element('waiting').hidden = true
    element('result').hidden = false
    button('remove').hidden = false
    note('task-note', `已扣 ${job.cost} 积分 · ${job.ref}`)
    if (job.expires) {
      const time = new Date(job.expires).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      note('deadline', `${time} 到期`)
      timer = window.setTimeout(() => {
        exit()
        note('entry-message', '结果已到期。')
      }, Math.max(0, job.expires - Date.now()))
    }
    dispose = delivery(job.project, access.code(), selected, job.ref, { references })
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
      note('elapsed')
      button('retry').hidden = false
      timer = window.setTimeout(poll, 8000)
    }
    finally {
      button('retry').disabled = false
    }
  }

  function open(job: Task, photos = job.id === selected ? references : []) {
    records.close()
    exit()
    selected = job.id
    references = photos
    desk.hidden = true
    task.hidden = false
    render(job)
    if (job.state === 'running')
      void poll()
  }

  records.onclose = () => clearTimeout(refreshJobs)
  async function showJobs(resume = false, refresh = false) {
    const code = access.code()
    if (!code) {
      element('account').addEventListener('close', () => {
        if (access.code())
          void showJobs()
      }, { once: true })
      return access.show()
    }
    const list = element('jobs')
    if (refresh && !records.open)
      return
    if (!resume && !refresh) {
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
      access.sync(jobs[0].balance)
      const previous = new Map(Array.from(list.querySelectorAll('button'), row => [row.dataset.id, row]))
      if (!previous.size)
        list.replaceChildren()
      for (const job of jobs) {
        let row = previous.get(job.id)
        if (!row) {
          row = document.createElement('button')
          row.type = 'button'
          row.dataset.id = job.id
          const detail = document.createElement('span')
          const name = document.createElement('strong')
          const time = document.createElement('small')
          name.textContent = views[job.mode].label
          const when = new Date(job.created).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
          time.textContent = `${when} · ${job.ref}`
          detail.append(name, time)
          row.append(icon('cube'), detail, document.createElement('span'), icon('next'))
          list.append(row)
        }
        previous.delete(job.id)
        if (row.dataset.state !== job.state) {
          row.dataset.state = job.state
          row.querySelector('span:last-of-type')!.textContent = labels[job.state]
        }
        row.onclick = () => open(job)
      }
      for (const row of previous.values())
        row.remove()
      if (jobs.some(job => job.state === 'running' || job.state === 'queued')) {
        clearTimeout(refreshJobs)
        refreshJobs = window.setTimeout(showJobs, document.hidden ? 12000 : 5000, false, true)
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
    if (!upload.ready())
      return upload.pick()
    if (!balance || balance.remaining < cost)
      return access.show()
    upload.review()
    note('order-mode', label)
    note('order-price', `${cost} 积分 · ¥${cost / pricing.pointsPerYuan}`)
    note('after', `完成后剩余 ${balance.remaining - cost} 积分`)
    note('requests', views[mode].count === 2 ? '通常付费生图 3 次，最多 4 次，积分不变。' : '共 3 次付费生图。')
    input('authorized').checked = input('paid').checked = false
    button('confirm-submit').disabled = true
    order.showModal()
  }
  order.onclose = () => element('review-photos').replaceChildren()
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
      const photos = upload.references()
      upload.clear()
      open(job, photos)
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

  async function trial(card: HTMLElement, expressions = false, high = false) {
    if (!deskIsActive() && !sample)
      return
    const session = card === sample ? edits : {}
    exit()
    sample = card
    edits = session
    fromShowcase = expressions
    fullResolution = high
    desk.hidden = true
    task.hidden = false
    const name = card.dataset.sample!
    const control = new AbortController()
    dispose = () => control.abort()
    note('task-head', name)
    note('task-note', high ? '高精试用 · 不扣积分' : '轻量试用 · 不扣积分')
    phase(high ? '正在载入高精模型' : '正在载入模型')
    progress.hidden = false
    progress.value = 0
    try {
      const model = await trialModel(card, high, control.signal, value => progress.value = value)
      await inspectHead(model.local)
      if (control.signal.aborted)
        return
      element('waiting').hidden = true
      element('result').hidden = false
      element('sample-actions').hidden = false
      button('sample-quality').hidden = !card.dataset.high
      button('sample-quality').textContent = high ? '切回轻量' : '加载高精'
      const close = delivery('onecap', '', '', name, { ...model, expressions, edits })
      dispose = () => {
        control.abort()
        close()
      }
    }
    catch {
      if (!control.signal.aborted) {
        phase('载入失败', '请重试，或直接下载 GLB。', false)
        button('retry').hidden = false
        element('task-note').hidden = true
      }
    }
    finally {
      if (!control.signal.aborted)
        progress.hidden = true
    }
  }
  sampleShelf(trial)
  const tryPose = () => trial(document.querySelector<HTMLElement>('[data-sample="Juniper"]')!, true)
  button('try-pose').onclick = tryPose
  button('sample-quality').onclick = () => sample && trial(sample, false, !fullResolution)
  consultation(() => sample?.dataset.sample)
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
      note('task-note')
      dispose = delivery('onecap', '', '', 'local', { local: file })
    }
    catch {
      note('local-error', '请打开 OneCap 导出的原始头模 GLB（最大 256 MB）。')
    }
  }

  button('history').onclick = () => showJobs()
  button('retry').onclick = () => sample ? trial(sample, fromShowcase, fullResolution) : poll()
  button('exit-studio').onclick = () => {
    const card = fromShowcase ? undefined : sample
    exit()
    if (card) {
      card.scrollIntoView({ block: 'center', inline: 'center' })
      card.querySelector<HTMLButtonElement>('.sample-start')!.focus({ preventScroll: true })
    }
  }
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
    if (location.hash === '#expressions' && deskIsActive())
      void tryPose()
    else if (ok && access.balance()?.held)
      void showJobs(true)
  })
}
