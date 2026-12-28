const get = id => document.getElementById(id)
const dialog = get('editor')
const issue = get('issue')
const query = get('query')
const pending = get('pending')
const change = get('change')
const amount = change.elements.namedItem('value')
const method = change.elements.namedItem('action')
const reference = get('reference')
const names = { onecap: 'OneCap', swiftcap: 'SwiftCap', eyegaze: 'EyeGaze' }
const key = 'walnut-admin'
let token = location.hash.slice(1)
history.replaceState(null, '', '/')
if (token)
  sessionStorage.setItem(key, token)
else
  token = sessionStorage.getItem(key)

let rows = []
let refs = []
let projects
let pricing
let editing
let mode
let payment
let busy = false

function tell(id, text = '') {
  get(id).textContent = text
  get(id).hidden = !text
}

function feedback(text = '', receipt = '') {
  const copy = get('copy-receipt')
  get('notice').hidden = !text
  get('feedback').textContent = text
  copy.hidden = !receipt
  copy.textContent = '复制回执'
  copy.onclick = receipt ? () => copyText(copy, receipt) : null
}

function clearCard() {
  get('reply').onclick = null
  get('code').textContent = ''
  get('new').hidden = true
}

function lock() {
  sessionStorage.removeItem(key)
  token = ''
  rows = []
  refs = []
  editing = payment = undefined
  get('confirm').close()
  dialog.close()
  change.reset()
  query.value = ''
  get('events').replaceChildren()
  get('list').replaceChildren()
  clearCard()
  feedback()
  get('desk').hidden = true
  tell('alert', '已锁定。请从管理终端重新打开完整链接。')
}

function expired(row) {
  return row.expires !== null && row.expires <= Date.now()
}

function readOnly(row) {
  return expired(row) || !!row.pause || !projects.includes(row.project)
}

const unit = project => project === 'onecap' ? '积分' : '次'
const limit = project => project === 'onecap' ? 10000000 : 100000

function draw() {
  const term = query.value.trim().toLowerCase()
  const taskMatches = new Set(refs.filter(item => term && item.ref.includes(term)).map(item => item.code))
  const filtered = rows.filter((row) => {
    if (pending.checked && (!row.pending || row.pause || expired(row)))
      return false
    return taskMatches.has(row.id) || [row.id, row.project, row.label].some(value => value.toLowerCase().includes(term))
  })
  get('total').textContent = String(filtered.length)
  const list = get('list')
  list.replaceChildren()
  if (!filtered.length)
    list.textContent = term ? '没有匹配的使用码，试试刷新列表。' : pending.checked ? '暂无待充值的使用码。' : '还没有使用码。'
  for (const row of filtered) {
    const el = get('row').content.firstElementChild.cloneNode(true)
    const write = (selector, text) => {
      el.querySelector(selector).textContent = text
    }
    const state = row.pause === 'review' ? '待核账' : row.pause ? '已暂停' : expired(row) ? '已过期' : !projects.includes(row.project) ? '未启用' : row.pending ? '待充值' : row.held ? '使用中' : row.remaining ? '有效' : '已用完'
    write('h3', row.id)
    write('.label', `${names[row.project]} · ${row.label || new Date(row.created).toLocaleDateString('zh-CN')}`)
    write('b', `${row.remaining} ${unit(row.project)}`)
    write('.stats', `已用 ${row.used} · 占用 ${row.held}`)
    write('.state', state)
    write('.expiry', row.expires ? `${new Date(row.expires).toLocaleDateString('zh-CN')} 到期` : '长期有效')
    if (row.expires)
      el.querySelector('.expiry').title = new Date(row.expires).toLocaleString('zh-CN')
    const edit = el.querySelector('[data-action="edit"]')
    edit.textContent = readOnly(row) ? '看流水' : row.project === 'onecap' ? '充值' : '改次数'
    edit.classList.toggle('primary', !readOnly(row))
    write('[data-action="toggle"]', row.pause ? '恢复' : '暂停')
    el.querySelector('[data-action="toggle"]').disabled = expired(row)
    el.querySelector('.state').classList.toggle('inactive', readOnly(row) || !row.remaining)
    el.dataset.id = row.id
    list.append(el)
  }
}

async function request(body) {
  const res = await fetch('/codes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok || !token) {
    if (res.status === 401)
      lock()
    throw new Error(data.error || '已锁定。')
  }
  return data
}

function issueDefaults() {
  const project = issue.elements.project.value
  get('issue-unit').textContent = project === 'onecap' ? '初始积分' : '使用次数'
  issue.elements.count.value = project === 'onecap' ? pricing.front : 1
  issue.elements.count.max = limit(project)
}

function availability(data) {
  const { enabled } = data
  pricing = data.pricing
  const { pointsPerYuan, front, pair, triple } = pricing
  get('rates').textContent = `1 元 = ${pointsPerYuan} 积分 · 单图 ${front} / 双图 ${pair} / 三视图 ${triple}`
  const select = issue.elements.project
  for (const option of select.options)
    option.disabled = !enabled.includes(option.value)
  if (!projects || !enabled.includes(select.value)) {
    select.value = enabled[0] || ''
    issueDefaults()
  }
  projects = enabled
  issue.querySelector('[type="submit"]').disabled = !projects.length
  get('inactive').hidden = !!projects.length
}

async function copyText(button, text) {
  try {
    await navigator.clipboard.writeText(text)
    button.textContent = '已复制'
  }
  catch {
    button.textContent = '请手动复制'
  }
}

function updateCard(data) {
  const card = get('new')
  const reply = get('reply')
  if (data.issued) {
    card.hidden = false
    card.dataset.id = data.issued.id
    get('code').textContent = data.issued.code
    get('copy').textContent = '复制使用码'
    issue.elements.label.value = ''
    query.value = ''
    pending.checked = false
  }
  if (card.hidden)
    return
  const row = rows.find(item => item.id === card.dataset.id)
  const { id, project, remaining, expires } = row
  const name = names[project]
  const balance = `${remaining} ${unit(project)}`
  get('created').textContent = `${name} · ${id} · ${balance}`
  reply.hidden = !data.origin || readOnly(row) || !remaining
  reply.textContent = '复制发码消息'
  reply.onclick = () => {
    const until = expires ? `，有效期至 ${new Date(expires).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}（北京时间）` : ''
    copyText(reply, `${name} 已开通，余额 ${balance}${until}。\n${data.origin}/\n使用码 ${get('code').textContent}\n请保存完整码。充值时只需私发编号 ${id}，请勿在群内发送使用码或照片。`)
  }
}

async function execute(body, success = '') {
  if (busy)
    return false
  busy = true
  get('fields').inert = true
  get('cancel').disabled = true
  tell('alert')
  feedback()
  try {
    const data = await request(body)
    rows = data.codes
    refs = data.refs
    availability(data)
    updateCard(data)
    dialog.close()
    get('desk').hidden = false
    draw()
    if (body.action === 'recharge') {
      const paid = body.amountJiao ? `已收 ¥${body.amountJiao / 10}，` : ''
      const verb = body.amountJiao ? '充值' : '赠送'
      const message = `${paid}编号 ${body.id} 已${verb} ${body.value} 积分，当前余额 ${rows.find(row => row.id === body.id).remaining} 积分。`
      feedback(message, `OneCap · ${message}刷新余额即可使用。`)
    }
    else {
      feedback(success)
    }
    return true
  }
  catch (error) {
    const message = error instanceof TypeError ? '连接中断，请刷新核对流水后再操作。' : error.message
    if (dialog.open) {
      tell('after', message)
    }
    else if (token) {
      tell('alert', message)
      get('alert').scrollIntoView({ block: 'nearest' })
    }
    return false
  }
  finally {
    busy = false
    get('fields').inert = false
    get('cancel').disabled = false
  }
}

function preview() {
  const { used, held, remaining, project } = editing
  const max = limit(project)
  const action = mode === 'adjust' ? method.value : mode
  const ranges = {
    set: [held, max],
    total: [used + held, used + max],
    add: [1, max - remaining],
    minus: [1, remaining - held],
    gift: [1, max - remaining],
    recharge: [1, max - remaining],
  }
  const paid = mode === 'recharge'
  const value = amount.valueAsNumber
  const amountJiao = paid ? value * 10 / pricing.pointsPerYuan : 0
  const delta = action === 'minus' ? -value : value
  const next = action === 'total' ? value - used : action === 'set' ? value : remaining + delta
  const [minimum, maximum] = ranges[action]
  amount.min = minimum
  amount.max = maximum
  for (const preset of get('presets').children)
    preset.setAttribute('aria-pressed', String(value === Number(preset.value)))
  const valid = Number.isSafeInteger(value) && Number.isSafeInteger(amountJiao) && amount.validity.valid && next !== remaining
  tell('rate', paid ? valid ? `应收 ¥${amountJiao / 10}` : `1 元 = ${pricing.pointsPerYuan} 积分` : '')
  const diff = next - remaining
  get('before').textContent = `余额 ${remaining}`
  get('delta').textContent = valid ? `${diff > 0 ? '+' : '−'} ${Math.abs(diff)}` : ''
  get('result').textContent = `→ ${valid ? next : '—'} ${unit(project)}`
  const error = minimum > maximum ? '没有可调整的额度。' : amount.validity.badInput || (amount.value && !amount.validity.valid) ? `请填 ${minimum} 到 ${maximum} 之间的整数。` : ''
  tell('after', error)
  get('save').disabled = !valid
  if (!valid)
    return
  if (mode === 'adjust')
    return { action: action === 'minus' ? 'add' : action, value: delta }
  return { action: 'recharge', value, amountJiao, reference: paid ? reference.value.trim() : '' }
}

function choose(next) {
  mode = next
  const paid = mode === 'recharge'
  for (const button of get('tabs').children)
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode))
  get('proof').hidden = reference.disabled = !paid
  get('presets').hidden = mode === 'adjust'
  get('method').hidden = method.disabled = mode !== 'adjust'
  get('unit').textContent = paid ? '新增积分' : mode === 'gift' ? '赠送积分' : unit(editing.project)
  get('save').textContent = paid ? '核对充值' : mode === 'gift' ? '核对赠送' : '核对调账'
  amount.value = mode !== 'adjust' ? '' : method.value === 'total' ? editing.used + editing.remaining : method.value === 'set' ? editing.remaining : ''
  preview()
  amount.focus()
  amount.select()
}

function openRow(row) {
  editing = row
  payment = undefined
  const view = readOnly(row)
  const points = row.project === 'onecap'
  change.reset()
  get('title').textContent = `${names[row.project]} · ${row.id}`
  get('summary').textContent = `余额 ${row.remaining} ${unit(row.project)} · 已用 ${row.used} · 占用 ${row.held}`
  get('fields').hidden = get('fields').disabled = view
  get('tabs').hidden = !points
  get('activity').open = view
  dialog.showModal()
  if (view) {
    tell('after', expired(row) ? '使用码已过期。' : row.pause ? '已暂停，恢复后可充值。' : '项目未启用。')
    return
  }
  method.querySelector('[value=minus]').disabled = row.remaining <= row.held
  method.querySelector('[value=add]').disabled = row.remaining >= limit(row.project)
  const { front, pair, triple } = pricing
  get('presets').replaceChildren()
  for (const price of new Set([front, pair, triple, 200, 500])) {
    const button = document.createElement('button')
    button.textContent = `+${price}`
    button.type = 'button'
    button.value = price
    button.onclick = () => {
      amount.value = button.value
      preview()
    }
    get('presets').append(button)
  }
  choose(points ? 'recharge' : 'adjust')
}

const actions = { claim: '自助领取', pause: '暂停', resume: '恢复', queued: '排队', running: '处理中' }

function describeEvent({ action, value, previous, cost, amountJiao, reference }, suffix) {
  if (action === 'recharge') {
    const reason = amountJiao ? `实收 ¥${amountJiao / 10}` : '赠送'
    return `${reason} · +${value - previous} ${suffix}，余额 ${value}${reference ? ` · 单号 ${reference}` : ''}`
  }
  if (action === 'issue')
    return `发放 ${value} ${suffix}`
  if (['total', 'add', 'set'].includes(action))
    return `调账 · ${previous} → ${value} ${suffix}`
  if (actions[action])
    return actions[action]
  const debit = value === null ? '未扣费' : `扣 ${cost} ${suffix}，余 ${value}`
  return action === 'removed' ? `${debit} · 已清理` : debit
}

dialog.oncancel = (event) => {
  if (busy)
    event.preventDefault()
}
dialog.onclose = () => {
  if (dialog.open)
    return
  editing = payment = undefined
  get('activity').open = false
  get('events').replaceChildren()
}
get('activity').ontoggle = async () => {
  if (!get('activity').open)
    return
  const current = editing
  const list = get('events')
  list.textContent = '读取中…'
  try {
    const { events } = await request({ action: 'activity', id: current.id })
    if (editing !== current || !dialog.open)
      return
    list.textContent = events.length ? '' : '暂无记录。'
    for (const item of events) {
      const line = document.createElement('p')
      const time = new Date(item.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      line.textContent = `${time} · ${describeEvent(item, unit(current.project))}`
      if (item.ref)
        line.textContent += ` · 任务 ${item.ref}`
      if (item.attempts != null)
        line.textContent += ` · 生图回执 ${item.attempts} 条，完成 ${item.complete} 条`
      list.append(line)
    }
  }
  catch {
    if (editing === current)
      list.textContent = '暂时无法读取记录。'
  }
}

function ask(title, text, yes = '确认') {
  const modal = get('confirm')
  get('confirm-title').textContent = title
  get('confirm-text').textContent = text
  get('yes').textContent = yes
  modal.returnValue = ''
  modal.showModal()
  get('no').onclick = () => modal.close()
  get('yes').onclick = () => modal.close('yes')
  return new Promise(resolve => modal.addEventListener('close', () => resolve(modal.returnValue === 'yes'), { once: true }))
}

get('list').addEventListener('click', async (event) => {
  const button = event.target.closest('button')
  if (!button || busy)
    return
  const id = button.closest('article').dataset.id
  const row = rows.find(item => item.id === id)
  if (button.dataset.action === 'toggle') {
    const action = row.pause ? 'resume' : 'pause'
    const text = row.pause === 'review' ? '请先核对外部付费账单，再恢复此码。' : row.pause ? '恢复后可继续提交任务。' : '暂停将阻止新任务，正在处理的任务不受影响。'
    if (await ask(`${row.pause ? '恢复' : '暂停'} ${id}？`, text))
      execute({ action, id, expected: { pause: row.pause } }, `${id} 已${row.pause ? '恢复' : '暂停'}。`)
    return
  }
  openRow(row)
})

get('tabs').onclick = (event) => {
  if (event.target.dataset.mode && event.target.dataset.mode !== mode)
    choose(event.target.dataset.mode)
}
change.addEventListener('input', preview)
method.onchange = () => choose('adjust')
change.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (busy || readOnly(editing))
    return
  const { id, remaining, held, used, pause } = editing
  const update = preview()
  if (!update)
    return
  const body = { ...update, id, expected: { remaining, held, used, pause } }
  const title = mode === 'recharge' ? '确认充值' : mode === 'gift' ? '确认赠送' : '确认调账'
  const money = update.amountJiao ? `已收 ¥${update.amountJiao / 10}，` : ''
  const proof = update.reference ? `\n收款单号 ${update.reference}` : ''
  const message = `编号 ${id}\n${money}${get('before').textContent} ${get('delta').textContent} ${get('result').textContent}${proof}`
  if (!await ask(title, message, title))
    return
  if (update.action === 'recharge') {
    // A retry after a lost response must address the same payment.
    const snapshot = JSON.stringify(body)
    if (payment?.snapshot !== snapshot)
      payment = { snapshot, requestId: crypto.randomUUID() }
    body.requestId = payment.requestId
  }
  execute(body, `${id} 余额已调整。`)
})
get('cancel').onclick = () => dialog.close()
issue.elements.project.onchange = issueDefaults
issue.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!get('new').hidden && !await ask('生成新码？', '上一个完整码将无法找回，请先保存。'))
    return
  const data = new FormData(issue)
  execute({ action: 'issue', project: data.get('project'), count: Number(data.get('count')), days: Number(data.get('days')), label: data.get('label') })
})
get('copy').onclick = () => copyText(get('copy'), get('code').textContent)
get('dismiss').onclick = clearCard
get('lock').onclick = lock
query.oninput = () => {
  // Keep only the public identifier if a full code was pasted by mistake.
  const match = query.value.match(/\bWC-([\dA-F]{8})-/i)
  if (match)
    query.value = match[1]
  tell('alert')
  feedback()
  draw()
}
get('find').onsubmit = async (e) => {
  e.preventDefault()
  const id = query.value.trim().toUpperCase()
  if (!/^[\dA-F]{8}$/.test(id)) {
    tell('alert', '请输入完整的 8 位编号。')
    query.focus()
    return
  }
  if (!await execute({ action: 'list' }) || query.value.trim().toUpperCase() !== id)
    return
  const row = rows.find(row => row.id === id)
  if (row)
    openRow(row)
  else
    tell('alert', '没有这个编号，请核对后重试。')
}
pending.onchange = draw
get('refresh').onclick = () => execute({ action: 'list' }, '已刷新。')
if (token)
  execute({ action: 'list' })
else
  lock()
