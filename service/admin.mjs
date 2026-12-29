import { Buffer } from 'node:buffer'
import { timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { hex, privateState, requireThat } from './common.mjs'
import { bearer, html, listen, send } from './http.mjs'
import { pricing } from './src/pricing.ts'
import { Store } from './store.mjs'

async function action(req) {
  requireThat(req.headers['content-type'] === 'application/json', 415, '需要 JSON。')
  let body = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    body += chunk
    requireThat(body.length <= 1024, 413, '请求过长。')
  }
  try {
    return JSON.parse(body)
  }
  catch {
    requireThat(false, 400, '请求格式不正确。')
  }
}

// Separate server and separate origin. This listener is never attached to the
// tunnel. A new process invalidates the previous, locally printed login link.
export async function admin(config) {
  const token = hex(24)
  const origin = config.origin
  const store = new Store(privateState(config.state))
  const server = await listen(config.adminPort, '', async (req, res) => {
    if (req.method === 'GET') {
      const types = { '/': 'text/html', '/admin.css': 'text/css', '/admin.js': 'text/javascript' }
      requireThat(Object.hasOwn(types, req.url), 404, '未找到页面。')
      const path = req.url === '/' ? 'index.html' : req.url.slice(1)
      const contents = await readFile(new URL(`./admin/${path}`, import.meta.url), 'utf8')
      if (path === 'index.html')
        return html(res, contents)
      res.writeHead(200, { 'Content-Type': `${types[req.url]}; charset=utf-8` })
      return res.end(contents)
    }
    requireThat(req.url === '/codes' && req.method === 'POST', 404, '未找到服务。')
    const presented = Buffer.from(bearer(req))
    requireThat(presented.length === token.length && timingSafeEqual(presented, Buffer.from(token)), 401, '管理链接已失效。请使用终端中最新的完整链接。')
    const input = await action(req)
    requireThat(input && typeof input === 'object', 400, '请求格式不正确。')
    if (input.action === 'activity')
      return send(res, { events: store.activity(input.id) })
    let issued
    if (input.action === 'issue') {
      requireThat(input.project === 'onecap', 400, '请使用通用积分码。')
      issued = store.issue(input.project, input.count, input.days, input.label)
    }
    else if (input.action === 'recharge') {
      requireThat(config.enabled?.length, 409, '当前未开放充值。')
      store.recharge(input)
    }
    else if (input.action !== 'list') {
      store.edit(input.id, input.action, input.value, input.expected)
    }
    send(res, { codes: store.list(), refs: store.references(), issued, pricing, enabled: config.enabled, origin })
  })
  return {
    url: `http://127.0.0.1:${server.address().port}/#${token}`,
    async stop() {
      await new Promise(resolve => server.close(resolve))
      store.close()
    },
  }
}
