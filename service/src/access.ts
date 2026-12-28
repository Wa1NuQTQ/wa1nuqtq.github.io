import type { Account, Balance } from './request'
import { account, button, element, errorText, input, note } from './request'

export function accessPanel(changed: (switched: boolean) => void) {
  const dialog = element<HTMLDialogElement>('account')
  const secret = element<HTMLDetailsElement>('secret')
  const remove = element<HTMLDialogElement>('forget-confirm')
  const credential = input('credential')
  const controls = [button('wallet'), button('top-up'), button('history')]
  let user: Account = { code: '', balance: null }
  let busy = false

  function set(next: Account) {
    const switched = next.code !== user.code
    user = next
    const { balance } = user
    element('signed-in').hidden = !balance
    element('signed-out').hidden = !!balance
    if (switched) {
      secret.open = false
      note('full-code')
      credential.value = ''
    }
    note('short-id', balance?.id)
    const credit = balance ? `${balance.remaining - balance.held} 积分` : ''
    note('balance', credit || '我的积分')
    note('credit', credit)
    changed(switched)
  }

  function show() {
    note('account-error')
    note('refresh-balance', '刷新余额')
    dialog.showModal()
  }

  async function load(action: Parameters<typeof account>[0] = 'current') {
    if (busy)
      return
    busy = true
    for (const control of controls)
      control.disabled = true
    dialog.inert = true
    note('account-error')
    try {
      const raw = action === 'use' ? credential.value.trim().replace(/\s/g, '') : action === 'forget' ? user.code : ''
      const next = await account(action, raw)
      set(next)
      if (action === 'claim')
        secret.open = dialog.open
      if (action === 'use' || action === 'forget')
        dialog.close()
      if (action === 'current' && dialog.open)
        note('refresh-balance', '已刷新')
      return true
    }
    catch (error) {
      note(dialog.open ? 'account-error' : 'entry-message', errorText(error))
      return false
    }
    finally {
      busy = false
      dialog.inert = false
      for (const control of controls)
        control.disabled = false
    }
  }

  button('wallet').onclick = show
  button('top-up').onclick = show
  button('claim-code').onclick = () => load('claim')
  button('refresh-balance').onclick = () => load()
  element<HTMLFormElement>('enter').onsubmit = (event) => {
    event.preventDefault()
    void load('use')
  }
  button('forget-code').onclick = () => remove.showModal()
  button('remove-code').onclick = () => {
    remove.close()
    void load('forget')
  }
  dialog.onclose = () => {
    credential.value = ''
    secret.open = false
    note('full-code')
  }
  secret.ontoggle = () => note('full-code', secret.open ? user.code : '')
  for (const [id, target] of [['copy-id', 'short-id'], ['copy-code', 'full-code']]) {
    const copy = button(id)
    const original = copy.textContent
    let timer: number
    copy.onclick = async () => {
      const node = element(target)
      clearTimeout(timer)
      try {
        await navigator.clipboard.writeText(node.textContent!.trim())
        copy.textContent = '已复制'
      }
      catch {
        const range = document.createRange()
        range.selectNodeContents(node)
        window.getSelection()?.removeAllRanges()
        window.getSelection()?.addRange(range)
        copy.textContent = '请手动复制'
      }
      timer = window.setTimeout(() => {
        copy.textContent = original
      }, 2200)
    }
  }
  return {
    show,
    load,
    code: () => user.code,
    balance: () => user.balance,
    sync: (balance: Balance) => {
      if (balance.id === user.balance?.id)
        set({ code: user.code, balance: { ...balance, available: user.balance.available } })
    },
  }
}
