import { constants, createWriteStream, openAsBlob } from 'node:fs'
import { access, copyFile, lstat, mkdtemp, readdir, rm } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { DemoError, repo, requireThat } from './common.mjs'
import { run } from './process.mjs'
import { assemble } from './src/assemble.ts'
import { body } from './src/body.ts'
import { collar, inspectHead } from './src/model.ts'

const converter = join(repo, 'service', 'blender_export.py')
const readyInterpreters = new Set()
const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const cleanup = path => rm(path, { recursive: true, force: true, maxRetries: 2 })

function outfit(header) {
  const invalid = '模型选项有误，请重新选择。'
  let data
  try {
    data = JSON.parse(header)
  }
  catch {
    throw new DemoError(400, invalid)
  }
  requireThat(typeof data?.hair === 'boolean'
    && (data.hairColor === undefined || color(data.hairColor))
    && (data.lightHair === undefined || typeof data.lightHair === 'boolean')
    && Object.keys(data).every(key => ['hair', 'body', 'hairColor', 'lightHair'].includes(key)), 400, invalid)
  const form = data.body
  if (form !== null) {
    requireThat(Number.isInteger(form?.height) && form.height >= 150 && form.height <= 195
      && Number.isFinite(form.build) && form.build >= -1 && form.build <= 1
      && color(form.color) && (form.handColor === undefined || color(form.handColor))
      && Object.keys(form).every(key => ['height', 'build', 'color', 'handColor'].includes(key)), 400, invalid)
  }
  return data
}

// Rebuild the selected outfit from the job's original head. Never accept a
// client-supplied GLB, path, Blender project or command-line argument.
async function scene(source, { hair, body: form, ...style }) {
  requireThat((await lstat(source)).isFile(), 404, '未找到模型。')
  const glb = await openAsBlob(source)
  const { positions } = await inspectHead(glb)
  if (!form)
    return assemble(glb, null, [0, 0, 0], 1, hair, undefined, style)
  const { offset, scale, skin } = collar(positions, form.height)
  return assemble(glb, body(form), offset, scale, hair, skin, style)
}

function python(executable, args, cwd, signal) {
  const env = {
    HOME: cwd,
    TMPDIR: cwd,
    PATH: '/usr/bin:/bin',
    LANG: 'C.UTF-8',
    CUDA_VISIBLE_DEVICES: '',
    OPENBLAS_NUM_THREADS: '1',
    OMP_NUM_THREADS: '2',
  }
  return run(executable, ['-I', '-B', ...args], { cwd, env, signal, seconds: 90 })
}

export class NativeExports {
  constructor(config, queue) {
    this.config = config
    this.queue = queue
    this.active = new Set()
    this.ready = false
  }

  async prepare() {
    // The queue lock is held. Only interrupted exports can remain here.
    const { state, blenderPython } = this.config
    for (const item of await readdir(state, { withFileTypes: true })) {
      const { name } = item
      if (item.isDirectory() && /^onecap-render-[a-zA-Z0-9]{6}$/.test(name))
        await cleanup(join(state, name))
    }
    if (!blenderPython || !isAbsolute(blenderPython))
      return
    if (readyInterpreters.has(blenderPython)) {
      this.ready = true
      return
    }
    const cwd = await mkdtemp(join(state, 'onecap-render-'))
    try {
      await access(converter, constants.R_OK)
      // The path hook in blender_export.py depends on this exact FBX exporter.
      const probe = 'import bpy, sys; from io_scene_fbx.export_fbx_bin import _gen_vid_path; sys.exit(bpy.app.version != (4, 5, 3))'
      await python(blenderPython, ['-c', probe], cwd, AbortSignal.timeout(15000))
      readyInterpreters.add(blenderPython)
      this.ready = true
    }
    catch {
      console.warn('Blender 环境不可用，已关闭工程与 FBX 导出。')
    }
    finally {
      await cleanup(cwd)
    }
  }

  async cancel(id) {
    const pending = []
    for (const task of this.active) {
      if (!id || task.id === id) {
        task.controller.abort()
        pending.push(task.done.promise)
      }
    }
    await Promise.all(pending)
  }

  async download(job, file, header, res, serveFile) {
    requireThat(this.ready, 503, '暂时无法转换，请先下载 GLB。')
    const options = outfit(header)
    if (file === 'scene.fbx')
      options.hair = false
    // Limit RAM used by dense hair meshes. A subsequent format can be
    // rendered while the previous one finishes streaming or cleaning up.
    requireThat(this.active.size < 3 && [...this.active].every(t => t.sending), 429, '正在转换其他模型，请稍后重试。')
    const task = { id: job.id, controller: new AbortController(), done: Promise.withResolvers(), sending: false }
    const signal = AbortSignal.any([task.controller.signal, this.queue.control.signal])
    const abort = () => task.controller.abort()
    const timer = setTimeout(abort, Math.max(0, job.expires - Date.now()))
    this.active.add(task)
    res.once('close', abort)
    let cwd
    try {
      requireThat(!res.destroyed, 400, '已断开连接。')
      cwd = await mkdtemp(join(this.config.state, 'onecap-render-'))
      const input = join(cwd, 'model.glb')
      const output = join(cwd, file)
      const result = join(this.queue.root, job.id, 'result')
      const model = await scene(join(result, 'head.glb'), options)
      await pipeline(model.stream(), createWriteStream(input, { flags: 'wx', mode: 0o600 }), { signal })
      if (file === 'scene.blend') {
        // Never use a client-supplied path. Older heads without a panorama
        // can still use the portrait lighting in the Blender project.
        const hdr = join(result, 'head.hdr')
        const info = await lstat(hdr).catch((error) => {
          if (error.code !== 'ENOENT')
            throw error
        })
        if (info?.isFile() && info.size > 0 && info.size <= 16 * 1024 * 1024)
          await copyFile(hdr, join(cwd, 'model.hdr'))
      }
      await python(this.config.blenderPython, [converter, input, output], cwd, signal)
      signal.throwIfAborted()
      this.queue.store.status(this.queue.store.ownedJob(job.code, job.id))
      task.sending = true
      await serveFile(res, output, file, signal)
    }
    catch (error) {
      if (error instanceof DemoError)
        throw error
      if (signal.aborted)
        throw new DemoError(410, '导出已取消或结果已到期。')
      throw new DemoError(503, '模型转换失败，请重试或下载 GLB。')
    }
    finally {
      clearTimeout(timer)
      res.off('close', abort)
      try {
        if (cwd)
          await cleanup(cwd)
      }
      finally {
        this.active.delete(task)
        task.done.resolve()
      }
    }
  }
}
