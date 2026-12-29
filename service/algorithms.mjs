import { constants } from 'node:fs'
import { access, lstat, mkdir, readFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import process from 'node:process'
import sharp from 'sharp'
import { DemoError, repo } from './common.mjs'
import { checkGaze } from './media.mjs'
import { run } from './process.mjs'
import { catalog } from './src/catalog.ts'

// Only named deliverables are reachable from HTTP. In particular, the OneCap
// dataset, API records, fitted parameters and model weights never leave work/.
const extras = {
  onecap: ['head.hdr'],
  swiftcap: ['mesh.obj', 'diffuse.png'],
  eyegaze: [],
}

export function results(project) {
  return [catalog[project].bundle, ...extras[project]]
}

export async function available(config) {
  const requirements = {
    eyegaze: [config.eyePython, join(config.eye, 'src/reconstruction.py'), join(config.eye, 'review/output.py'), ...['eye_landmarker.onnx', 'eye_visibility.onnx', 'face_landmarker.task', 'flame_face_model.npz', 'mediapipe_landmark_embedding.npz'].map(name => join(config.eye, 'models', name))],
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
      if (project === 'swiftcap')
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
  for (const name of ['head.json', 'head_left.json', 'head_right.json', 'front.json', 'profiles.json', 'profile_left.json', 'profile_right.json']) {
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

function onecapInputs(work, mode) {
  // Separate files always arrive front first, then the selected sides in order.
  const second = join(work, '1.png')
  const flags = {
    'front': [],
    'front-left': ['--left', second],
    'front-right': ['--right', second],
    'front-left-right': ['--left', second, '--right', join(work, '2.png')],
    'sheet-left-front-right': ['--triptych', 'left-front-right'],
    'sheet-front-left-right': ['--triptych', 'front-left-right'],
  }
  if (!Object.hasOwn(flags, mode))
    throw new DemoError(400, '请选择有效的照片组合。')
  return [join(work, '0.png'), ...flags[mode]]
}

// Match only OneCap's own stage markers. Never expose output from its tools.
const milestones = [
  ['Same-view head completion', 'references'],
  ['1/3  Head geometry', 'geometry'],
  ['1/3  Head, eyes, lids and cameras', 'geometry'],
  ['2/3  Skin and lighting', 'material'],
  ['2/3  Skin, cornea, iris and environment', 'material'],
  ['3/3  Eyes, lids, lashes and hair', 'hair'],
  ['3/3  Brows, lashes, beard, tearline and export', 'hair'],
]

// A geometry-only training checkpoint can run successfully but write a
// constant 50% gray UV atlas. Never bill for an empty texture or invalid mesh.
export async function checkFace(output) {
  const obj = await readFile(join(output, 'mesh.obj'), 'utf8')
  const vertices = obj.match(/^v .+$/gm)
  if (!vertices?.length || vertices.some(v => !v.slice(2).split(/\s+/).every(n => Number.isFinite(Number(n))))
    || !/^vt /m.test(obj) || !/^f /m.test(obj)) {
    throw new DemoError(422, '网格不完整，请换一组照片。')
  }
  const pixels = await sharp(join(output, 'diffuse.png')).removeAlpha().raw().toBuffer()
  const levels = new Set()
  for (let i = 0; i < pixels.length && levels.size < 8; i += 83)
    levels.add(pixels[i])
  if (levels.size < 8)
    throw new DemoError(422, '没有生成有效贴图，请联系我核对。')
}

export async function execute(config, project, folder, signal, mode = 'front', report) {
  const work = join(folder, 'work')
  const output = join(work, 'output')
  const result = join(folder, 'result')
  const env = computeEnv(config, work)
  await mkdir(result, { mode: 0o700 })
  const progress = (stage) => {
    try {
      report?.(stage)
    }
    catch {
      console.warn('进度更新失败，任务继续执行。')
    }
  }
  const local = async (python, cwd, args, phases) => {
    let last = -1
    const onLine = (line) => {
      const index = phases.findIndex(phase => line === `walnut:${phase}`)
      if (index > last) {
        last = index
        progress(phases[index])
      }
    }
    await run(python, ['-Bs', join(repo, 'service/inference.py'), project, ...args], { cwd, env, signal, seconds: 900, onLine })
    progress('export')
  }
  if (project === 'eyegaze') {
    const gaze = join(result, catalog.eyegaze.bundle)
    try {
      await local(config.eyePython, config.eye, [join(work, 'clip.mp4'), gaze], ['tracking', 'eyes', 'pose', 'angles', 'drawing'])
    }
    catch (error) {
      if (/No visible gaze/.test(error.diagnostic))
        throw new DemoError(422, '没有检测到视线，请换一段双眼清晰可见的视频。')
      throw error
    }
    await checkGaze(join(work, 'clip.mp4'), gaze, signal)
  }
  else if (project === 'swiftcap') {
    // nvdiffrast's compiled extension links against the host CUDA runtime.
    const cuda = env.CUDA_HOME || '/usr/local/cuda'
    env.LD_LIBRARY_PATH = [env.LD_LIBRARY_PATH, join(cuda, 'lib64')].filter(Boolean).join(':')
    const photos = Array.from({ length: catalog.swiftcap.count }, (_, i) => join(work, `${i}.png`))
    try {
      await local(config.swiftPython, config.swift, [config.checkpoint, output, ...photos], ['crops', 'views', 'mesh', 'texture'])
    }
    catch (error) {
      if (/No face detected|Empty face mask/.test(error.diagnostic))
        throw new DemoError(422, '有照片未识别到人脸，请检查侧脸角度和遮挡。')
      throw error
    }
    await checkFace(output)
    for (const file of ['mesh.obj', 'diffuse.mtl', 'diffuse.png'])
      await rename(join(output, file), join(result, file))
  }
  else if (project === 'onecap' && config.enabled.includes('onecap')) {
    let last = -1
    const onLine = (line) => {
      const index = milestones.findIndex(([marker]) => marker === line)
      if (index > last) {
        last = index
        progress(milestones[index][1])
      }
    }
    // Never retry a failed or interrupted paid request.
    await run(join(config.one, 'onecap'), ['run', ...onecapInputs(work, mode), '-o', output], { cwd: config.one, env, signal, seconds: 3600, onLine })
    progress('export')
    await rename(join(output, 'head.glb'), join(result, 'head.glb'))
    // Older versions only emit GLB. The panorama is the sole optional file.
    await rename(join(output, 'head.hdr'), join(result, 'head.hdr')).catch((error) => {
      if (error.code !== 'ENOENT')
        throw error
    })
  }
  else {
    throw new Error('项目未开放。')
  }

  if (project === 'swiftcap') {
    const files = [...extras.swiftcap, 'diffuse.mtl']
    for (const file of files)
      await checkFile(join(result, file))
    await run('/usr/bin/zip', ['-0', '-q', '-X', catalog[project].bundle, ...files], { cwd: result, signal, env: { PATH: '/usr/bin:/bin' } })
  }
  await checkFile(join(result, catalog[project].bundle))
}
