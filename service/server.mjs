import { constants } from 'node:fs'
import { lstat, mkdir, open, readFile, rm } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { available, execute, results } from './algorithms.mjs'
import { DemoError, hex, privateState, requireThat } from './common.mjs'
import { bearer, html, listen, noBody, send } from './http.mjs'
import { fileSizes, prepareInputs, receive } from './media.mjs'
import { NativeExports } from './native.mjs'
import { Queue } from './queue.mjs'
import { jobPrice, ownQueue, Store, ticketHash } from './store.mjs'

const types = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.mp4': 'video/mp4',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.hdr': 'image/vnd.radiance',
  '.blend': 'application/octet-stream',
  '.fbx': 'application/octet-stream',
  '.obj': 'application/octet-stream',
  '.zip': 'application/zip',
}

async function serveFile(res, path, download, signal, request) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW).catch(() => null)
  requireThat(file, 404, '未找到文件。')
  try {
    const stat = await file.stat()
    signal?.throwIfAborted()
    requireThat(stat.isFile(), 404, '未找到文件。')
    if (download)
      res.setHeader('Content-Disposition', `attachment; filename="${download}"`)
    const size = stat.size
    let start = 0
    let end = size - 1
    // Resumable reads apply only to the hand-picked public downloads.
    const range = request?.headers.range
    if (request)
      res.setHeader('Accept-Ranges', 'bytes')
    if (range) {
      const pair = /^bytes=(\d*)-(\d*)$/.exec(range)
      start = pair?.[1] ? Number(pair[1]) : Math.max(0, size - Number(pair?.[2]))
      if (pair?.[1] && pair[2])
        end = Math.min(end, Number(pair[2]))
      if (!pair || !(start <= end)) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` })
        return res.end()
      }
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
    }
    res.writeHead(range ? 206 : 200, { 'Content-Length': end - start + 1, 'Content-Type': types[extname(path.replace(/\.gz$/, ''))] })
    if (res.req.method === 'HEAD' || !size)
      return res.end()
    await pipeline(file.createReadStream({ autoClose: false, start, end }), res, { signal })
  }
  finally {
    await file.close()
  }
}

// Only versioned, public assets have prebuilt encodings. Range downloads,
// task results and all account responses keep their original representation.
async function asset(req, res, path) {
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  if (/\.(?:css|js|wasm|task|glb|obj|hdr)$/.test(path)) {
    res.setHeader('Vary', 'Accept-Encoding')
    const gzip = req.headers['accept-encoding']?.split(',').some((item) => {
      const [encoding, quality = '1'] = item.trim().toLowerCase().split(/\s*;\s*q=/)
      return encoding === 'gzip' && Number(quality) > 0
    })
    if (gzip && (await lstat(`${path}.gz`).catch(() => null))?.isFile()) {
      if (path.endsWith('.glb'))
        res.setHeader('X-Model-Bytes', (await lstat(path)).size)
      res.setHeader('Content-Encoding', 'gzip')
      return serveFile(res, `${path}.gz`)
    }
  }
  return serveFile(res, path, undefined, undefined, path.endsWith('.mp4') ? req : undefined)
}

// No listing of a directory. Only explicitly published synthetic samples
// can be read, and no task identifier or user-controlled filename is used.
async function publicSamples(folder) {
  const downloads = new Map()
  if (folder) {
    for (const name of ['Juniper', 'Reed', 'Ash']) {
      const file = `OneCap-${name}.glb`
      const path = join(folder, file)
      const stat = await lstat(path).catch(() => null)
      if (stat?.isFile() && stat.size)
        downloads.set(`/samples/${file}`, { file, path, size: stat.size })
    }
  }
  return downloads
}

// Publish only the demo document and its compiled static assets, never the
// checkout, result directories, raw Markdown or an Astro development server.
async function publicPage(config, req, res, native) {
  const path = req.url.split('?', 1)[0]
  if (['/demos', '/demos/', '/onecap', '/onecap/'].includes(path)) {
    res.writeHead(302, { Location: '/' })
    res.end()
  }
  else if (path === '/swiftcap' || path === '/eyegaze') {
    res.writeHead(302, { Location: `${path}/` })
    res.end()
  }
  else if (['/', '/swiftcap/', '/eyegaze/'].includes(path)) {
    const page = await readFile(join(config.dist, path, 'index.html'), 'utf8')
    const sizes = [...config.downloads].map(([key, value]) => `${key}=${value.size}`).join(',')
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()')
    html(res, page.replace('<html ', `<html data-samples="${sizes}" data-workbench="${config.enabled.join(',')}" ${native.ready ? 'data-native="yes" ' : ''}`))
  }
  else if (/^\/_astro\/tracking\.worker-[\w-]+\.html$/.test(path)) {
    // Use only the bundled, versioned module. No code, URLs or camera
    // permissions from the requesting page pass into this document.
    const script = path.replace(/\.html$/, '.js')
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Frame-Options': 'SAMEORIGIN',
      'Content-Security-Policy': 'default-src \'none\'; script-src \'self\' \'wasm-unsafe-eval\'; connect-src \'self\'; frame-ancestors \'self\'; base-uri \'none\'; form-action \'none\'',
    })
    res.end(`<!doctype html><meta charset="utf-8"><script type="module" src="${script}"></script>`)
  }
  else if (path === '/_astro/notices.txt') {
    await serveFile(res, join(config.dist, path))
  }
  else if (config.downloads.has(path)) {
    const { file, path: original } = config.downloads.get(path)
    await serveFile(res, original, file, undefined, req)
  }
  else if (/^\/_astro\/(?:juniper-light\.[\w-]+\.hdr|swift-face\.[\w-]+\.(?:zip|obj)|trial-(?:juniper|reed|ash)\.[\w-]+\.glb|face_landmarker[.-][\w-]+\.task|vision_wasm_module_internal[.-][\w-]+\.wasm)$/.test(path)) {
    await asset(req, res, join(config.dist, path))
  }
  else if (path === '/onecap.svg' || /^\/(?:_astro|fonts|favicon)\/[\w.@-]+\.(?:woff2|css|js|svg|png|webp|mp4)$/.test(path)) {
    if (path.startsWith('/_astro/tracking.worker-'))
      res.setHeader('Content-Security-Policy', 'default-src \'none\'; script-src \'self\' \'wasm-unsafe-eval\'; connect-src \'self\'')
    if (path.startsWith('/_astro/'))
      await asset(req, res, join(config.dist, path))
    else
      await serveFile(res, join(config.dist, path))
  }
  else {
    throw new DemoError(404, '未找到页面。')
  }
}

function routes(config, store, queue, native) {
  // Limit simultaneous decodes and avoid two large uploads for the same code.
  const uploading = new Set()
  const removing = new Set()
  const newClaims = new Map()
  const cookieName = config.origin ? '__Secure-walnut-onecap' : 'walnut-onecap'
  const cookieFlags = `Path=/api/claim; SameSite=Strict; HttpOnly${config.origin ? '; Secure' : ''}`

  async function claim(req, res, ip) {
    await noBody(req)
    const saved = req.headers.cookie?.split(/;\s*/).find(item => item.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1)
    if (req.url === '/api/claim/forget') {
      requireThat(saved && saved === bearer(req), 409, '当前浏览器的使用码已变更，请重新查看。')
      store.verify(saved)
      res.setHeader('Set-Cookie', `${cookieName}=; Max-Age=0; ${cookieFlags}`)
      return send(res, { forgotten: true })
    }
    const available = config.enabled.length > 0 && !queue.control.signal.aborted
    let code = saved
    if (req.url === '/api/claim/current' && !saved)
      return send(res, { code: '', balance: null })
    if (req.url === '/api/claim/use') {
      const key = bearer(req).toUpperCase().replace(/[\s-]/g, '')
      requireThat(/^WC[0-9A-F]{40}$/.test(key), 403, '请粘贴完整使用码。')
      code = `WC-${key.slice(2).match(/.{8}/g).join('-')}`
      requireThat(!saved || saved === code, 409, '请先保存并退出当前使用码。')
    }
    if (!code) {
      requireThat(available, 503, '暂停领取，请稍后重试。')
      const now = Date.now()
      for (const [address, limit] of newClaims) {
        if (limit.until <= now)
          newClaims.delete(address)
      }
      const limit = newClaims.get(ip) || { until: now + 3600000, count: 0 }
      requireThat(limit.count < 5, 429, '领取过于频繁，请使用已保存的码或稍后再试。')
      code = store.claim().code
      limit.count++
      newClaims.set(ip, limit)
    }
    let balance
    try {
      balance = store.verify(code)
      requireThat(balance.project === 'onecap', 403, '请使用通用积分码。')
    }
    catch (error) {
      if (!saved || !(error instanceof DemoError) || error.status !== 403)
        throw error
      res.setHeader('Set-Cookie', `${cookieName}=; Max-Age=0; ${cookieFlags}`)
      throw new DemoError(403, '未找到浏览器保存的码。请粘贴已备份的完整使用码，或再次点击领取。')
    }
    res.setHeader('Set-Cookie', `${cookieName}=${code}; Max-Age=31536000; ${cookieFlags}`)
    send(res, { code, balance: { ...balance, available } })
  }

  async function submit(req, res, code) {
    const project = req.headers['x-project']
    const receipt = ticketHash(req.headers['x-ticket'] || '')
    const existing = store.byReceipt(receipt)
    if (existing) {
      requireThat(existing.code === code.id && existing.project === project, 409, '请重新开始提交。')
      res.setHeader('Connection', 'close')
      return send(res, { ...store.status(existing), id: existing.id })
    }
    requireThat(code.project === 'onecap' || code.project === project, 403, '旧次数码仅限原项目使用。')
    requireThat(config.enabled.includes(project) && !queue.control.signal.aborted, 503, '该项目当前暂停接收任务。')
    requireThat(req.headers['x-consent'] === (project === 'onecap' ? 'authorized,openai-images' : 'authorized'), 400, '请先确认有权使用这份数据，并同意相应处理。')
    const mode = project === 'onecap' ? req.headers['x-mode'] : 'front'
    if (code.project === 'onecap') {
      requireThat(mode && req.headers['x-points'], 409, '计费规则已更新，请刷新页面再提交。')
      requireThat(req.headers['x-points'] === String(jobPrice(project, mode)), 409, '积分报价已变化，请刷新页面重新确认。')
    }
    store.canSubmit(code, mode, project)
    requireThat(!uploading.has(code.id), 409, '这个码正在上传，请勿重复提交。')
    requireThat(uploading.size < 2, 503, '有人正在上传，请稍后重试。')
    const sizes = fileSizes(project, req.headers, mode)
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
      await prepareInputs(project, work, signal, mode)
      signal.throwIfAborted()
      requireThat(!store.byReceipt(receipt), 409, '此任务已提交。')
      store.reserve(id, receipt, code.id, mode, project)
      accepted = true
      queue.kick()
      send(res, { ...store.status(store.byReceipt(receipt)), id }, 202)
    }
    finally {
      uploading.delete(code.id)
      res.off('close', cancel)
      if (!accepted)
        await rm(folder, { recursive: true, force: true })
    }
  }

  return async (req, res, ip) => {
    const path = req.url
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (path === '/api/projects') {
        return send(res, { projects: config.enabled })
      }
      return publicPage(config, req, res, native)
    }
    if (req.method === 'POST' && /^\/api\/claim(?:\/(?:current|use|forget))?$/.test(path))
      return claim(req, res, ip)
    requireThat(req.method === 'POST' && /^\/api\/(?:code|jobs|history|status|remove|files\/[\w.-]+)$/.test(path), 404, '未找到服务。')
    const raw = bearer(req)
    if (path === '/api/jobs')
      return submit(req, res, store.verify(raw))
    await noBody(req)
    if (path === '/api/code') {
      const code = store.verify(raw)
      const enabled = code.project === 'onecap' ? config.enabled.length > 0 : config.enabled.includes(code.project)
      return send(res, { ...code, available: enabled && !queue.control.signal.aborted })
    }

    if (path === '/api/history') {
      const code = store.verify(raw)
      requireThat(code.project === 'onecap', 403, '请使用通用积分码。')
      return send(res, { jobs: store.history(code.id) })
    }

    // Older clients can still retrieve outstanding jobs using their receipt.
    // New clients only keep their code. A job id alone grants no access.
    const job = req.headers['x-job']
      ? store.ownedJob(store.verify(raw).id, req.headers['x-job'])
      : store.byReceipt(ticketHash(raw))
    requireThat(job, 404, '未找到任务，请在「我的任务」中刷新查看。')
    requireThat(!removing.has(job.id), 410, '正在清理结果。')
    const status = store.status(job)
    if (path === '/api/status') {
      if (job.state === 'running')
        Object.assign(status, await queue.progress(job))
      return send(res, status)
    }
    if (path === '/api/remove') {
      requireThat(['done', 'failed'].includes(job.state), 409, '任务结束后才能清理。')
      removing.add(job.id)
      try {
        await native.cancel(job.id)
        await queue.remove(job.id)
      }
      finally {
        removing.delete(job.id)
      }
      return send(res, { removed: true })
    }
    const file = path.slice('/api/files/'.length)
    if (file === 'scene.blend' || file === 'scene.fbx') {
      requireThat(req.headers['x-job'] && job.project === 'onecap' && status.state === 'done', 404, '未找到文件。')
      return native.download(job, file, req.headers['x-outfit'], res, serveFile)
    }
    requireThat(status.state === 'done' && results(job.project).includes(file), 404, '未找到文件。')
    await serveFile(res, join(queue.root, job.id, 'result', file), file)
  }
}

export async function serve(options, runner = execute) {
  const config = { ...options, state: privateState(options.state), downloads: await publicSamples(options.samples) }
  if (runner === execute) {
    await readFile(join(config.dist, 'index.html'), 'utf8').catch(() => {
      throw new DemoError(503, '请先运行 corepack pnpm demo:build 生成独立演示台。')
    })
    config.enabled = await available(config)
  }
  const lock = ownQueue(config.state)
  const store = new Store(config.state)
  const queue = new Queue(config, store, runner)
  const native = new NativeExports(config, queue)
  const close = async () => {
    await Promise.all([queue.stop(), native.cancel()])
    store.close()
    lock.close()
  }
  try {
    await queue.recover()
    await native.prepare()
    const server = await listen(config.port, config.origin, routes(config, store, queue, native))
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
