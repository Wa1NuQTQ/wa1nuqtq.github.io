import type { Task } from './request'
import { catalog } from './catalog'
import { button, element } from './request'

// A reload should resume the open task. Going back to the list should still
// let the visitor retrieve earlier runs made with the same multi-use code.
// Only task receipts go into sessionStorage. Claimed codes use an HttpOnly cookie.
const currentKey = 'walnut:last-receipt'
const recentKey = 'walnut:recent-receipts'

function session(key: string, value?: string) {
  try {
    if (value === undefined)
      return sessionStorage.getItem(key) || ''
    if (value)
      sessionStorage.setItem(key, value)
    else
      sessionStorage.removeItem(key)
  }
  catch {
    // Private browsing may disable storage. Manual pickup still works.
  }
  return ''
}

export const remember = (value?: string) => session(currentKey, value)

type Receipt = Pick<Task, 'ref' | 'project' | 'created' | 'expires'> & { ticket: string }

export function receipts(open: (ticket: string) => void) {
  let items: Receipt[]
  try {
    items = JSON.parse(session(recentKey) || '[]').filter((item: Receipt) =>
      Object.hasOwn(catalog, item.project) && /^[0-9a-f]{48}$/.test(item.ticket))
  }
  catch {
    items = []
  }

  function save() {
    session(recentKey, items.length ? JSON.stringify(items) : '')
  }

  function record(ticket: string, task?: Task) {
    if (task && items[0]?.ticket === ticket && items[0].expires === task.expires && task.state !== 'failed')
      return
    items = items.filter(item => item.ticket !== ticket)
    if (task && task.state !== 'failed') {
      const { project, ref, created, expires } = task
      items.unshift({ ticket, project, ref, created, expires })
      items = items.slice(0, 5)
    }
    save()
  }

  function render(visible: boolean) {
    const list = element('recent-list')
    list.replaceChildren()
    items = items.filter(item => !item.expires || item.expires > Date.now())
    save()
    button('take-result').textContent = items.length ? `取回结果 · ${items.length}` : '取回结果'
    element('recent').hidden = !visible || !items.length
    if (!visible)
      return
    for (const { project, ticket, ref, created } of items) {
      const row = document.createElement('button')
      const id = document.createElement('code')
      id.textContent = ref
      row.type = 'button'
      const label = document.createElement('span')
      label.textContent = catalog[project].name
      const submitted = new Date(created)
      if (Number.isFinite(submitted.getTime())) {
        const time = document.createElement('time')
        time.dateTime = submitted.toISOString()
        time.textContent = submitted.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        label.append(time)
      }
      row.append(label, id)
      row.onclick = () => open(ticket)
      list.append(row)
    }
  }

  button('forget-recent').onclick = () => {
    items = []
    render(false)
    element('credential').focus()
  }
  return { record, render }
}
