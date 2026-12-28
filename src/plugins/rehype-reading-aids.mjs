import { toString } from 'mdast-util-to-string'
import { visit } from 'unist-util-visit'

export function rehypeReadingAids() {
  return (tree) => {
    // A project can open with a row of ordinary paper and repository links.
    const lead = tree.children.find(node => node.type === 'element')
    if (lead?.tagName === 'p') {
      const links = lead.children.filter(node => node.type !== 'text' || node.value.trim())
      if (links.every(node => node.tagName === 'a') && links.some(node => node.properties.href.startsWith('https://github.com/'))) {
        lead.tagName = 'nav'
        lead.properties = { className: ['project-resource-links', 'no-heti'], ariaLabel: '项目资源' }
      }
    }

    // Keep the h2, its fragment and the original Markdown links in reading order.
    // The course notes place the slide links in a paragraph just after each title.
    for (const [i, title] of tree.children.entries()) {
      if (title.tagName !== 'h2' || title.children[0]?.type !== 'text')
        continue
      const prefix = title.children[0].value.match(/^(第\s*\d+\s*讲)(\s*·\s*)/)
      if (!prefix)
        continue
      const next = tree.children[i + 1]?.type === 'text' ? i + 2 : i + 1
      const links = tree.children[next]
      if (links?.tagName !== 'p' || !/^官方(?:课件|录像)/.test(toString(links)))
        continue

      title.children[0].value = title.children[0].value.slice(prefix[0].length)
      const anchor = title.children.at(-1).properties?.className?.includes('heading-anchor-link') ? title.children.pop() : null
      const number = {
        type: 'element',
        tagName: 'span',
        properties: { className: ['lecture-number'] },
        children: [
          { type: 'text', value: prefix[1] },
          { type: 'element', tagName: 'span', properties: { hidden: true }, children: [{ type: 'text', value: prefix[2] }] },
        ],
      }
      const topic = { type: 'element', tagName: 'span', properties: { className: ['lecture-topic'] }, children: title.children }
      title.children = anchor ? [number, topic, anchor] : [number, topic]
      tree.children.splice(i, next - i + 1, {
        type: 'element',
        tagName: 'hgroup',
        properties: { className: ['lecture'] },
        children: [title, links],
      })
    }

    visit(tree, 'element', (node, index, parent) => {
      // The table keeps its native layout, including column headers, inside a narrow screen.
      if (node.tagName === 'table') {
        parent.children[index] = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['table-scroll'] },
          children: [node],
        }
      }

      // An empty corner in a matrix doesn't name a column.
      if (node.tagName === 'th' && !toString(node).trim())
        node.tagName = 'td'

      // Keep very short column names together without markup in Markdown tables.
      if (node.tagName === 'th' && toString(node).trim().length <= 3)
        node.properties.className = ['nowrap']

      // Keep the label attached to Markdown's read-only task checkbox.
      if (node.tagName === 'input' && node.properties.type === 'checkbox' && node.properties.disabled)
        node.properties.ariaLabel ??= toString(parent).trim()

      // Wide diagrams can be panned with the arrow keys, even after zooming.
      if (node.tagName === 'pre' && node.properties.className?.includes('mermaid'))
        node.properties.tabIndex = 0
    })
  }
}
