import { constants } from 'node:fs'
import { mkdir, open, readFile, rm } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { themeConfig } from '../src/config.ts'
import { available, execute, results } from './algorithms.mjs'
import { DemoError, hex, privateState, requireThat } from './common.mjs'
import { bearer, html, listen, noBody, send } from './http.mjs'
import { fileSizes, prepareInputs, receive } from './media.mjs'
import { Queue } from './queue.mjs'
import { ownQueue, Store, ticketHash } from './store.mjs'

const types = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
  '.csv': 'text/csv; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.obj': 'application/octet-stream',
  '.zip': 'application/zip',
}

async function serveFile(res, path, download) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW).catch(() => null)
  requireThat(file, 404, '未找到文件。')
  try {
    const stat = await file.stat()
    requireThat(stat.isFile(), 404, '未找到文件。')
    if (download)
      res.setHeader('Content-Disposition', `attachment; filename="${download}"`)
    res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': types[extname(path)] })
    await pipeline(file.createReadStream({ autoClose: false }), res)
  }
  finally {
    await file.close()
  }
}

// Publish only the demo document and its compiled static assets, never the
// checkout, result directories, raw Markdown or an Astro development server.
async function publicPage(config, req, res) {
  const path = req.url
  if (['/', '/demos'].includes(path)) {
    res.writeHead(302, { Location: '/demos/' })
    res.end()
  }
  else if (path === '/demos/') {
    const page = await readFile(join(config.dist, 'demos/index.html'), 'utf8')
    const built = page.replace('<html ', `<html data-workbench="${config.enabled.join(',')}" `)
      .replace(/(<a\s[^>]*?\bhref=["']?)\/(?!demos\/|\/)/g, `$1${themeConfig.site.url}/`)
    html(res, built)
  }
  else if (/^\/(?:_astro|fonts|favicon)\/[\w.@-]+\.(?:woff2|css|js|svg|png)$/.test(path)) {
    await serveFile(res, join(config.dist, path))
  }
  else {
    throw new DemoError(404, '未找到页面。')
  }
}

function routes(config, store, queue) {
  // Limit simultaneous decodes and avoid two large uploads for the same code.
  const uploading = new Set()

  async function submit(req, res, code) {
    const receipt = ticketHash(req.headers['x-ticket'] || '')
    const existing = store.byReceipt(receipt)
    if (existing) {
      requireThat(existing.code === code.id, 409, '请重新开始提交。')
      res.setHeader('Connection', 'close')
      return send(res, store.status(existing))
    }
    const project = code.project
    requireThat(config.enabled.includes(project) && !queue.control.signal.aborted, 503, '该项目当前暂停接收任务。')
    requireThat(req.headers['x-project'] === project, 403, '使用码和所选项目不一致。')
    requireThat(req.headers['x-consent'] === (project === 'onecap' ? 'authorized,openai-images' : 'authorized'), 400, '请先确认有权使用这份数据，并同意相应处理。')
    store.canSubmit(code)
    requireThat(!uploading.has(code.id), 409, '这个码正在上传，请勿重复提交。')
    requireThat(uploading.size < 2, 503, '有人正在上传，请稍后重试。')
    const sizes = fileSizes(project, req.headers)
    const id = hex(16)
    const folder = join(queue.root, id)
    const work = join(folder, 'work')
    const abort = new AbortController()
    const cancel = () => abort.abort()
    res.once('close', cancel)
    uploading.add(code.id)
    let accepted = false
    try {
      await mkdir(work, { recursive: true, mode: 0o700 })
      await receive(req, sizes, work)
      const signal = AbortSignal.any([queue.control.signal, abort.signal])
      await prepareInputs(project, work, signal)
      signal.throwIfAborted()
      requireThat(!store.byReceipt(receipt), 409, '此任务已提交。')
      store.reserve(id, receipt, code.id)
      accepted = true
      queue.kick()
      send(res, store.status(store.byReceipt(receipt)), 202)
    }
    finally {
      uploading.delete(code.id)
      res.off('close', cancel)
      if (!accepted)
        await rm(folder, { recursive: true, force: true })
    }
  }

  return async (req, res) => {
    const path = req.url
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (path === '/api/projects') {
        // The portfolio can check the temporary link before a visitor uses it.
        // No credentials, job data or uploads cross origins.
        res.setHeader('Access-Control-Allow-Origin', themeConfig.site.url)
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
        return send(res, { projects: config.enabled })
      }
      return publicPage(config, req, res)
    }
    requireThat(req.method === 'POST' && /^\/api\/(?:code|jobs|status|remove|files\/[\w.-]+)$/.test(path), 404, '未找到服务。')
    const raw = bearer(req)
    if (path === '/api/jobs')
      return submit(req, res, store.verify(raw))
    await noBody(req)
    if (path === '/api/code') {
      const code = store.verify(raw)
      return send(res, { ...code, available: config.enabled.includes(code.project) && !queue.control.signal.aborted })
    }

    const job = store.byReceipt(ticketHash(raw))
    requireThat(job, 404, '未找到任务。请检查取件码，刚提交的任务可稍后再查。')
    const status = store.status(job)
    if (path === '/api/status')
      return send(res, status)
    if (path === '/api/remove') {
      requireThat(['done', 'failed'].includes(job.state), 409, '任务结束后才能清理。')
      await queue.remove(job.id)
      return send(res, { removed: true })
    }
    const file = path.slice('/api/files/'.length)
    requireThat(status.state === 'done' && results(job.project).includes(file), 404, '未找到文件。')
    await serveFile(res, join(queue.root, job.id, 'result', file), file)
  }
}

export async function serve(options, runner = execute) {
  const config = { ...options, state: privateState(options.state) }
  if (runner === execute) {
    await readFile(join(config.dist, 'demos/index.html'), 'utf8').catch(() => {
      throw new DemoError(503, '请先运行 corepack pnpm build 生成演示页。')
    })
    config.enabled = await available(config)
  }
  const lock = ownQueue(config.state)
  const store = new Store(config.state)
  const queue = new Queue(config, store, runner)
  const close = async () => {
    await queue.stop()
    store.close()
    lock.close()
  }
  try {
    await queue.recover()
    const server = await listen(config.port, config.origin, routes(config, store, queue))
    // No queued job (including a paid one) should start if the port is taken.
    queue.kick()
    return {
      port: server.address().port,
      projects: config.enabled,
      stop: async () => {
        const drain = new Promise(resolve => server.close(resolve))
        server.closeAllConnections()
        await drain
        await close()
      },
    }
  }
  catch (error) {
    await close()
    throw error
  }
}
