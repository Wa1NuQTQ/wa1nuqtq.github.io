import type { Project } from './catalog'
import type { Task } from './request'
import type { TrialEdits } from './samples'
import type { ReferencePhoto } from './upload'
import { accessPanel } from './access'
import { catalog } from './catalog'
import { consultation } from './consult'
import { setupDeliveryOptions } from './deliverables'
import { icon } from './icons'
import { intake } from './intake'
import { inspectHead } from './model'
import { price, pricing, views } from './pricing'
import { button, element, errorText, history, input, note, remove, RequestError, status, submit } from './request'
import { delivery } from './results'
import { sampleShelf, trialModel } from './samples'
import { showcase } from './showcase'
import { uploader } from './upload'

const labels = { queued: '排队中', running: '处理中', failed: '未完成', done: '查看结果' }

function description(job: Task) {
  return job.project === 'onecap' ? views[job.mode].label : catalog[job.project].title
}

export function init() {
  const project = document.documentElement.dataset.project as Project
  const head = project === 'onecap'
  const video = project === 'eyegaze'
  const service = catalog[project]
  const media = video ? '视频' : '照片'
  if (head) {
    showcase()
    setupDeliveryOptions()
  }
  const desk = element('desk')
  const task = element('task')
  const records = element<HTMLDialogElement>('records')
  const order = element<HTMLDialogElement>('confirm-job')
  const deletion = element<HTMLDialogElement>('confirm-removal')
  const progress = element<HTMLProgressElement>('progress')
  const start = button('submit-job')
  const steps = Array.from(document.querySelectorAll('#steps li'))
  const nav = document.querySelector('header')!
  const online = document.documentElement.dataset.workbench?.split(',').includes(project)
  const batch = head ? undefined : intake(project, update)
  const upload = batch ?? uploader(update)
  const quote = () => price(project, upload.mode())
  const access = accessPanel(quote, accountChanged)
  let timer = 0
  let refreshJobs = 0
  let selected = ''
  let previewUrl: string | undefined
  let sample: HTMLElement | undefined
  let edits: TrialEdits | undefined
  let fromShowcase = false
  let fullResolution = false
  let references: ReferencePhoto[] = []
  let revision = 0
  let dispose: (() => void) | undefined
  let uploading = false

  for (const closer of document.querySelectorAll<HTMLButtonElement>('[data-close]'))
    closer.onclick = () => closer.closest('dialog')?.close()

  function accountChanged(switched: boolean) {
    if (switched) {
      order.close()
      deletion.close()
      if (desk.hidden && !sample)
        reset(true)
      if (!access.code())
        upload.clear()
      records.close()
      element('jobs').replaceChildren()
    }
    update()
  }

  function update() {
    if (video && !desk.hidden && batch?.videoUrl() !== previewUrl)
      landingPreview()
    const balance = access.balance()
    const cost = quote()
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
    let label = video ? '估计视线' : '开始重建'
    if (balance?.held)
      label = '查看进度'
    else if (stopped)
      label = '暂停提交'
    else if (upload.busy())
      label = `检查${media}…`
    else if (!ready)
      label = upload.files().length ? '补充照片' : `选择${media}`
    else if (!balance)
      label = '领取或导入使用码'
    else if (short)
      label = '充值积分'
    note('submit-label', label)
    note('estimate', !stopped ? '' : balance?.paused ? '使用码已暂停，请私聊核对。' : balance?.expired ? '使用码已过期。' : '暂停接收新任务，已有结果仍可查看。')
  }

  const exit = () => reset(true)
  const enter = () => reset(false)

  function reset(landing: boolean) {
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
    previewUrl = undefined
    desk.hidden = !landing
    task.hidden = head && landing
    for (const key of ['steps', 'elapsed', 'reference', 'result', 'retry', 'download', 'another', 'remove', 'deadline', 'progress', 'task-warning'])
      element(key).hidden = true
    element('waiting').hidden = false
    note('entry-message')
    note('local-error')
    if (landing && !head)
      landingPreview()
    update()
    window.scrollTo(0, 0)
  }

  function landingPreview() {
    dispose?.()
    element('waiting').hidden = true
    element('result').hidden = false
    previewUrl = batch?.videoUrl()
    dispose = delivery(project, '', '', 'sample', previewUrl ? { previewUrl } : { example: true })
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
    note('task-head', description(job))
    const running = job.state === 'running'
    element('steps').hidden = !running
    if (running || job.state === 'queued') {
      const index = service.stages.findIndex(([key]) => key === job.stage)
      steps.forEach((step, i) => {
        step.className = i === index ? 'current' : i < index ? 'complete' : ''
        step.setAttribute('aria-current', i === index ? 'step' : 'false')
      })
      const title = !running ? '等待处理' : index < 0 ? '正在准备' : steps[index].textContent!
      const extra = job.stage === 'references' ? `已完成 ${job.complete ?? 0} 张参考图` : ''
      phase(title, !running && job.ahead ? `前面还有 ${job.ahead} 个任务` : extra, true, index)
      note('elapsed', `已用时 ${Math.floor(job.elapsed / 60)} 分 ${job.elapsed % 60} 秒`)
      note('task-note', `已预留 ${job.cost} 积分，可在「我的任务」查看进度。`)
      timer = window.setTimeout(poll, document.hidden ? 12000 : 2000)
      return
    }
    button('another').hidden = job.state !== 'failed' || job.balance.paused || job.balance.expired
    note('elapsed')
    if (job.state === 'failed') {
      references = []
      phase('处理未完成', '未扣积分', false)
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
    if (job.project !== project) {
      // Only a short display reference crosses routes. The destination resolves
      // it within the current account, never from a credential in the URL.
      location.assign(`${catalog[job.project].path}#task-${job.ref}`)
      return
    }
    enter()
    selected = job.id
    references = photos
    render(job)
    if (job.state === 'running')
      void poll()
  }

  records.onclose = () => clearTimeout(refreshJobs)
  async function showJobs(resume = false, refresh = false, target?: string) {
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
        const job = target && target !== 'current'
          ? jobs.find(item => item.ref === target && item.project === project)
          : jobs.find(item => item.state === 'queued' || item.state === 'running')
        if (job && !selected && deskIsActive() && (target !== 'current' || job.project === project)) {
          open(job)
        }
        else if (!job) {
          await access.load()
          if (target && target !== 'current')
            note('entry-message', '此码下没有这项任务，或结果已到期。')
        }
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
          name.textContent = `${catalog[job.project].name} · ${description(job)}`
          const when = new Date(job.created).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
          time.textContent = `${when} · ${job.ref}`
          detail.append(name, time)
          row.append(icon(job.project === 'eyegaze' ? 'video' : 'cube'), detail, document.createElement('span'), icon('next'))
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
    const cost = quote()
    const label = head ? views[mode].label : service.title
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
    if (head) {
      note('requests', views[mode].count === 2 ? '通常付费生图 3 次，最多 4 次，积分不变。' : '共 3 次付费生图。')
      input('paid').checked = false
    }
    input('authorized').checked = false
    button('confirm-submit').disabled = true
    order.showModal()
  }
  order.onclose = () => element('review-photos').replaceChildren()
  order.onchange = () => {
    button('confirm-submit').disabled = !input('authorized').checked || (head && !input('paid').checked)
  }
  button('confirm-submit').onclick = async () => {
    if (!order.open || uploading || !upload.ready() || !input('authorized').checked || (head && !input('paid').checked))
      return
    order.close()
    enter()
    uploading = true
    nav.inert = true
    button('exit-studio').disabled = true
    phase(`上传${media}`, '0%')
    note('task-head', head ? views[upload.mode()].label : service.title)
    note('task-note', '请先保持页面打开。')
    progress.hidden = false
    progress.value = 0
    try {
      const code = access.code()
      const job = await submit(code, project, upload.mode(), upload.files(), (percent) => {
        progress.value = percent
        phase(percent < 100 ? `上传${media}` : `检查${media}`, `${percent}%`)
      })
      if (access.code() !== code)
        return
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
    enter()
    sample = card
    edits = session
    fromShowcase = expressions
    fullResolution = high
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
  const tryPose = () => trial(document.querySelector<HTMLElement>('[data-sample="Juniper"]')!, true)
  if (head) {
    sampleShelf(trial)
    button('try-pose').onclick = tryPose
    button('sample-quality').onclick = () => sample && trial(sample, false, !fullResolution)
    consultation(() => sample?.dataset.sample)
  }
  const local = input('local-model')
  button('open-model').onclick = () => local.click()
  local.onchange = async () => {
    const files = Array.from(local.files || [])
    const file = head ? files.find(f => /\.glb$/i.test(f.name)) : files[0]
    const environment = files.find(f => /\.hdr$/i.test(f.name))
    local.value = ''
    if (!files.length)
      return
    note('local-error')
    try {
      if (!file || file.size > 256 * 1024 * 1024 || (environment && environment.size > 16 * 1024 * 1024))
        throw new Error('文件大小或格式不合适。')
      if (head)
        await inspectHead(file)
      if (!deskIsActive())
        return
      enter()
      element('waiting').hidden = true
      element('result').hidden = false
      note('task-head', head ? '本地头模' : video ? '本地视频' : '本地人脸')
      note('task-note', '仅在本机打开')
      dispose = delivery(project, '', '', 'local', { local: file, environment })
    }
    catch {
      note('local-error', head ? '请选择原始 GLB（≤ 256 MB），可同时选取对应的 HDR（≤ 16 MB）。' : video ? '请选择 MP4 视频。' : '请选择 SwiftCap 导出的 ZIP 文件。')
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
  button('another').onclick = () => {
    exit()
    upload.pick()
  }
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
  function refresh() {
    if (!document.hidden && deskIsActive())
      void access.refresh()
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
  if (!head)
    landingPreview()
  void access.load().then((ok) => {
    if (head && location.hash === '#expressions' && deskIsActive()) {
      void tryPose()
    }
    else if (location.hash.startsWith('#task-')) {
      const ref = location.hash.slice(6)
      window.history.replaceState(null, '', location.pathname)
      if (ok)
        void showJobs(true, false, ref)
      else
        note('entry-message', '请先导入原使用码，再打开「我的任务」。')
    }
    else if (ok && access.balance()?.held) {
      void showJobs(true, false, 'current')
    }
  })
}
