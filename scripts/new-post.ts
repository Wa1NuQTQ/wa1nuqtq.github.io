import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve, sep } from 'node:path'
import process from 'node:process'

const slug = process.argv[2] || 'new-post'
const root = resolve('src/content/posts')
const path = resolve(root, /\.mdx?$/i.test(slug) ? slug : `${slug}.md`)
if (!path.startsWith(root + sep))
  throw new Error('请在文章目录内创建文件')

const title = basename(path).replace(/\.mdx?$/i, '')
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
const draft = readFileSync('templates/post.md', 'utf8')
  .replace('{{date}}', today)
  .replace('{{title}}', () => JSON.stringify(title))

mkdirSync(dirname(path), { recursive: true })

try {
  writeFileSync(path, draft, { flag: 'wx' })
  console.log(`已创建草稿 ${path}`)
}
catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
    throw error
  console.error(`文章已存在，已保留原文件 ${path}`)
  process.exitCode = 1
}
