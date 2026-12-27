import mdxRenderer from '@astrojs/mdx/server.js'
import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { render } from 'astro:content'
import { Feed } from 'feed'
import { parse } from 'node-html-parser'
import sanitizeHtml from 'sanitize-html'
import { base, themeConfig } from '@/config'
import { getPostDescription, getPosts, postSlug } from '@/utils/content'

const { title, description, url, author } = themeConfig.site

// Feed readers don't run the site's JavaScript or load its styles.
function renderFeedContent(html: string, postUrl: string) {
  const body = parse(html)
  // KaTeX emits both MathML and a visual copy. Only the MathML stands alone.
  for (const node of body.querySelectorAll('.katex-html, math annotation, .heading-anchor-link, .code-copy-button'))
    node.remove()

  let sectionUrl = postUrl
  for (const node of body.querySelectorAll('h2[id], h3[id], h4[id], pre.mermaid')) {
    if (node.tagName === 'PRE')
      node.replaceWith(`<p><a href="${sectionUrl}">在原文查看流程图</a></p>`)
    else
      sectionUrl = new URL(`#${node.id}`, postUrl).href
  }

  for (const node of body.querySelectorAll('img[src], a[href]')) {
    const attribute = node.tagName === 'IMG' ? 'src' : 'href'
    node.setAttribute(attribute, new URL(node.getAttribute(attribute)!, postUrl).href)
  }

  return sanitizeHtml(body.toString(), {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      'img',
      'details',
      'summary',
      'math',
      'mrow',
      'mi',
      'mo',
      'mn',
      'mtext',
      'mspace',
      'msqrt',
      'mroot',
      'mfrac',
      'msub',
      'msup',
      'msubsup',
      'munder',
      'mover',
      'munderover',
      'mtable',
      'mtr',
      'mtd',
      'mstyle',
    ],
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      math: ['xmlns', 'display'],
      mi: ['mathvariant'],
      mo: ['stretchy', 'fence', 'separator', 'lspace', 'rspace'],
      mspace: ['width'],
      mtable: ['rowspacing', 'columnspacing', 'columnalign'],
      mstyle: ['scriptlevel', 'displaystyle'],
      mover: ['accent'],
    },
  })
}

export async function feedResponse(format: 'rss' | 'atom') {
  const site = `${url}${base}/`
  const owner = { name: author, link: site }
  const feed = new Feed({
    title,
    description,
    id: site,
    link: site,
    language: 'zh',
    copyright: `Copyright © ${new Date().getFullYear()} ${author}`,
    generator: 'Astro',
    feedLinks: { rss: `${site}rss.xml`, atom: `${site}atom.xml` },
    author: owner,
  })

  // Feeds always describe the public site, including in development.
  const posts = await getPosts(false)
  const container = await AstroContainer.create()
  container.addServerRenderer({ renderer: mdxRenderer })
  for (const post of posts.slice(0, 25)) {
    const link = new URL(`posts/${postSlug(post)}/`, site).href
    const { Content } = await render(post)
    feed.addItem({
      title: post.data.title,
      id: link,
      link,
      description: getPostDescription(post, 70),
      content: renderFeedContent(await container.renderToString(Content), link),
      author: [owner],
      published: post.data.published,
      date: post.data.updated || post.data.published,
    })
  }

  const xml = format === 'rss' ? feed.rss2() : feed.atom1()
  const styled = xml.replace('?>', `?>
<?xml-stylesheet href="${base}/feeds/${format}-style.xsl" type="text/xsl"?>`)
  return new Response(styled, {
    headers: { 'Content-Type': `application/${format}+xml; charset=utf-8` },
  })
}
