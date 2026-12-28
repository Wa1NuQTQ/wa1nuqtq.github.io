interface Place {
  section: string
  block: number
  fraction: number
}

function* sectionBlocks(heading: HTMLElement) {
  // A lecture's slide links still count as the first block after its heading.
  yield heading
  const group = heading.closest('hgroup')
  if (group)
    yield group.querySelector('p')!
  for (let el = (group ?? heading).nextElementSibling; el; el = el.nextElementSibling) {
    if (el.matches('hgroup, h2, h3, h4, .article-end'))
      return
    if (el instanceof HTMLElement && !el.matches('script, style'))
      yield el
  }
}

function plainText(block: HTMLElement) {
  // Skip the second, visual copy of each formula and the embedded TeX source.
  if (!block.querySelector('.katex'))
    return block.textContent ?? ''
  const walk = document.createTreeWalker(block, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => {
    if (node.nodeType === Node.TEXT_NODE)
      return NodeFilter.FILTER_ACCEPT
    return (node as Element).matches('.katex-html, annotation') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP
  })
  let text = ''
  while (walk.nextNode())
    text += walk.currentNode.nodeValue
  return text
}

function indexSections(headings: HTMLElement[]) {
  let number: string | undefined
  return headings.map((heading) => {
    const [title, ...blocks] = Array.from(sectionBlocks(heading), el => ({
      el,
      text: plainText(el).replace(/\s+/g, ' ').trim(),
    }))
    if (heading.tagName === 'H2')
      number = title.text.match(/^第\s*(\d+)\s*讲/)?.[1]
    return { title, blocks, chapter: heading.tagName === 'H2' ? undefined : number }
  })
}

// Spaces between Chinese text and Latin terms are optional when typing a query.
function pattern(term: string) {
  const compact = term.replace(/\s+/g, '').replace(/^第0+([1-9]\d*讲)/, '第$1')
  const letters = Array.from(compact, c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(letters.join(' ?'), 'iu')
}

function highlight(el: HTMLElement, text: string, query: RegExp, excerpt = false) {
  const hit = query.exec(text)
  if (!hit) {
    el.textContent = text
    return
  }
  const at = hit.index
  const after = at + hit[0].length
  const start = excerpt ? Math.max(0, at - 10) : 0
  const end = excerpt ? Math.min(text.length, after + 21) : text.length
  const mark = document.createElement('mark')
  mark.textContent = hit[0]
  el.append((start ? '…' : '') + text.slice(start, at), mark, text.slice(after, end) + (end < text.length ? '…' : ''))
}

// A native fragment jump can happen several frames after a click in Firefox.
// Refine the scroll position only after it lands, keeping the normal link history.
function positionAt(event: MouseEvent, block: HTMLElement, offset: number, fraction = 0) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
    return
  const { hash } = event.currentTarget as HTMLAnchorElement
  function align() {
    const bounds = block.getBoundingClientRect()
    window.scrollBy({ top: bounds.top + bounds.height * fraction - offset, behavior: 'instant' })
    block.classList.add('reading-target')
    window.setTimeout(() => block.classList.remove('reading-target'), 1900)
  }
  if (hash === location.hash)
    requestAnimationFrame(align)
  else
    window.addEventListener('hashchange', () => requestAnimationFrame(align), { once: true })
}

// Measuring off-screen formulas can change scroll offsets on a fragment jump.
// Keep the source link in the same part of the viewport when going back.
function rememberReferences() {
  const links = document.querySelectorAll<HTMLAnchorElement>('html[data-notes] #post-content p a[href^="#"]')
  if (!links.length)
    return
  links.forEach((link, index) => {
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.hash === location.hash)
        return
      const noteLink = { index, top: link.getBoundingClientRect().top / window.innerHeight }
      history.replaceState({ ...history.state, noteLink }, '')
    })
  })
  window.addEventListener('popstate', ({ state }) => {
    const ref: { index: number, top: number } | undefined = state?.noteLink
    if (!ref || !links[ref.index])
      return
    requestAnimationFrame(() => {
      const top = links[ref.index].getBoundingClientRect().top - ref.top * window.innerHeight
      window.scrollBy({ top, behavior: 'instant' })
    })
  })
}

export function setupReading(toc: HTMLDetailsElement, headings: HTMLElement[], getOffset: () => number, reveal: () => void) {
  const panel = toc.parentElement!
  const toggle = panel.querySelector<HTMLButtonElement>('.find')
  if (!toggle)
    return
  rememberReferences()
  const find = toggle
  const findTitle = find.title
  const resume = panel.querySelector<HTMLAnchorElement>('.resume')!
  const search = panel.querySelector<HTMLElement>('#toc-search')!
  const field = search.querySelector('input')!
  const count = search.querySelector<HTMLElement>('.matches')!
  const results = panel.querySelector<HTMLElement>('#toc-results')!
  const outline = panel.querySelector<HTMLElement>('#toc-links-list')!
  const nav = panel.querySelector('nav')!
  const key = `walnut:reading:${location.pathname}`
  let index: ReturnType<typeof indexSections> | undefined
  let current: HTMLElement | undefined
  let pending = 0
  let previousOpen = false

  // One local bookmark per long note. Store the block within its section rather
  // than a pixel offset so changing fonts or rotating the phone keeps the same place.
  function save() {
    window.clearTimeout(pending)
    if (!current || window.scrollY < window.innerHeight || !search.hidden)
      return
    try {
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
        localStorage.removeItem(key)
        return
      }
      const place: Place = { section: current.id, block: 0, fraction: 0 }
      const line = getOffset()
      let i = 0
      for (const el of sectionBlocks(current)) {
        const { top, height } = el.getBoundingClientRect()
        if (top > line)
          break
        place.block = i++
        place.fraction = height > 0 ? Math.min(1, (line - top) / height) : 0
      }
      localStorage.setItem(key, JSON.stringify(place))
    }
    catch { /* Private browsing can disable storage. */ }
  }

  function offer() {
    resume.hidden = true
    if (current)
      return
    try {
      const saved: Place | null = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (!saved)
        return
      const title = headings.find(h => h.id === saved.section)
      if (!title)
        return
      const entry = outline.querySelectorAll('a')[headings.indexOf(title)]
      const lecture = entry.closest('.chapter')?.querySelector('.number')?.textContent
      const block = Array.from(sectionBlocks(title))[saved.block] ?? title
      resume.href = entry.hash
      resume.title = `继续阅读 · ${title.textContent}`
      resume.setAttribute('aria-label', resume.title)
      resume.querySelector('span')!.textContent = lecture ? `续读第 ${Number(lecture)} 讲` : '继续阅读'
      resume.onclick = event => positionAt(event, block, getOffset(), saved.fraction)
      resume.hidden = false
    }
    catch { /* An inaccessible bookmark cannot prevent reading. */ }
  }

  function filter() {
    const term = field.value.trim()
    outline.hidden = !!term
    results.hidden = !term
    results.replaceChildren()
    count.textContent = ''
    nav.scrollTop = 0
    if (!term)
      return
    const query = pattern(term)
    // Nothing is indexed until the reader types. Prefer a heading to a body hit.
    index ??= indexSections(headings)
    const titles: HTMLLIElement[] = []
    const body: HTMLLIElement[] = []
    for (const { title, blocks, chapter } of index) {
      const matches = query.test(title.text)
      const hit = matches ? title : blocks.find(block => query.test(block.text))
      if (!hit)
        continue
      const li = document.createElement('li')
      const link = document.createElement('a')
      const label = document.createElement('strong')
      link.href = `#${title.el.id}`
      if (chapter) {
        const number = document.createElement('span')
        number.textContent = chapter.padStart(2, '0')
        number.title = `第 ${chapter} 讲`
        link.append(number)
      }
      highlight(label, title.text, query)
      link.append(label)
      if (!matches) {
        const snippet = document.createElement('small')
        highlight(snippet, hit.text, query, true)
        link.append(snippet)
      }
      link.onclick = event => positionAt(event, hit.el, getOffset())
      li.append(link)
      const group = matches ? titles : body
      group.push(li)
    }
    results.append(...titles, ...body)
    count.textContent = results.childElementCount ? `${results.childElementCount} 节` : '无匹配'
  }

  function close() {
    if (search.hidden)
      return
    field.blur()
    field.value = ''
    search.hidden = true
    find.title = findTitle
    find.setAttribute('aria-label', findTitle)
    find.setAttribute('aria-expanded', 'false')
    filter()
    reveal()
  }

  find.hidden = false
  find.onclick = () => {
    if (!search.hidden) {
      close()
      toc.open = previousOpen
      return
    }
    previousOpen = toc.open
    toc.open = true
    search.hidden = false
    find.title = '关闭查找'
    find.setAttribute('aria-label', find.title)
    find.setAttribute('aria-expanded', 'true')
    nav.scrollTop = 0
    field.focus({ preventScroll: true })
  }
  field.oninput = filter
  panel.addEventListener('keydown', (event) => {
    if (search.hidden || event.isComposing)
      return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      find.click()
      find.focus({ preventScroll: true })
    }
    else if (event.key === 'Enter' && event.target === field) {
      event.preventDefault()
      results.querySelector('a')?.click()
    }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const items = results.hidden ? outline.querySelectorAll<HTMLAnchorElement>('.chapter-title a') : results.querySelectorAll('a')
      const links = [field, ...items]
      const i = links.findIndex(el => el === event.target)
      if (i < 0)
        return
      event.preventDefault()
      links[i + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
    }
  }, true)
  toc.addEventListener('toggle', () => {
    if (!toc.open)
      close()
  })
  window.addEventListener('pagehide', save)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden)
      save()
  })
  window.addEventListener('pageshow', offer)
  offer()
  return {
    close,
    observe(heading: HTMLElement | undefined) {
      const previous = current
      current = heading
      if (previous !== current)
        offer()
      window.clearTimeout(pending)
      if (current)
        pending = window.setTimeout(save, 720)
    },
  }
}
