const get = id => document.getElementById(id)
const dialog = document.querySelector('dialog')
const issue = get('issue')
const pending = get('pending')
const change = get('change')
const form = change.elements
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
let editing
let busy = false

function lock() {
  sessionStorage.removeItem(key)
  token = ''
  rows = []
  refs = []
  editing = undefined
  get('reply').onclick = null
  get('confirm').close()
  get('events').replaceChildren()
  get('list').replaceChildren()
  get('code').textContent = ''
  get('desk').hidden = true
  get('alert').hidden = false
  get('alert').textContent = '已锁定。请从管理终端重新打开完整链接。'
  dialog.close()
}

function expired(row) {
  return row.expires !== null && row.expires <= Date.now()
}

function readOnly(row) {
  return expired(row) || !!row.pause || (row.pending && !projects.includes(row.project))
}

function draw() {
  const query = get('query').value.trim().toLowerCase()
  const taskMatches = new Set(refs.filter(item => item.ref.includes(query)).map(item => item.code))
  const filtered = rows.filter((row) => {
    if (pending.checked && (!row.pending || row.pause || expired(row)))
      return false
    return taskMatches.has(row.id) || [row.id, row.project, row.label].some(value => value.toLowerCase().includes(query))
  })
  get('total').textContent = String(filtered.length)
  const list = get('list')
  list.replaceChildren()
  if (!filtered.length)
    list.textContent = query ? '没有匹配的使用码。' : pending.checked ? '暂无待开通的使用码。' : '还没有使用码。'
  for (const row of filtered) {
    const el = get('row').content.firstElementChild.cloneNode(true)
    const write = (selector, text) => {
      el.querySelector(selector).textContent = text
    }
    const state = row.pause === 'review' ? '待核账' : row.pause ? '已暂停' : expired(row) ? '已过期' : row.pending ? '待开通' : row.held ? '使用中' : row.remaining ? '有效' : '已用完'
    write('h3', `${names[row.project]} · ${row.id}`)
    write('.label', row.label || new Date(row.created).toLocaleDateString('zh-CN'))
    write('b', `剩余 ${row.remaining} 次`)
    write('.stats', `已用 ${row.used} · 占用 ${row.held}`)
    write('.state', state)
    write('.expiry', row.expires ? `${new Date(row.expires).toLocaleDateString('zh-CN')} 到期` : '长期有效')
    if (row.expires)
      el.querySelector('.expiry').title = new Date(row.expires).toLocaleString('zh-CN')
    const edit = el.querySelector('[data-action="edit"]')
    edit.textContent = readOnly(row) ? '查看记录' : row.pending ? '开通次数' : '改次数'
    edit.classList.toggle('primary', row.pending && !readOnly(row))
    write('[data-action="toggle"]', row.pause ? '恢复' : '暂停')
    el.querySelector('[data-action="toggle"]').disabled = expired(row)
    el.querySelector('.state').classList.toggle('inactive', !!row.pause || expired(row) || !row.remaining)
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

function availability(enabled) {
  const select = issue.elements.project
  for (const option of select.options)
    option.disabled = !enabled.includes(option.value)
  if (!projects || !enabled.includes(select.value))
    select.value = enabled[0] || ''
  projects = enabled
  issue.querySelector('[type="submit"]').disabled = !projects.length
  get('inactive').hidden = !!projects.length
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
    get('query').value = ''
    pending.checked = false
  }
  if (card.hidden)
    return
  const { id, project, remaining, pause, expires, held } = rows.find(row => row.id === card.dataset.id)
  const name = names[project]
  get('created').textContent = `${name} · 剩余 ${remaining} 次 · 编号 ${id}`
  reply.hidden = !data.origin || !projects?.includes(project) || !!pause || !remaining || !!held || (!!expires && expires <= Date.now())
  reply.textContent = '复制发码消息'
  reply.onclick = async () => {
    const until = expires ? `，有效期至 ${new Date(expires).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}（北京时间）` : ''
    try {
      await navigator.clipboard.writeText(`你好，使用码已开通。\n\n${name} 可使用 ${remaining} 次${until}。\n${data.origin}/\n使用码 ${get('code').textContent}\n\n请在网页上上传文件，每次处理成功后扣 1 次。提交后请保存取件码，用它可以查看进度、下载或删除这次的结果。两个码都请妥善保管。\n\n遇到问题请私下告诉我任务编号。请勿在群里发送照片、视频、使用码或取件码。`)
      reply.textContent = '已复制消息'
    }
    catch {
      reply.textContent = '请手动复制使用码'
    }
  }
}

async function execute(body, success = '') {
  if (busy)
    return
  busy = true
  get('alert').hidden = true
  get('feedback').textContent = ''
  try {
    const data = await request(body)
    rows = data.codes
    refs = data.refs
    availability(data.enabled)
    updateCard(data)
    dialog.close()
    get('desk').hidden = false
    draw()
    get('feedback').textContent = success
  }
  catch (err) {
    if (dialog.open) {
      get('after').textContent = err.message
    }
    else {
      get('alert').hidden = false
      get('alert').textContent = err.message
      get('alert').scrollIntoView({ block: 'nearest' })
    }
  }
  finally {
    busy = false
  }
}

function preview() {
  const action = form.namedItem('action').value
  const field = form.namedItem('value')
  const value = Number(field.value)
  const delta = action === 'minus' ? -value : value
  const { used, held } = editing
  const limits = {
    set: [held, 100000],
    total: [used + held, used + 100000],
    add: [1, 100000 - editing.remaining],
    minus: [1, editing.remaining - held],
  }
  const [min, max] = limits[action]
  field.min = min
  field.max = max
  const remaining = action === 'total' ? value - used : action === 'set' ? value : editing.remaining + delta
  const ok = field.validity.valid
  const summary = editing.pending
    ? `将为编号 ${editing.id} 开通 ${remaining} 次。请先核对收款记录和次数。`
    : `保存后剩余 ${remaining} 次，总计 ${remaining + used} 次。`
  get('after').textContent = ok ? summary : `请输入 ${min} 至 ${max} 之间的整数。`
  get('save').disabled = !ok || remaining === editing.remaining
  return { action: action === 'minus' ? 'add' : action, value: delta }
}

const actions = {
  claim: '访客自行领码 · 初始 0 次',
  pause: '暂停',
  resume: '恢复',
  queued: '排队',
  running: '处理中',
}

function describeEvent({ action, value, previous }) {
  if (action === 'issue')
    return `发放 ${value} 次`
  if (action === 'total')
    return `调整总次数 · 剩余 ${previous} → ${value} 次`
  if (action === 'add' || action === 'set') {
    const verb = action === 'set' ? '设定' : value > previous ? '增加' : '减少'
    return `${verb} · ${previous} → ${value} 次`
  }
  if (actions[action])
    return actions[action]
  const debit = value === null ? '未扣次' : `扣 1 次，余 ${value} 次`
  return action === 'removed' ? `${debit} · 已清理` : debit
}

dialog.onclose = () => {
  get('activity').open = false
  get('events').replaceChildren()
}
get('activity').ontoggle = async () => {
  if (!get('activity').open)
    return
  const { id } = editing
  const list = get('events')
  list.textContent = '读取中…'
  try {
    const { events } = await request({ action: 'activity', id })
    if (editing?.id !== id)
      return
    list.textContent = events.length ? '' : '暂无使用或修改记录。'
    for (const item of events) {
      const line = document.createElement('p')
      const time = new Date(item.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      line.textContent = `${time} · ${describeEvent(item)}`
      if (item.ref) {
        const ref = document.createElement('code')
        ref.textContent = item.ref
        line.append(ref)
      }
      if (item.attempts !== null)
        line.textContent += ` · 生图回执 ${item.attempts} 条，完成 ${item.complete} 条`
      list.append(line)
    }
  }
  catch {
    list.textContent = '暂时无法读取记录。'
  }
}

function ask(text) {
  const modal = get('confirm')
  get('confirm-text').textContent = text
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
    if (row.pause === 'review' && !await ask('这次付费生成可能已经产生费用。已核对账单并恢复此码吗？'))
      return
    execute({ action, id, expected: { pause: row.pause } }, `${id} 已${row.pause ? '恢复' : '暂停'}。`)
    return
  }
  editing = row
  const view = readOnly(row)
  get('activity').open = view
  get('title').textContent = `${names[row.project]} · ${id}`
  get('summary').textContent = `已用 ${row.used} 次，剩余 ${row.remaining} 次${row.held ? `（其中 ${row.held} 次占用中）` : ''}。`
  get('method').hidden = view || row.pending
  get('amount').hidden = view
  get('cancel').textContent = view ? '关闭' : '取消'
  get('save').hidden = view
  get('save').textContent = row.pending ? '已核对到账，确认开通' : '保存'
  if (view) {
    get('after').textContent = expired(row) ? '使用码已过期。' : row.pause ? '使用码已暂停，恢复后可修改次数。' : '项目未启用，暂时无法开通次数。'
    dialog.showModal()
    return
  }
  const mode = form.namedItem('action')
  mode.querySelector('[value=minus]').disabled = row.remaining <= row.held
  mode.querySelector('[value=add]').disabled = row.remaining >= 100000
  mode.value = row.pending ? 'add' : 'set'
  form.namedItem('value').value = row.pending ? 1 : row.remaining
  preview()
  dialog.showModal()
  form.namedItem('value').select()
})
change.addEventListener('input', preview)
form.namedItem('action').onchange = () => {
  const action = form.namedItem('action').value
  form.namedItem('value').value = action === 'total' ? editing.used + editing.remaining : action === 'set' ? editing.remaining : 1
  preview()
}
change.addEventListener('submit', (e) => {
  e.preventDefault()
  if (readOnly(editing))
    return
  const { id, remaining, held, used, pause } = editing
  const update = preview()
  const success = editing.pending ? `${id} 已开通 ${update.value} 次。` : `${id} 的次数已修改。`
  execute({ ...update, id, expected: { remaining, held, used, pause } }, success)
})
get('cancel').onclick = () => dialog.close()
issue.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!get('new').hidden && !await ask('上一个码已保存好了吗？生成后将无法再看到它。'))
    return
  const data = new FormData(issue)
  execute({ action: 'issue', project: data.get('project'), count: Number(data.get('count')), days: Number(data.get('days')), label: data.get('label') })
})
get('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(get('code').textContent)
    get('copy').textContent = '已复制'
  }
  catch {
    const range = document.createRange()
    range.selectNodeContents(get('code'))
    window.getSelection().removeAllRanges()
    window.getSelection().addRange(range)
    get('copy').textContent = '请手动复制选中的内容'
  }
}
get('dismiss').onclick = () => {
  get('reply').onclick = null
  get('code').textContent = ''
  get('new').hidden = true
}
get('lock').onclick = lock
get('query').oninput = draw
pending.onchange = draw
get('refresh').onclick = () => execute({ action: 'list' }, '已刷新。')
if (token)
  execute({ action: 'list' })
else
  lock()
