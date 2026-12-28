import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import test from 'node:test'
import { crc32 } from 'node:zlib'
import sharp from 'sharp'
import { splitMaps } from '../src/texture-maps.ts'

function packed(bytes) {
  return { path: 'textures/Skin_ORM_Specular_3.png', blob: new Blob([bytes], { type: 'image/png' }) }
}

test('按 RGBA 顺序提取四张线性灰度图，镜面强度为零时仍保留原始 RGB', async () => {
  const raw = { width: 47, height: 19, channels: 4 }
  const pixels = Buffer.alloc(raw.width * raw.height * 4)
  for (let i = 0; i < pixels.length / 4; i++)
    pixels.set([255 - (i % 256), i * 13, i + 71, i % 5 ? i * 11 : 0], i * 4)
  const bytes = await sharp(pixels, { raw }).png({ adaptiveFiltering: true }).toBuffer()
  const original = packed(bytes)
  const maps = await splitMaps([original])
  assert.deepEqual(maps.map(m => m.path), ['AO', 'Roughness', 'Metallic', 'Specular'].map(name => `textures/channels/Skin_${name}.png`))
  for (const [index, { blob }] of maps.entries()) {
    const gray = sharp(await blob.bytes())
    const { width, height, channels, depth } = await gray.metadata()
    assert.deepEqual([width, height, channels, depth], [raw.width, raw.height, 1, 'uchar'])
    const values = await gray.extractChannel(0).raw().toBuffer()
    assert.deepEqual(values, pixels.filter((_, i) => i % 4 === index))
  }
  assert.deepEqual(Buffer.from(await original.blob.arrayBuffer()), bytes)
})

test('未提供合并贴图、旧版 RGB、交错 PNG 或图像损坏时跳过拆分', async () => {
  const source = sharp({ create: { width: 4, height: 3, channels: 4, background: '#c0501020' } })
  const valid = await source.clone().png().toBuffer()
  const rgb = await source.clone().removeAlpha().png().toBuffer()
  const interlaced = await source.clone().png({ progressive: true }).toBuffer()
  const damaged = Buffer.from(valid)
  damaged[41] ^= 1
  assert.deepEqual(await splitMaps([{ ...packed(valid), path: 'textures/Skin_BaseColor_1.png' }]), [])
  for (const png of [rgb, interlaced, damaged, valid.subarray(0, -12)])
    assert.deepEqual(await splitMaps([packed(png)]), [])
})

test('限制解压大小，并拒绝图像尺寸与实际扫描线长度不符的贴图', async () => {
  const bytes = await sharp({ create: { width: 64, height: 16, channels: 4, background: '#80808000' } }).png().toBuffer()
  for (const width of [0, 1, 65, 0xFFFFFFFF]) {
    bytes.writeUInt32BE(width, 16)
    bytes.writeUInt32BE(crc32(bytes.subarray(12, 29)), 29)
    assert.deepEqual(await splitMaps([packed(bytes)]), [])
  }
})
