import type { Balance, Task } from './request'
import { accessPanel } from './access'
import { catalog } from './catalog'
import { receipts, remember } from './receipts'
import { button, element, errorText, input, makeTicket, note, remove, RequestError, status, submit, verify } from './request'
import { delivery } from './results'
import { uploader } from './upload'

function checkBalance(balance: Balance) {
  if (balance.paused)
    return '这个码已暂停，请联系我核对。'
  if (balance.expired)
    return '这个码已过期，请联系我。'
  if (!balance.remaining)
    return '剩余 0 次。需要加次数，请通过个人 QQ 私聊联系我。'
  if (balance.held)
    return '这个码已有任务在运行。可用取件码查看进度。'
  if (balance.available === false)
    return `${catalog[balance.project].name} 暂停接收新任务，请稍后再试。`
  return ''
}

export function init() {
  const entry = element('studio-entry')
  const enabled = document.documentElement.dataset.workbench?.split(',').includes('onecap')
  const access = accessPanel(openUpload)
  const back = button('exit-studio')
  const workspace = element('workspace')
  const codeForm = element<HTMLFormElement>('enter')
  const credential = input('credential')
  const controls = [button('use-code'), button('take-result'), button('enter-button'), credential, button('claim-code')]
  const refresh = button('refresh-balance')
  const progress = element<HTMLProgressElement>('progress')
  const confirmRemoval = element<HTMLDialogElement>('confirm-removal')
  const upload = uploader(start)
  const recent = receipts((value) => {
    credential.value = value
    codeForm.requestSubmit()
  })
  let timer: number
  let ticket = ''
  let code = ''
  let balance: Balance | undefined
  let restoring = false
  let dispose: (() => void) | undefined

  function mode(pickup: boolean) {
    access.close()
    restoring = pickup
    button('use-code').setAttribute('aria-pressed', String(!pickup))
    button('take-result').setAttribute('aria-pressed', String(pickup))
    note('entry-message')
    note('entry-label', pickup ? '取件码' : '已有使用码')
    credential.value = ''
    credential.placeholder = pickup ? '粘贴这次任务的取件码' : '粘贴收到的使用码'
    button('enter-button').textContent = pickup ? '查询' : '验证'
    element('request-code').hidden = pickup
    element('request-ticket').hidden = !pickup
    recent.render(pickup)
    credential.focus()
  }

  function screen(page: 'home' | 'upload' | 'task', title: string) {
    entry.hidden = page !== 'home'
    workspace.hidden = page === 'home'
    element('upload').hidden = page !== 'upload'
    element('task').hidden = page !== 'task'
    back.hidden = page === 'home'
    back.disabled = false
    note('studio-title', title)
    element('studio-title').focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }

  function clearTask() {
    window.clearTimeout(timer)
    ticket = ''
    remember('')
    dispose?.()
    dispose = undefined
    element('ticket').textContent = ''
    for (const id of ['pickup', 'retry', 'another', 'remove', 'task-warning', 'reference', 'deadline', 'result', 'progress', 'elapsed'])
      element(id).hidden = true
    element('waiting').hidden = false
    element('waiting').classList.remove('still')
    button('copy-ticket').textContent = '复制取件码'
  }

  function exit() {
    clearTask()
    code = ''
    balance = undefined
    upload.clear()
    mode(false)
    screen('home', 'OneCap')
  }

  function showTicket(value: string) {
    ticket = value
    remember(ticket)
    note('ticket', ticket)
    element('pickup').hidden = false
  }

  function phase(title: string, message: string, spinning = true) {
    element('waiting').classList.toggle('still', !spinning)
    if (!spinning)
      note('elapsed')
    note('phase', title)
    note('phase-note', message)
  }

  function waitForTask(job: Task) {
    const { project, state, ref } = job
    recent.record(ticket, job)
    const name = catalog[project].name
    note('studio-title', name)
    balance = job.balance
    element('pickup').hidden = false
    element('retry').hidden = true
    back.disabled = false
    note('task-warning')
    note('reference', `任务编号 ${ref}`)
    if (state === 'queued' || state === 'running') {
      phase(state === 'queued' ? '等待处理' : '正在处理', state === 'queued' && job.ahead ? `前面还有 ${job.ahead} 个任务。` : '可以保存取件码，稍后回来查看。')
      const minutes = Math.floor(job.elapsed / 60)
      note('elapsed', job.elapsed >= 10 ? `已用时 ${minutes ? `${minutes} 分 ` : ''}${job.elapsed % 60} 秒` : '')
      note('task-head', catalog[project].title)
      note('task-note', '已暂留 1 次，成功后才扣除。')
      timer = window.setTimeout(poll, document.hidden ? 15000 : 3500)
      return
    }
    const canRepeat = code && !checkBalance(job.balance)
    button('another').hidden = !canRepeat
    button('another').textContent = state === 'done' ? '再做一次' : '重新选择'
    if (state === 'failed') {
      phase('这次没有完成', '没有扣除次数。', false)
      note('task-head', '任务未完成')
      note('task-note', job.message)
      element('pickup').hidden = true
      remember('')
      return
    }
    element('waiting').hidden = true
    element('result').hidden = false
    note('task-head', '结果已就绪')
    note('task-note', `${catalog[project].output}。本次已扣 1 次，当前剩余 ${job.balance.remaining} 次。`)
    button('remove').hidden = false
    if (job.expires) {
      const time = new Date(job.expires).toLocaleString('zh-CN', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      note('deadline', `请在 ${time} 前下载，过期后文件会自动清理。`)
      timer = window.setTimeout(() => {
        recent.record(ticket)
        exit()
        note('entry-message', '结果已到期。')
      }, Math.max(0, job.expires - Date.now()))
    }
    dispose = delivery(project, ticket, ref)
  }

  async function poll() {
    const current = ticket
    if (!current)
      return
    clearTimeout(timer)
    button('retry').disabled = true
    try {
      const job = await status(current)
      if (current === ticket)
        waitForTask(job)
    }
    catch (error) {
      if (current !== ticket)
        return
      if (error instanceof RequestError && [400, 404, 410].includes(error.status)) {
        if (error.status === 410)
          recent.record(current)
        exit()
        mode(true)
        credential.value = current
        note('entry-message', error.message)
        return
      }
      phase('连接暂时中断', '任务可能仍在处理，请保留取件码。', false)
      note('task-head', '查询任务')
      note('task-note', '稍后会重新查询，不会重复提交。')
      button('retry').hidden = false
      timer = window.setTimeout(poll, 15000)
    }
    finally {
      button('retry').disabled = false
    }
  }

  async function unlock(raw: string) {
    const current = ticket
    const account = await verify(raw)
    if (current !== ticket)
      return
    if (account.project === 'onecap' && !account.remaining && !ticket) {
      credential.value = ''
      access.show(raw, account, false)
      return
    }
    const problem = checkBalance(account)
    if (problem)
      throw new RequestError(403, problem)
    openUpload(raw, account)
  }

  function openUpload(raw: string, account: Balance) {
    access.close()
    clearTask()
    code = raw
    balance = account
    credential.value = ''
    upload.show(account)
    screen('upload', catalog[account.project].name)
  }

  async function refreshBalance() {
    if (!code || !balance || ticket || refresh.disabled)
      return
    const previous = balance
    refresh.disabled = true
    try {
      const updated = await verify(code)
      if (balance !== previous || ticket)
        return
      balance = updated
      upload.updateBalance(updated, checkBalance(updated))
    }
    catch (error) {
      if (balance === previous && !ticket)
        note('usage-note', errorText(error))
    }
    finally {
      refresh.disabled = false
    }
  }

  async function start(files: File[]) {
    if (!balance || !code || ticket)
      return
    const project = balance.project
    clearTask()
    ticket = makeTicket()
    remember(ticket)
    screen('task', catalog[project].name)
    back.disabled = true
    note('task-head', '提交任务')
    note('task-note', '请先留在本页，上传完成后会生成取件码。')
    phase('上传中', '0%')
    progress.hidden = false
    progress.value = 0
    try {
      const job = await submit(code, project, ticket, files, (percent) => {
        progress.value = percent
        if (percent < 100)
          note('phase-note', `${percent}%`)
        else
          phase('检查文件', '正在检查格式和大小。')
      })
      upload.clear()
      showTicket(ticket)
      waitForTask(job)
    }
    catch (error) {
      if (error instanceof RequestError && error.status >= 400 && (error.status < 500 || error.status === 503)) {
        clearTask()
        screen('upload', catalog[project].name)
        if ([403, 409, 503].includes(error.status))
          await refreshBalance()
        if (balance && !ticket && !checkBalance(balance))
          note('upload-warning', error.message)
      }
      else {
        showTicket(ticket)
        phase('未收到提交回执', '请先查询进度，避免重复提交。', false)
        note('task-note', '如果仍在上传或校验，可能需要稍后才能查到。')
        button('retry').hidden = false
      }
    }
    finally {
      progress.hidden = true
      back.disabled = false
    }
  }

  button('another-code').onclick = () => mode(false)
  button('use-code').onclick = () => mode(false)
  button('take-result').onclick = () => mode(true)
  refresh.onclick = refreshBalance
  back.onclick = exit
  button('retry').onclick = poll
  button('another').onclick = async () => {
    button('another').disabled = true
    try {
      await unlock(code)
    }
    catch (error) {
      note('task-warning', errorText(error))
    }
    finally {
      button('another').disabled = false
    }
  }
  button('remove').onclick = () => confirmRemoval.showModal()
  button('cancel-removal').onclick = () => confirmRemoval.close()
  button('confirm-delete').onclick = async () => {
    confirmRemoval.close()
    button('remove').disabled = true
    try {
      const current = ticket
      await remove(current)
      recent.record(current)
      if (ticket !== current)
        return
      exit()
      note('entry-message', '已删除这次任务的文件，取件码已失效。')
    }
    catch (error) {
      note('task-warning', errorText(error))
    }
    finally {
      button('remove').disabled = false
    }
  }
  button('copy-ticket').onclick = async () => {
    try {
      await navigator.clipboard.writeText(ticket)
      button('copy-ticket').textContent = '已复制'
    }
    catch {
      const range = document.createRange()
      range.selectNodeContents(element('ticket'))
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(range)
      button('copy-ticket').textContent = '请手动复制'
    }
  }

  codeForm.onsubmit = async (event) => {
    event.preventDefault()
    if (credential.disabled)
      return
    const raw = credential.value.trim().replace(/\s/g, '')
    if (!raw || !/^[a-z0-9-]+$/i.test(raw)) {
      note('entry-message', '请粘贴完整的使用码或取件码。')
      return
    }
    note('entry-message')
    for (const item of controls)
      item.disabled = true
    try {
      if (restoring) {
        const job = await status(raw.toLowerCase())
        credential.value = ''
        clearTask()
        showTicket(raw.toLowerCase())
        screen('task', catalog[job.project].name)
        waitForTask(job)
      }
      else {
        await unlock(raw)
      }
    }
    catch (error) {
      if (restoring && error instanceof RequestError && [404, 410].includes(error.status)) {
        recent.record(raw.toLowerCase())
        recent.render(true)
      }
      note('entry-message', errorText(error))
    }
    finally {
      for (const item of controls)
        item.disabled = false
    }
  }

  // Do not let the browser submit the form while the module is still loading.
  credential.placeholder = '粘贴收到的使用码'
  for (const item of controls)
    item.disabled = false
  if (!enabled) {
    button('claim-code').textContent = '查看已领专属码'
    note('claim-hint', 'OneCap 暂停领取和提交，仍可保存原码和取回结果。')
  }
  const saved = remember()
  if (saved) {
    showTicket(saved)
    phase('正在查询', '读取上一次的任务状态。')
    screen('task', '我的任务')
    void poll()
  }
  else {
    recent.render(false)
  }
}
