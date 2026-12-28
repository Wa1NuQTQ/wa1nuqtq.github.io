import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { writeFileSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { execute, imageReceipts } from '../algorithms.mjs'
import { fileSizes, prepareInputs, receive } from '../media.mjs'

async function fixture(t) {
  const folder = await mkdtemp(join(tmpdir(), 'onecap-views-'))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const work = join(folder, 'work')
  await mkdir(work)
  return { folder, work }
}

function sizes(mode, lengths) {
  return fileSizes('onecap', {
    'content-type': 'application/octet-stream',
    'x-file-sizes': lengths.join(','),
  }, mode)
}

function image(width, height, orientation = 1) {
  return sharp({ create: { width, height, channels: 3, background: '#dbedf9' } })
    .withMetadata({ orientation })
    .jpeg()
    .toBuffer()
}

test('单图、双图、三张原片及两种三联图均按指定顺序启动 OneCap', async (t) => {
  const { folder } = await fixture(t)
  // Record argv in a disposable directory. This never starts the real model.
  await writeFile(join(folder, 'onecap'), `#!/bin/sh
set -eu
printf '%s\\n' "$@" > "$TMPDIR/args"
mkdir "$TMPDIR/output"
printf 'test model' > "$TMPDIR/output/head.glb"
`, { mode: 0o700 })
  const photos = await Promise.all([256, 288, 320].map(width => image(width, 384)))
  const sheet = await image(384, 960, 6)
  for (const [mode, inputs, expected] of [
    ['front', photos.slice(0, 1), []],
    ['front-left', photos.slice(0, 2), ['--left', '1.png']],
    ['front-right', photos.slice(0, 2), ['--right', '1.png']],
    ['front-left-right', photos, ['--left', '1.png', '--right', '2.png']],
    ['sheet-left-front-right', [sheet], ['--triptych', 'left-front-right']],
    ['sheet-front-left-right', [sheet], ['--triptych', 'front-left-right']],
  ]) {
    const job = join(folder, mode)
    const work = join(job, 'work')
    await mkdir(work, { recursive: true })
    const lengths = sizes(mode, inputs.map(b => b.length))
    const bytes = Buffer.concat(inputs)
    await receive([bytes.subarray(0, 17), bytes.subarray(17)], lengths, work)
    await prepareInputs('onecap', work, undefined, mode)
    for (let i = 0; i < inputs.length; i++) {
      const meta = await sharp(join(work, `${i}.png`)).metadata()
      assert.equal(meta.width, inputs[i] === sheet ? 960 : 256 + 32 * i)
      assert.equal(meta.orientation, undefined)
    }
    await execute({ enabled: ['onecap'], one: folder }, 'onecap', job, undefined, mode)
    const args = await readFile(join(work, 'args'), 'utf8')
    assert.deepEqual(args.replaceAll(`${work}/`, '').trim().split('\n'), ['run', '0.png', ...expected, '-o', 'output'])
    assert.deepEqual(await readdir(join(job, 'result')), ['head.glb'])
  }
})

test('拒绝文件数量与模式不符、超限文件、非法模式和错误的三联图', async (t) => {
  assert.throws(() => sizes('front', [10, 10]), { status: 400 })
  assert.throws(() => sizes('front-left-right', [10, 10]), { status: 400 })
  assert.throws(() => sizes('front-right', [10, 10485761]), { status: 413 })
  assert.throws(() => sizes('sheet-front-left-right', [10, 10, 10]), { status: 400 })
  assert.throws(() => sizes('__proto__', [10]), { status: 400 })
  const { work } = await fixture(t)
  for (const input of [await image(767, 300), await image(900, 800, 6)]) {
    await writeFile(join(work, 'upload-0'), input)
    await assert.rejects(prepareInputs('onecap', work, undefined, 'sheet-left-front-right'), { status: 422, message: /三联图/ })
  }
  await writeFile(join(work, 'upload-0'), await image(280, 390))
  await writeFile(join(work, 'upload-1'), 'corrupt')
  await assert.rejects(prepareInputs('onecap', work, undefined, 'front-left'), { status: 422, message: /第 2 张/ })
})

test('侧面去发和单侧补图回执均计入，未完成的请求不计作成功', async (t) => {
  const { folder, work } = await fixture(t)
  const records = join(work, 'output/input/records')
  await mkdir(records, { recursive: true })
  const write = (key, state) => writeFile(join(records, `${key}.json`), JSON.stringify({ state }))
  for (const key of ['head', 'head_left', 'head_right'])
    await write(key, 'complete')
  assert.deepEqual(await imageReceipts(folder), { attempts: 3, complete: 3 })
  await rm(join(records, 'head_left.json'))
  await write('front', 'complete')
  await write('profile_left', 'submitted')
  assert.deepEqual(await imageReceipts(folder), { attempts: 4, complete: 3 })
  await rm(join(records, 'profile_left.json'))
  await write('profile_right', 'complete')
  assert.deepEqual(await imageReceipts(folder), { attempts: 4, complete: 4 })
})

test('按完整输出行实时报告阶段，忽略标准错误、额外日志、重复及倒序行', async (t) => {
  const { folder, work } = await fixture(t)
  // The stub cannot finish until the first callback has fired.
  await writeFile(join(folder, 'onecap'), `#!/bin/sh
set -eu
printf '3/3  Eyes, lids, lashes and hair\\n' >&2
printf 'private path: 2/3  Skin and lighting\\n1/3  Head geometry extra\\n'
printf 'Same-view head '
sleep .02
printf 'completion\\r\\n'
for i in $(seq 1 100); do
  if test -f "$TMPDIR/received"; then break; fi
  sleep .02
done
test -f "$TMPDIR/received"
printf '1/3  Head geometry\\r'
sleep .02
printf '\\n1/3  Head geometry\\n2/3  Skin and lighting\\n'
printf 'Same-view head completion\\nSaved /private/file\\n'
printf '3/3  Eyes, lids, lashes and hair'
mkdir "$TMPDIR/output"
printf 'test model' > "$TMPDIR/output/head.glb"
`, { mode: 0o700 })
  const stages = []
  await execute({ enabled: ['onecap'], one: folder }, 'onecap', folder, undefined, 'front', (stage) => {
    stages.push(stage)
    if (stage === 'references')
      writeFileSync(join(work, 'received'), '')
  })
  assert.deepEqual(stages, ['references', 'geometry', 'material', 'hair', 'export'])
})

test('失败的子进程即使打印了 Saved 也不会报告导出', async (t) => {
  const { folder } = await fixture(t)
  await writeFile(join(folder, 'onecap'), `#!/bin/sh
printf 'Same-view head completion\\nSaved /private/file\\n'
exit 1
`, { mode: 0o700 })
  const stages = []
  await assert.rejects(execute({ enabled: ['onecap'], one: folder }, 'onecap', folder, undefined, 'front', stage => stages.push(stage)))
  assert.deepEqual(stages, ['references'])
})
