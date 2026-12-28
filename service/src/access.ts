import type { Balance } from './request'
import { button, claim, element, errorText, forgetCode, note, verify } from './request'

export function accessPanel(start: (raw: string, balance: Balance) => void) {
  const panel = element('claimed')
  const details = element<HTMLDetailsElement>('secret')
  const form = element('enter')
  const request = element('request-code')
  let secret = ''

  function close() {
    secret = ''
    panel.hidden = true
    form.hidden = false
    details.open = false
    note('full-code')
    button('copy-code').textContent = '复制完整使用码'
    button('copy-id').textContent = '复制编号'
  }

  function show(raw: string, account: Balance, remembered: boolean) {
    secret = raw
    request.hidden = form.hidden = true
    panel.hidden = false
    button('forget-code').hidden = !remembered
    note('short-id', account.id)
    const blocked = account.paused || account.expired || account.held || !account.available
    const state = account.paused ? '已暂停' : account.expired ? '已过期' : account.held ? '任务处理中' : !account.available ? '暂未开放' : account.pending ? '待开通' : `剩余 ${account.remaining} 次`
    note('claim-state', state)
    button('use-claimed').hidden = !!blocked || !account.remaining
    if (blocked)
      note('claim-guide', account.held ? '请用取件码查看任务进度。' : '暂时无法提交任务，请联系我核对。')
    else if (!account.remaining)
      note('claim-guide', '请通过个人 QQ 私聊发我这 8 位编号和需要的次数。确认到账并开通后，点「刷新次数」即可。请勿发送完整使用码。')
    else
      note('claim-guide', '如需增加次数，请通过个人 QQ 私发开通编号。')
  }

  async function action(fn: () => Promise<void>) {
    const desk = panel.parentElement!
    if (desk.inert)
      return
    desk.inert = true
    note('entry-message')
    try {
      await fn()
    }
    catch (error) {
      note('entry-message', errorText(error))
    }
    finally {
      desk.inert = false
    }
  }

  const retrieve = button('claim-code')
  retrieve.onclick = () => action(async () => {
    const label = retrieve.textContent
    retrieve.textContent = '正在查询…'
    try {
      const { code, balance } = await claim()
      show(code, balance, true)
    }
    finally {
      retrieve.textContent = label
    }
  })
  button('refresh-code').onclick = () => action(async () => {
    show(secret, await verify(secret), !button('forget-code').hidden)
  })
  button('use-claimed').onclick = () => action(async () => {
    const account = await verify(secret)
    show(secret, account, !button('forget-code').hidden)
    if (!button('use-claimed').hidden)
      start(secret, account)
  })
  details.ontoggle = () => note('full-code', details.open ? secret : '')
  const confirm = element<HTMLDialogElement>('forget-confirm')
  button('forget-code').onclick = () => confirm.showModal()
  button('keep-code').onclick = () => confirm.close()
  button('remove-code').onclick = () => action(async () => {
    confirm.close()
    await forgetCode(secret)
    close()
    request.hidden = false
    note('entry-message', '已从此浏览器移除。仍可粘贴原码使用。')
  })
  for (const [id, source] of [['copy-id', 'short-id'], ['copy-code', 'full-code']]) {
    const copy = button(id)
    const label = copy.textContent
    let timer: number
    copy.onclick = async () => {
      const node = element(source)
      window.clearTimeout(timer)
      try {
        await navigator.clipboard.writeText(node.textContent!.trim())
        copy.textContent = '已复制'
      }
      catch {
        const range = document.createRange()
        range.selectNodeContents(node)
        const selection = window.getSelection()
        selection?.removeAllRanges()
        selection?.addRange(range)
        copy.textContent = '请手动复制'
      }
      timer = window.setTimeout(() => {
        copy.textContent = label
      }, 2200)
    }
  }
  return { close, show }
}
