import type { Account, Balance } from './request'
import { pricing } from './pricing'
import { account, button, element, errorText, input, note } from './request'

export function accessPanel(price: () => number, changed: (switched: boolean) => void) {
  const dialog = element<HTMLDialogElement>('account')
  const secret = element<HTMLDetailsElement>('secret')
  const remove = element<HTMLDialogElement>('forget-confirm')
  const credential = input('credential')
  const points = input('recharge-points')
  const copyRequest = button('copy-request')
  const controls = [button('wallet'), button('top-up'), button('history')]
  let user: Account = { code: '', balance: null }
  let busy = false
  let edited = false
  // Only an invalidation is broadcast. Each tab reads the same HttpOnly
  // cookie through the original account endpoint.
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('walnut-wallet') : null
  let refreshing = false
  let pending = false

  async function refresh() {
    if (busy || refreshing) {
      pending = true
      return
    }
    const before = user
    refreshing = true
    try {
      const current = await account('current')
      if (!busy && before === user)
        set(current)
    }
    catch {
      // Keep the last reading offline. Submission always checks the ledger.
    }
    finally {
      refreshing = false
      if (pending && !busy) {
        pending = false
        void refresh()
      }
    }
  }

  channel?.addEventListener('message', refresh)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted)
      void refresh()
  })

  function quote() {
    const amount = points.valueAsNumber
    copyRequest.disabled = !points.validity.valid
    note('points-error', points.validity.rangeOverflow ? '充值后将超过余额上限。' : points.value && copyRequest.disabled ? '请填写正整数积分。' : '')
    note('recharge-price', copyRequest.disabled ? '' : `¥${amount / pricing.pointsPerYuan}`)
    note('copied-request')
  }
  function suggest() {
    const available = user.balance ? user.balance.remaining - user.balance.held : 0
    points.value = String(available < price() ? price() - available : price())
    edited = false
    quote()
  }
  points.oninput = () => {
    edited = true
    quote()
  }
  copyRequest.onclick = async () => {
    const id = user.balance?.id
    if (!id || copyRequest.disabled)
      return
    const amount = points.valueAsNumber
    const message = `你好，我想给 Walnut 充值。编号 ${id}，充值 ${amount} 积分（${amount / pricing.pointsPerYuan} 元）。`
    try {
      await navigator.clipboard.writeText(message)
      note('copied-request', '已复制，请在 QQ 私聊中粘贴。')
    }
    catch {
      note('copied-request', message)
    }
  }

  function set(next: Account) {
    const switched = next.code !== user.code
    const previous = user.balance?.remaining
    user = next
    const { balance } = user
    element('signed-in').hidden = !balance
    element('signed-out').hidden = !!balance
    element('recharge').hidden = !!(balance?.paused || balance?.expired)
    points.max = String(10000000 - (balance?.remaining ?? 0))
    if (switched) {
      element('balance-notice').hidden = true
      secret.open = false
      note('full-code')
      credential.value = ''
      suggest()
    }
    else if (dialog.open && balance && previous !== undefined && balance.remaining !== previous) {
      const added = balance.remaining - previous
      element('balance-notice').hidden = added <= 0
      if (added > 0)
        note('added-credit', `已到账 ${added} 积分`)
      if (edited)
        quote()
      else
        suggest()
    }
    note('short-id', balance?.id)
    const credit = balance ? `${balance.remaining - balance.held} 积分` : ''
    note('balance', credit || '我的积分')
    button('wallet').setAttribute('aria-label', credit ? `我的积分，余额 ${credit}` : '我的积分')
    note('credit', credit)
    changed(switched)
  }

  function show() {
    element('balance-notice').hidden = true
    suggest()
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
      if (action !== 'current')
        channel?.postMessage('changed')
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
      if (pending) {
        pending = false
        void refresh()
      }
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
    refresh,
    code: () => user.code,
    balance: () => user.balance,
    sync: (balance: Balance) => {
      if (balance.id !== user.balance?.id)
        return
      const { remaining, held, available } = user.balance
      set({ code: user.code, balance: { ...balance, available } })
      if (remaining !== balance.remaining || held !== balance.held)
        channel?.postMessage('changed')
    },
  }
}
