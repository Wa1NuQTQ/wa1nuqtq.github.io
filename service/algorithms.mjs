import { constants } from 'node:fs'
import { access, lstat, mkdir, readFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import process from 'node:process'
import { catalog } from '../src/demos/catalog.ts'
import { DemoError } from './common.mjs'
import { transcode } from './media.mjs'
import { run } from './process.mjs'

// Only named deliverables are reachable from HTTP. In particular, the OneCap
// dataset, API records, fitted parameters and model weights never leave work/.
const extras = {
  onecap: [],
  swiftcap: ['mesh.obj', 'diffuse.png'],
  eyegaze: ['gaze.png', 'eyes.png', 'review.mp4', 'selected.csv'],
}

export function results(project) {
  return [catalog[project].bundle, ...extras[project]]
}

export async function available(config) {
  const requirements = {
    eyegaze: [config.eyePython, join(config.eye, 'EyeGaze.py'), ...['eye_landmarker.onnx', 'eye_visibility.onnx', 'face_landmarker.task', 'flame_face_model.npz', 'mediapipe_landmark_embedding.npz'].map(name => join(config.eye, 'models', name))],
    swiftcap: [
      config.swiftPython,
      join(config.swift, 'src/inference.py'),
      config.checkpoint,
      ...['template_vertices.npy', 'template_faces.npy', 'template_vertex_uv.npy'].map(name => join(config.swift, 'assets/flame', name)),
      join(config.swift, 'ThirdParty/RealDenseFace/weights/realdenseface/vitb.pth'),
      join(config.swift, 'ThirdParty/vggt/model.pt'),
      join(config.swift, 'ThirdParty/OpenDelight/pretrained/opendelight/base_delight_network.pth'),
      join(config.swift, 'ThirdParty/OpenDelight/pretrained/opendelight/unet_enhancer.pth'),
    ],
    onecap: [
      'onecap',
      'baseline/onecap.py',
      'key',
      'runtime/hair/bin/python3.10',
      'runtime/gnm/venv/bin/python',
      'runtime/gnm/gpu_vulkan.py',
      'models/face_landmarker.task',
      'models/gnm/v4_0/gnm_head.npz',
      'models/albedo/gnm.npz',
      'models/hair/checkpoints/safehair_hair20k.pt',
      'models/hair/checkpoints/curl_bank.npz',
      'models/hair/template/inference_template.npz',
      'models/hair/assets/template_lm.npz',
      'models/hair/parser/model.safetensors',
    ].map(name => join(config.one, name)),
  }
  const ready = []
  for (const project of config.enabled) {
    try {
      const paths = requirements[project]
      await access(paths[0], constants.X_OK)
      for (const file of paths.slice(1))
        await access(file, constants.R_OK)
      if (project === 'onecap') {
        for (const python of ['runtime/gnm/venv/bin/python', 'runtime/hair/bin/python3.10'])
          await access(join(config.one, python), constants.X_OK)
      }
      if (project !== 'onecap')
        await access('/usr/bin/zip', constants.X_OK)
      if (project === 'eyegaze') {
        await access('/usr/bin/ffmpeg', constants.X_OK)
        await access('/usr/bin/ffprobe', constants.X_OK)
      }
      ready.push(project)
    }
    catch {
      console.warn(`${catalog[project].name} 未开放，请检查运行环境、权重和项目路径。`)
    }
  }
  return ready
}

// Persist only counts for the owner. Do not copy reference hashes, API
// payloads, generated images or response logs out of the private work folder.
export async function imageReceipts(folder) {
  const path = join(folder, 'work/output/input/records')
  let attempts = 0
  let complete = 0
  for (const name of ['head.json', 'front.json', 'profiles.json']) {
    const body = await readFile(join(path, name), 'utf8').catch(() => null)
    if (body === null)
      continue
    attempts++
    try {
      if (JSON.parse(body).state === 'complete')
        complete++
    }
    catch {
      // An interrupted write is evidence of an attempt, not of a charge.
    }
  }
  return { attempts, complete }
}

function computeEnv(config, folder) {
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    LANG: 'C.UTF-8',
    PYTHONDONTWRITEBYTECODE: '1',
    PYTHONNOUSERSITE: '1',
    HF_HUB_OFFLINE: '1',
    TRANSFORMERS_OFFLINE: '1',
    HF_HUB_DISABLE_TELEMETRY: '1',
    OPENBLAS_NUM_THREADS: '1',
    OMP_NUM_THREADS: '2',
    MKL_NUM_THREADS: '1',
    OPENCV_FOR_THREADS_NUM: '2',
    TMPDIR: folder,
  }
  for (const key of ['CUDA_HOME', 'CUDA_VISIBLE_DEVICES', 'LD_LIBRARY_PATH', 'XDG_CACHE_HOME', 'TORCH_HOME', 'HF_HOME', 'EGL_PLATFORM', 'https_proxy', 'HTTPS_PROXY']) {
    if (process.env[key])
      env[key] = process.env[key]
  }
  if (config.gpu)
    env.CUDA_VISIBLE_DEVICES = config.gpu
  return env
}

async function checkFile(path) {
  const stat = await lstat(path)
  if (!stat.isFile() || stat.size < 8)
    throw new Error('任务没有生成完整的文件。')
}

export async function execute(config, project, folder, signal) {
  const work = join(folder, 'work')
  const output = join(work, 'output')
  const result = join(folder, 'result')
  const env = computeEnv(config, work)
  await mkdir(result, { mode: 0o700 })
  if (project === 'eyegaze') {
    await run(config.eyePython, ['-Bs', 'EyeGaze.py', join(work, 'clip.mp4'), output], { cwd: config.eye, env, signal, seconds: 900 })
    const rows = await readFile(join(output, 'selected.csv'), 'utf8')
    if (!rows.split('\n').slice(1).some(row => /^\d+$/.test(row.split(',')[3])))
      throw new DemoError(422, '没有找到双眼都清晰的有效画面。请正对镜头，改善光线后重试。')
    await transcode(join(output, 'review.mp4'), join(result, 'review.mp4'), null, signal)
    for (const file of ['eyes.png', 'gaze.png', 'selected.csv'])
      await rename(join(output, file), join(result, file))
  }
  else if (project === 'swiftcap') {
    // nvdiffrast's compiled extension links against the host CUDA runtime.
    const cuda = env.CUDA_HOME || '/usr/local/cuda'
    env.LD_LIBRARY_PATH = [env.LD_LIBRARY_PATH, join(cuda, 'lib64')].filter(Boolean).join(':')
    const photos = Array.from({ length: catalog.swiftcap.count }, (_, i) => join(work, `${i}.png`))
    await run(config.swiftPython, ['-Bs', '-m', 'src.inference', ...photos, '--checkpoint', config.checkpoint, '--output', output], { cwd: config.swift, env, signal, seconds: 900 })
    for (const file of ['mesh.obj', 'diffuse.mtl', 'diffuse.png'])
      await rename(join(output, file), join(result, file))
  }
  else if (project === 'onecap' && config.enabled.includes('onecap')) {
    // One photo, no optional profiles. Never retry a failed or interrupted call.
    await run(join(config.one, 'onecap'), ['run', join(work, '0.png'), '-o', output], { cwd: config.one, env, signal, seconds: 3600 })
    await rename(join(output, 'head.glb'), join(result, 'head.glb'))
  }
  else {
    throw new Error('项目未开放。')
  }

  if (project !== 'onecap') {
    const files = project === 'eyegaze' ? extras.eyegaze : [...extras.swiftcap, 'diffuse.mtl']
    for (const file of files)
      await checkFile(join(result, file))
    await run('/usr/bin/zip', ['-0', '-q', '-X', catalog[project].bundle, ...files], { cwd: result, signal, env: { PATH: '/usr/bin:/bin' } })
  }
  await checkFile(join(result, catalog[project].bundle))
}
