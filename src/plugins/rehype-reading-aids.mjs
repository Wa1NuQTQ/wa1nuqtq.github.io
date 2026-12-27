import { toString } from 'mdast-util-to-string'
import { visit } from 'unist-util-visit'

export function rehypeReadingAids() {
  return (tree) => {
    visit(tree, 'element', (node, index, parent) => {
      // Keep the source text and anchor intact when setting the lecture number separately.
      const first = node.children?.[0]
      if (node.tagName === 'h2' && first?.type === 'text') {
        const prefix = first.value.match(/^第\s*\d+\s*讲\s*·\s*/)?.[0]
        if (prefix) {
          first.value = first.value.slice(prefix.length)
          node.children.unshift({
            type: 'element',
            tagName: 'span',
            properties: { className: ['lecture-number'] },
            children: [{ type: 'text', value: prefix }],
          })
        }
      }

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

      // Keep the label attached to Markdown's read-only task checkbox.
      if (node.tagName === 'input' && node.properties.type === 'checkbox' && node.properties.disabled)
        node.properties.ariaLabel ??= toString(parent).trim()

      // Wide diagrams can be panned with the arrow keys, even after zooming.
      if (node.tagName === 'pre' && node.properties.className?.includes('mermaid'))
        node.properties.tabIndex = 0
    })
  }
}
