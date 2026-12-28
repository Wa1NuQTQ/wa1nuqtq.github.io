import type { MarkdownHeading } from 'astro'
import type { CollectionEntry } from 'astro:content'
import { getCollection } from 'astro:content'
import { parse } from 'node-html-parser'

export type Post = CollectionEntry<'posts'>

export function postSlug(post: Post) {
  return post.data.abbrlink || post.id
}

export function lectureCount(post: Post) {
  const headings = post.rendered?.metadata?.headings
  if (!Array.isArray(headings))
    return 0
  return headings.filter(({ depth, text }: MarkdownHeading) => depth === 2 && /^第\s*\d+\s*讲/.test(text)).length
}

export async function getPosts(includeDrafts = import.meta.env.DEV) {
  const posts = await getCollection('posts', ({ data }) => includeDrafts || !data.draft)
  return posts.sort((a, b) => b.data.published.valueOf() - a.data.published.valueOf())
}

export async function getArchive() {
  const posts = await getPosts()
  const pinned = posts.filter(post => post.data.pin).sort((a, b) => b.data.pin - a.data.pin)
  const regular = posts.filter(post => !post.data.pin)
  const years = Map.groupBy(regular, post => post.data.published.getUTCFullYear())
  return { pinned, regular, years }
}

export async function getTags() {
  const tags = new Map<string, Post[]>()
  for (const post of await getPosts()) {
    for (const tag of post.data.tags) {
      const group = tags.get(tag) ?? []
      group.push(post)
      tags.set(tag, group)
    }
  }
  return tags
}

export function getPostDescription(post: Post, limit = 120) {
  if (post.data.description)
    return post.data.description

  const body = parse(post.rendered?.html || post.body || '')
  for (const node of body.querySelectorAll('script, style, pre, h1, h2, h3, .katex, .heading-anchor-link'))
    node.remove()
  const text = body.text.replace(/\s+/g, ' ').trim()
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}
