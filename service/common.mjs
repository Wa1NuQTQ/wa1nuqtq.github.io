import { createHash, randomBytes } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, realpathSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { projects } from './src/catalog.ts'

export const repo = dirname(dirname(fileURLToPath(import.meta.url)))
export const day = 86400000
export const MiB = 1024 * 1024
export const hex = size => randomBytes(size).toString('hex')
export const digest = value => createHash('sha256').update(value).digest('hex')

// Only these messages may reach a visitor. Never expose command output or local paths.
export class DemoError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function requireThat(condition, status, message) {
  if (!condition)
    throw new DemoError(status, message)
}

export function settings(env = process.env) {
  const root = name => resolve(env[`WALNUT_${name.toUpperCase()}_DIR`] || join(repo, '..', name))
  const conda = name => join(repo, '..', 'anaconda3', 'envs', name, 'bin', 'python')
  const home = join(repo, '..', '.walnut-demos')
  const privatePython = join(home, 'eyegaze', 'bin', 'python')
  const state = env.WALNUT_STATE || home
  const enabled = (env.WALNUT_PROJECTS ?? '').split(',').map(s => s.trim()).filter(Boolean)
  requireThat(enabled.every(id => projects.includes(id)), 400, 'WALNUT_PROJECTS 有未知项目。')
  requireThat(!enabled.includes('onecap') || env.WALNUT_PAID_IMAGES === 'yes', 400, 'OneCap 需要明确设置 WALNUT_PAID_IMAGES=yes 才会发起付费请求。')
  requireThat(isAbsolute(state), 400, 'WALNUT_STATE 需要填写绝对路径。')
  const origin = env.WALNUT_ORIGIN || ''
  if (origin)
    requireThat(/^https:\/\//.test(origin) && new URL(origin).origin === origin, 400, 'WALNUT_ORIGIN 只填 HTTPS 源站地址，不带路径和结尾的斜杠。')
  const gpu = env.WALNUT_GPU || ''
  requireThat(!gpu || /^\d{1,3}$/.test(gpu), 400, 'WALNUT_GPU 填一张显卡的编号。')
  const swift = root('SwiftCap')
  return {
    state,
    enabled,
    origin,
    gpu,
    port: Number(env.WALNUT_PORT || 4323),
    adminPort: Number(env.WALNUT_ADMIN_PORT || 4324),
    eye: root('EyeGaze'),
    eyePython: env.WALNUT_EYEGAZE_PYTHON || (existsSync(privatePython) ? privatePython : conda('eyegaze')),
    swift,
    swiftPython: env.WALNUT_SWIFTCAP_PYTHON || conda('SwiftCap'),
    checkpoint: env.WALNUT_CHECKPOINT || join(swift, 'checkpoints', 'train.pt'),
    one: root('OneCap'),
    blenderPython: env.WALNUT_BLENDER_PYTHON || join(home, 'blender', 'bin', 'python'),
    samples: env.WALNUT_SAMPLES ? resolve(env.WALNUT_SAMPLES) : join(home, 'onecap-samples'),
    dist: env.WALNUT_DIST ? resolve(env.WALNUT_DIST) : join(repo, 'service', 'dist'),
  }
}

// Refuse accidental use of the checkout, a shared folder, or a symlink into public/.
export function privateState(path) {
  const outside = dir => dir !== repo && !dir.startsWith(repo + sep)
  requireThat(outside(resolve(path)), 400, '请把任务目录放在网站仓库之外。')
  if (!existsSync(path))
    mkdirSync(path, { mode: 0o700, recursive: true })
  const state = realpathSync(path)
  const stat = lstatSync(path)
  requireThat(outside(state) && stat.isDirectory() && stat.uid === process.getuid() && !(stat.mode & 0o077), 400, '任务目录必须是仓库外、仅当前用户可读写的独立目录。')
  return state
}
