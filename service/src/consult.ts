import { deliverables, preferred } from './deliverables'
import { button, element, input, note } from './request'

// Copy an optional brief, never the person's photos, filename, account
// details or task links. Sending it remains a separate action in QQ.
export function consultation(sample: () => string | undefined) {
  const panel = element<HTMLDialogElement>('consult')
  const tags = Array.from(panel.querySelectorAll<HTMLButtonElement>('#needs button'))
  const purpose = input('use-case')
  const details = element<HTMLTextAreaElement>('custom-notes')
  const result = element<HTMLTextAreaElement>('custom-result')
  const copy = button('copy-brief')
  const choices = () => tags.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent)
  function edit() {
    copy.disabled = !choices().length && !purpose.value.trim() && !details.value.trim()
    result.value = ''
    result.hidden = true
    note('custom-status', '复制后私聊确认费用和时间。')
  }
  for (const tag of tags) {
    tag.onclick = () => {
      tag.setAttribute('aria-pressed', String(tag.getAttribute('aria-pressed') !== 'true'))
      edit()
    }
  }
  purpose.oninput = details.oninput = edit
  button('clear-request').onclick = () => {
    for (const tag of tags)
      tag.setAttribute('aria-pressed', 'false')
    purpose.value = details.value = ''
    edit()
  }
  button('open-consult').onclick = () => {
    const current = element('task').hidden || element('output').hidden
      ? preferred().map(k => deliverables[k].file)
      : Array.from(document.querySelectorAll('#formats input:enabled:checked + span'), el => el.textContent!)
    const name = sample()
    note('custom-context', [name && `参考 ${name}`, current.join('、')].filter(Boolean).join(' · '))
    edit()
    panel.showModal()
  }
  copy.onclick = async () => {
    const text = [
      '你好，我想咨询 OneCap 模型定制。',
      choices().join('、'),
      purpose.value.trim() && `用途是${purpose.value.trim()}`,
      element('custom-context').textContent,
      details.value.trim(),
    ].filter(Boolean).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      note('custom-status', '已复制，请粘贴到 QQ 私聊。')
    }
    catch {
      result.value = text
      result.hidden = false
      result.select()
      note('custom-status', '请手动复制上面的内容。')
    }
  }
}
