import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { hex } from '../common.mjs'
import { serve } from '../server.mjs'
import { readGLB } from '../src/assemble.ts'
import { Store, ticketHash } from '../store.mjs'

function head() {
  const names = ['Skin', 'Hair']
  const positions = Float32Array.of(0, 0.415, 0, -0.08, 0.16, -0.03, 0.08, 0.16, 0.07)
  const data = JSON.stringify({
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes: names.map((name, mesh) => ({ name, mesh })),
    meshes: names.map(name => ({ name, primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] })),
    accessors: [{ componentType: 5126, count: 3, type: 'VEC3', bufferView: 0 }, { componentType: 5125, count: 3, type: 'SCALAR', bufferView: 1 }],
    materials: [{ name: 'skin' }],
    images: [{ bufferView: 2 }],
    buffers: [{ byteLength: 52 }],
    bufferViews: [{ byteLength: 36 }, { byteOffset: 36, byteLength: 12 }, { byteOffset: 48, byteLength: 4 }],
  })
  const length = Math.ceil(data.length / 4) * 4
  return new Blob([
    new Uint32Array([0x46546C67, 2, 28 + length + 52, length, 0x4E4F534A]),
    data.padEnd(length),
    new Uint32Array([52, 0x004E4942]),
    positions,
    new Uint32Array([0, 1, 2, 0]),
  ]).bytes()
}

// A stand-in interpreter returns the exact scene it was handed. No Blender,
// external API or production job data is needed for HTTP tests.
async function fixture(t, render = 'cp "$4" "$5"') {
  const state = await mkdtemp(join(tmpdir(), 'walnut-native-'))
  const blenderPython = join(state, 'python')
  await writeFile(blenderPython, `#!/bin/sh
set -eu
test "$HOME" = "$PWD"
test "$TMPDIR" = "$PWD"
test "$1" = -I
test "$2" = -B
if [ "$3" = -c ]; then exit 0; fi
test "$(basename "$3")" = blender_export.py
test "$4" = "$PWD/model.glb"
${render}
`, { mode: 0o700 })
  await writeFile(join(state, 'index.html'), '<html lang="zh-CN"></html>')
  const stale = join(state, 'onecap-render-aBc123')
  await mkdir(stale)
  const app = await serve({ state, dist: state, port: 0, enabled: ['onecap'], blenderPython }, async () => assert.fail('导出不得启动模型'))
  const store = new Store(state)
  t.after(async () => {
    await app.stop()
    store.close()
    await rm(state, { recursive: true, force: true })
  })
  const token = store.issue('onecap', 100)
  const id = hex(16)
  store.reserve(id, ticketHash(hex(24)), token.id)
  store.next()
  store.settle(id)
  const result = join(state, 'jobs', id, 'result')
  await mkdir(result, { recursive: true, mode: 0o700 })
  await writeFile(join(result, 'head.glb'), await head())

  const origin = `http://127.0.0.1:${app.port}`
  const options = { hair: true, body: null }
  const post = (path, outfit = options, headers, body, signal) => fetch(origin + path, {
    method: 'POST',
    headers: { origin, 'Authorization': `Bearer ${token.code}`, 'X-Job': id, 'X-Outfit': JSON.stringify(outfit), ...headers },
    body,
    signal,
  })
  const temps = async () => (await readdir(state)).filter(s => s.startsWith('onecap-render-'))
  assert.deepEqual(await temps(), [])
  return { state, result, origin, store, token, id, post, temps }
}

const blend = '/api/files/scene.blend'
const fbx = '/api/files/scene.fbx'

test('只转换本人已完成的任务，保留 Blender 发丝，FBX 去发并按原选项装配全身，不额外扣分', async (t) => {
  const { origin, store, token, post, result } = await fixture(t)
  assert.match(await (await fetch(origin)).text(), /data-native="yes"/)
  const before = store.balance(token.id)
  const project = await post(blend)
  assert.equal(project.status, 200)
  assert.equal(project.headers.get('content-disposition'), 'attachment; filename="scene.blend"')
  assert.equal(project.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await project.bytes(), await head())
  const response = await post(fbx, { hair: true, body: { height: 172, build: 0.5, color: '#00ff00', handColor: '#ff0000' } })
  assert.equal(response.status, 200)
  const { json } = await readGLB(await response.blob())
  assert(!json.meshes.some(m => m.name === 'Hair'))
  assert(json.nodes.some(n => n.name === 'Body'))
  assert.deepEqual(json.materials.find(m => m.name === 'Jacket').pbrMetallicRoughness.baseColorFactor, [0, 1, 0, 1])
  assert.deepEqual(json.materials.find(m => m.name === 'Hands').pbrMetallicRoughness.baseColorFactor, [1, 0, 0, 1])
  assert.deepEqual(await readdir(result), ['head.glb'])
  assert.deepEqual(store.balance(token.id), before)
})

test('Blender 可取本任务的 HDR，FBX 不接收环境光，两个导出都不保留中间文件', async (t) => {
  const { result, post, temps } = await fixture(t, `
if [ "$5" = "$PWD/scene.blend" ]; then
  cp "$PWD/model.hdr" "$5"
else
  test ! -e "$PWD/model.hdr"
  cp "$4" "$5"
fi`)
  await writeFile(join(result, 'head.hdr'), 'test panorama from this job')
  const project = await post(blend)
  assert.equal(project.status, 200)
  assert.equal(await project.text(), 'test panorama from this job')
  const game = await post(fbx)
  assert.equal(game.status, 200)
  await game.arrayBuffer()
  for (let i = 0; i < 100 && (await temps()).length; i++)
    await delay(20)
  assert.deepEqual((await readdir(result)).sort(), ['head.glb', 'head.hdr'])
  assert.deepEqual(await temps(), [])
})

test('拒绝任意模型上传、跨账号、无效服装参数和过期任务', async (t) => {
  const { store, post, id, temps } = await fixture(t)
  const other = store.issue('onecap', 100)
  assert.equal((await post(blend, undefined, { Authorization: `Bearer ${other.code}` })).status, 404)
  assert.equal((await post(blend, undefined, {}, 'not a server-side GLB')).status, 400)
  assert.equal((await post('/api/files/anything.fbx')).status, 404)
  const form = { height: 150, build: 0, color: '#304080' }
  const invalid = [{ height: 196 }, { build: -1.1 }, { color: 'red' }, { handColor: 'bad' }, { extra: 0 }]
  const badForms = invalid.map(x => ({ hair: true, body: { ...form, ...x } }))
  const invalidHair = [{ hairColor: 'red' }, { hairColor: '#55555555' }, { lightHair: 1 }].map(style => ({ hair: true, body: null, ...style }))
  for (const options of [null, {}, { hair: 1, body: null }, { hair: false, body: null, path: '/tmp' }, ...invalidHair, ...badForms]) {
    assert.equal((await post(fbx, options)).status, 400)
  }
  assert.equal((await post(blend, undefined, { 'X-Outfit': 'oops' })).status, 400)
  store.db.prepare('UPDATE jobs SET expires=? WHERE id=?').run(Date.now() - 1, id)
  assert.equal((await post(fbx)).status, 410)
  assert.deepEqual(await temps(), [])
})

test('转换中限制并发，删除任务会终止子进程并清理导出文件', async (t) => {
  const { state, post, temps } = await fixture(t, 'touch ../started; sleep 20')
  const first = post(blend)
  for (let i = 0; i < 100 && !(await readdir(state)).includes('started'); i++)
    await delay(20)
  assert((await readdir(state)).includes('started'))
  assert.equal((await post(fbx)).status, 429)
  assert.equal((await post('/api/remove')).status, 200)
  assert.equal((await first).status, 410)
  assert.deepEqual(await temps(), [])
  assert.equal((await post(blend)).status, 410)
})

test('转换器失败时仍可获取 GLB，且不会返回工作目录或内部日志', async (t) => {
  const { post, temps } = await fixture(t, 'echo "$HOME" private-log >&2; exit 1')
  const failed = await post(blend)
  assert.equal(failed.status, 503)
  assert.doesNotMatch(await failed.text(), /onecap-render-|private-log/)
  assert.deepEqual(await temps(), [])
  assert.deepEqual(await (await post('/api/files/head.glb')).bytes(), await head())
})

test('浏览器停止下载后终止转换和清理临时文件', async (t) => {
  const { state, post, temps } = await fixture(t, 'touch ../started; sleep 20')
  const controller = new AbortController()
  const result = post(blend, undefined, undefined, undefined, controller.signal)
  for (let i = 0; i < 100 && !(await readdir(state)).includes('started'); i++)
    await delay(20)
  assert((await readdir(state)).includes('started'))
  controller.abort()
  await assert.rejects(result, { name: 'AbortError' })
  for (let i = 0; i < 100 && (await temps()).length; i++)
    await delay(20)
  assert.deepEqual(await temps(), [])
})
