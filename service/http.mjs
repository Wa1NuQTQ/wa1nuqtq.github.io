import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { isIP } from 'node:net'
import { DemoError, requireThat } from './common.mjs'

export function send(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

export function html(res, page) {
  const hashes = Array.from(page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi), ([, source]) => `'sha256-${createHash('sha256').update(source.replace(/\r\n/g, '\n')).digest('base64')}'`)
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': [
      'default-src \'none\'',
      `script-src 'self' ${hashes.join(' ')}`,
      'style-src \'self\' \'unsafe-inline\'',
      'worker-src \'self\'',
      'frame-src \'self\'',
      'connect-src \'self\' blob: data:',
      'img-src \'self\' blob: data:',
      'font-src \'self\' data:',
      'media-src \'self\' blob:',
      'frame-ancestors \'none\'',
      'base-uri \'none\'',
      'form-action \'none\'',
      'object-src \'none\'',
    ].join('; '),
  })
  res.end(page)
}

export function bearer(req) {
  const auth = req.headers.authorization || ''
  requireThat(auth.startsWith('Bearer ') && auth.length <= 128, 401, '请先验证使用码。')
  return auth.slice(7)
}

export async function noBody(req) {
  requireThat(!Number(req.headers['content-length']), 400, '请求格式有误。')
  // Cloudflare may send an empty POST as a chunked stream. Verify actual
  // bytes without buffering the body or closing the socket before the 400.
  if (req.headers['transfer-encoding']) {
    for await (const chunk of req.iterator({ destroyOnReturn: false }))
      requireThat(!chunk.length, 400, '请求格式有误。')
  }
}

function checkSource(req, origin) {
  const host = req.headers.host
  const port = req.socket.localPort
  if (origin) {
    requireThat(`https://${host}` === origin && req.headers['x-forwarded-proto'] === 'https', 403, '请通过指定的 HTTPS 入口访问。')
  }
  else {
    requireThat(host === `127.0.0.1:${port}` || host === `localhost:${port}`, 403, '只允许本机访问。')
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const site = req.headers['sec-fetch-site']
    requireThat(req.headers.origin === (origin || `http://${host}`) && (!site || site === 'same-origin'), 403, '请从原页面操作。')
  }
}

export async function listen(port, origin, handler) {
  const failures = new Map()
  const server = createServer({ headersTimeout: 15000, requestTimeout: 300000, maxHeaderSize: 8192 }, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    const cf = req.headers['cf-connecting-ip']
    const ip = origin && typeof cf === 'string' && isIP(cf) ? cf : req.socket.remoteAddress
    const now = Date.now()
    const entry = failures.get(ip)
    const limit = entry && entry.until > now ? entry : { count: 0, until: now + 60000 }
    try {
      checkSource(req, origin)
      if (req.method === 'POST')
        requireThat(limit.count < 20, 429, '尝试过于频繁，请等一分钟再试。')
      await handler(req, res, ip)
    }
    catch (error) {
      if (res.headersSent || res.destroyed) {
        res.destroy()
        return
      }
      const status = error instanceof DemoError ? error.status : 500
      if (req.method === 'POST' && [400, 401, 403, 404, 413, 415, 422].includes(status)) {
        limit.count++
        if (failures.size >= 10000)
          failures.delete(failures.keys().next().value)
        failures.set(ip, limit)
      }
      if (!req.complete)
        res.setHeader('Connection', 'close')
      send(res, { error: status === 500 ? '服务暂时不可用，请稍后再试。' : error.message }, status)
    }
  })
  server.setTimeout(120000)
  server.maxConnections = 64
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
  return server
}
