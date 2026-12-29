import { open, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { DemoError, MiB, requireThat } from './common.mjs'
import { run } from './process.mjs'
import { catalog, photoMP, videoSeconds } from './src/catalog.ts'
import { views } from './src/pricing.ts'

// These tools need the system libraries even when started inside a conda shell.
const mediaEnv = { PATH: '/usr/bin:/bin', LD_LIBRARY_PATH: '/usr/lib/x86_64-linux-gnu', LC_ALL: 'C' }
const movieFlags = ['-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov', '-enable_drefs', '0', '-use_absolute_path', '0']

function fileCount(project, mode) {
  if (project !== 'onecap')
    return catalog[project].count
  requireThat(Object.hasOwn(views, mode), 400, '请选择有效的照片组合。')
  return views[mode].count
}

export function fileSizes(project, headers, mode = 'front') {
  const spec = catalog[project]
  const count = fileCount(project, mode)
  const sizes = (headers['x-file-sizes'] || '').split(',')
  requireThat(headers['content-type'] === 'application/octet-stream', 415, '请使用演示页上传。')
  requireThat(sizes.length === count, 400, project === 'onecap' ? `当前组合需要 ${count} 张图片。` : `请选择${spec.input}。`)
  requireThat(sizes.every(n => /^[1-9]\d{0,8}$/.test(n) && +n <= spec.fileMiB * MiB), 413, `文件不能为空，每个文件最多 ${spec.fileMiB} MB。`)
  const total = sizes.reduce((sum, n) => sum + Number(n), 0)
  const declared = headers['content-length']
  requireThat(!declared || +declared === total, 400, '文件长度不匹配，请重新选择。')
  return sizes.map(Number)
}

// Concatenate file bytes in selection order. No user-supplied filename or path,
// multipart parser, archive extraction or giant base64 buffer.
export async function receive(request, sizes, folder) {
  let index = 0
  let left = 0
  let file
  try {
    for await (const chunk of request) {
      let offset = 0
      while (offset < chunk.length) {
        if (!file) {
          requireThat(index < sizes.length, 413, '上传内容超出指定大小。')
          left = sizes[index]
          file = await open(join(folder, `upload-${index++}`), 'wx', 0o600)
        }
        const length = Math.min(left, chunk.length - offset)
        await file.writeFile(chunk.subarray(offset, offset + length))
        offset += length
        left -= length
        if (!left) {
          await file.close()
          file = null
        }
      }
    }
    requireThat(!left && index === sizes.length, 400, '上传未完成，请重新提交。')
  }
  finally {
    await file?.close()
  }
}

async function photo(input, output, index) {
  const bytes = await readFile(input)
  const invalid = `第 ${index + 1} 张照片需要是正常的 JPG 或 PNG，至少 256 × 256，最多 ${photoMP} 百万像素。`
  requireThat(bytes.subarray(0, 3).toString('hex') === 'ffd8ff' || bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', 422, invalid)
  const image = sharp(bytes, { limitInputPixels: photoMP * 1000000, failOn: 'warning' })
  try {
    const meta = await image.metadata()
    requireThat(['jpeg', 'png'].includes(meta.format) && (!meta.pages || meta.pages === 1)
      && Math.min(meta.width, meta.height) >= 256 && Math.max(meta.width, meta.height) <= 10000, 422, invalid)
    // Apply camera orientation before removing location and other metadata.
    return await image.rotate().resize(4096, 4096, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).png().toFile(output)
  }
  catch {
    throw new DemoError(422, invalid)
  }
}

async function transcode(input, output, filter, signal) {
  await run('/usr/bin/ffmpeg', [
    '-nostdin',
    '-xerror',
    '-filter_threads',
    '2',
    '-threads',
    '2',
    ...movieFlags,
    '-i',
    input,
    '-map',
    '0:v:0',
    '-map_metadata',
    '-1',
    '-map_chapters',
    '-1',
    '-an',
    '-sn',
    '-dn',
    '-vf',
    filter,
    '-frames:v',
    String(videoSeconds * 30 + 1),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    '-threads',
    '2',
    '-movflags',
    '+faststart',
    '-fs',
    '256M',
    output,
  ], { env: mediaEnv, signal })
}

export async function checkGaze(input, output, signal) {
  const [before, after] = await Promise.all([probe(input, signal), probe(output, signal)])
  requireThat(after.codec_name === 'h264' && +before.nb_frames > 0 && +after.nb_frames === +before.nb_frames
    && before.width === after.width && before.height === after.height
    && Math.abs(+after.duration - +before.duration) < 0.1, 422, '标注视频导出不完整，未扣积分。')
}

async function probe(path, signal) {
  const json = await run('/usr/bin/ffprobe', [
    ...movieFlags,
    '-select_streams',
    'v',
    '-show_entries',
    'stream=width,height,codec_name,duration,avg_frame_rate,nb_frames',
    '-of',
    'json',
    '-i',
    path,
  ], { env: mediaEnv, seconds: 15, signal })
  const { streams } = JSON.parse(json)
  requireThat(streams.length === 1, 422, '请选择一段只含一个视频轨道的录像。')
  return streams[0]
}

async function video(input, output, signal) {
  const invalid = '无法读取视频，请使用 H.264 或 HEVC 编码的 MP4、MOV 视频。'
  try {
    const { width, height, codec_name: codec, duration, avg_frame_rate: rate } = await probe(input, signal)
    requireThat(['h264', 'hevc', 'mpeg4'].includes(codec), 422, invalid)
    const [n, d] = rate.split('/').map(Number)
    const fps = n / d
    requireThat(Math.min(width, height) >= 240 && Math.max(width, height) <= 1920 && width * height <= 1920 * 1080, 422, '请选择短边至少 240 像素、分辨率不高于 1080p 的视频。')
    requireThat(+duration >= 1 && +duration <= videoSeconds && fps >= 5 && fps <= 60.01, 422, `视频需为 1 至 ${videoSeconds} 秒，每秒 5 至 60 帧。`)
    const filter = `fps=${Math.min(30, fps)},scale=trunc(iw/2)*2:trunc(ih/2)*2`
    await transcode(input, output, filter, signal)
    const clean = await probe(output, signal)
    requireThat(clean.nb_frames > 1 && clean.nb_frames <= videoSeconds * 30
      && Math.abs(clean.duration - duration) < 0.26, 422, '视频时长或帧数异常，请重新导出。')
  }
  catch (error) {
    if (error instanceof DemoError || signal?.aborted)
      throw error
    throw new DemoError(422, invalid)
  }
}

export async function prepareInputs(project, folder, signal, mode = 'front') {
  const count = fileCount(project, mode)
  for (let i = 0; i < count; i++) {
    signal?.throwIfAborted()
    const raw = join(folder, `upload-${i}`)
    if (project === 'eyegaze') {
      await video(raw, join(folder, 'clip.mp4'), signal)
    }
    else {
      const { width, height } = await photo(raw, join(folder, `${i}.png`), i)
      if (project === 'onecap' && mode.startsWith('sheet-'))
        requireThat(width > height && width >= 768 && height >= 256, 422, '请上传横向等宽三联图，每格至少 256 × 256 像素。')
    }
    await rm(raw)
  }
}
