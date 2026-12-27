import { setupReading } from './reading'

export function setupContents(toc: HTMLDetailsElement) {
  const article = toc.closest('article')!
  const panel = toc.parentElement!
  const bar = toc.querySelector('summary')!
  const label = toc.querySelector<HTMLElement>('#toc-section')!
  const meter = panel.querySelector<HTMLAnchorElement>('.read')!
  const progress = meter.querySelector('span')!
  const list = toc.querySelector<HTMLElement>('nav')!
  const links = Array.from(list.querySelectorAll('a'))
  const headings = links.map(link => document.getElementById(decodeURIComponent(link.hash.slice(1)))!)
  const chapters = links.map(link => link.closest('li.chapter')!)
  const choices = new Map<Element, boolean>()
  let current = -1
  let frame = 0
  let offset = 0
  let percent = -1
  let sidebar: boolean | undefined
  const reading = setupReading(toc, headings, () => offset - 8, reveal)

  // Without JS each list is readable. An explicit choice takes precedence over automatic opening.
  function expand(chapter: Element, expanded: boolean) {
    const button = chapter.querySelector('button')
    if (button) {
      button.setAttribute('aria-expanded', String(expanded))
      chapter.querySelector('ul')!.hidden = !expanded
    }
  }

  for (const button of list.querySelectorAll('button')) {
    const chapter = button.closest('li.chapter')!
    button.hidden = false
    expand(chapter, false)
    button.onclick = () => {
      const show = button.getAttribute('aria-expanded') !== 'true'
      choices.set(chapter, show)
      expand(chapter, show)
    }
  }

  function reveal() {
    if (!toc.open || current < 0 || panel.querySelector('#toc-search:not([hidden])'))
      return
    const link = links[current].closest('[hidden]') ? chapters[current].querySelector('a')! : links[current]
    const { top, bottom } = link.getBoundingClientRect()
    const bounds = list.getBoundingClientRect()
    // Avoid scrolling the document when bringing the active link into view.
    if (top < bounds.top || bottom > bounds.bottom)
      list.scrollTop += top - bounds.top - list.clientHeight / 3
  }

  // The first screen still has a masthead. Only the menu moves when a
  // landscape viewport or an on-screen keyboard leaves too little space.
  function fit() {
    if (!toc.open)
      return
    const viewport = window.visualViewport
    const top = viewport?.offsetTop ?? 0
    const height = viewport?.height ?? window.innerHeight
    const y = panel.getBoundingClientRect().top
    const room = top + height - y - bar.offsetHeight
    const lift = !sidebar && (room < 200 || height < window.innerHeight * 0.84 || y < top)
    const shift = lift ? top - y : 0
    panel.style.setProperty('--menu-shift', `${shift}px`)
    panel.style.setProperty('--menu-room', `${Math.max(0, Math.floor(room - shift) - 15)}px`)
  }

  function observeReadingPosition() {
    frame = 0
    fit()
    const { top, height } = article.getBoundingClientRect()
    const fraction = Math.max(0, Math.min(1, -top / Math.max(1, height - window.innerHeight)))
    let index = current
    while (index >= 0 && headings[index].getBoundingClientRect().top > offset)
      index--
    while (index + 1 < headings.length && headings[index + 1].getBoundingClientRect().top <= offset)
      index++

    // Several short sections can share the same scroll position at the end.
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
      const target = links.findIndex(link => link.hash === location.hash)
      index = target >= 0 && headings[target].getBoundingClientRect().top >= offset - 9 ? target : links.length - 1
    }

    reading?.observe(headings[index])
    if (Math.floor(fraction * 100) !== percent || current !== index) {
      percent = Math.floor(fraction * 100)
      progress.textContent = `${percent}%`
      meter.hidden = index < 0
      panel.style.setProperty('--read', String(fraction))
    }
    if (index === current)
      return

    const old = chapters[current]
    const chapter = chapters[index]
    if (old !== chapter) {
      if (old) {
        old.classList.remove('current')
        expand(old, choices.get(old) ?? old.contains(document.activeElement))
      }
      if (chapter) {
        chapter.classList.add('current')
        expand(chapter, choices.get(chapter) ?? true)
      }
    }
    links[current]?.removeAttribute('aria-current')
    current = index
    const link = links[current]
    link?.setAttribute('aria-current', 'location')
    label.textContent = link?.dataset.lecture ?? link?.textContent ?? ''
    if (sidebar)
      reveal()
  }

  function update() {
    if (!frame)
      frame = requestAnimationFrame(observeReadingPosition)
  }
  function measure() {
    // Follow the article's actual layout, including text zoom and safe-area insets.
    const docked = getComputedStyle(article).display === 'grid'
    if (sidebar !== docked) {
      sidebar = docked
      toc.open = docked
    }
    offset = Number.parseFloat(getComputedStyle(headings[0]).scrollMarginTop) + 8
    update()
  }
  measure()
  toc.addEventListener('toggle', () => {
    fit()
    reveal()
  })
  panel.addEventListener('click', (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('a') || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return
    if (reading)
      requestAnimationFrame(reading.close)
    if (!sidebar)
      toc.open = false
    // Clicking the current fragment may not fire another scroll event.
    update()
  })
  function dismiss(event: Event) {
    if (!sidebar && event.target instanceof Node && !panel.contains(event.target))
      toc.open = false
  }
  document.addEventListener('pointerdown', dismiss)
  document.addEventListener('focusin', dismiss)
  toc.addEventListener('keydown', (event) => {
    if (!event.defaultPrevented && event.key === 'Escape' && toc.open) {
      toc.open = false
      bar.focus({ preventScroll: true })
    }
  })
  const resize = new ResizeObserver(measure)
  resize.observe(article)
  panel.classList.add('interactive')
  window.addEventListener('hashchange', update)
  window.addEventListener('pageshow', measure)
  window.addEventListener('scroll', update, { passive: true })
  window.visualViewport?.addEventListener('resize', update)
  window.visualViewport?.addEventListener('scroll', update)
}
