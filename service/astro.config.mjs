import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'astro/config'
import sharp from 'sharp'
import { unzipSync } from 'three/addons/libs/fflate.module.js'

const resolve = createRequire(import.meta.url).resolve

export default defineConfig({
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'never' },
  integrations: [{
    name: 'studio-assets',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        // The public ZIP is the only source of truth. Derive a lightweight
        // preview with the same UVs and cache key, never from uploaded data.
        const assets = new URL('_astro/', dir)
        const sample = (await readdir(assets)).find(name => /^swift-face\.[\w-]+\.zip$/.test(name))
        if (sample) {
          const files = unzipSync(await readFile(new URL(sample, assets)))
          await writeFile(new URL(sample.replace(/\.zip$/, '.obj'), assets), files['mesh.obj'])
          const color = await sharp(files['diffuse.png']).resize(2048).webp({ quality: 94 }).toBuffer()
          await writeFile(new URL(sample.replace(/\.zip$/, '.webp'), assets), color)
        }
        // Compress once at build time. In particular, the tunnel can pass
        // through a binary WASM, GLB or OBJ unchanged even on a slow link.
        for (const name of await readdir(assets)) {
          if (!/\.(?:css|js|wasm|task|glb|obj|hdr)$/.test(name))
            continue
          const source = await readFile(new URL(name, assets))
          if (source.length >= 4096)
            await writeFile(new URL(`${name}.gz`, assets), gzipSync(source))
        }
        const vision = dirname(resolve('@mediapipe/tasks-vision'))
        const three = dirname(dirname(resolve('three')))
        const video = join(dirname(resolve('mediabunny')), '../..')
        const { version } = JSON.parse(await readFile(join(video, 'package.json'), 'utf8'))
        const mit = await readFile(join(three, 'LICENSE'), 'utf8')
        const notices = [
          'three.js and fflate 0.8.2 (https://github.com/101arrowz/fflate)',
          mit.replace('three.js authors', 'three.js authors\nCopyright (c) 2023 Arjun Barrett'),
          'MediaPipe Tasks Vision and Face Landmarker',
          await readFile(join(vision, 'LICENSE'), 'utf8'),
          await readFile(join(vision, 'NOTICE'), 'utf8'),
          'Mediabunny. Copyright (c) 2026-present, Vanilagy and contributors',
          `Unmodified source: https://registry.npmjs.org/mediabunny/-/mediabunny-${version}.tgz`,
          await readFile(join(video, 'LICENSE'), 'utf8'),
        ]
        await writeFile(new URL('_astro/notices.txt', dir), notices.join('\n\n'))
      },
    },
  }],
  vite: {
    worker: { format: 'es' },
    build: {
      rollupOptions: {
        output: {
          // Load the scene types and renderer in parallel on first 3D use.
          manualChunks(id) {
            if (id.endsWith('/three/build/three.core.js'))
              return 'three-core'
          },
        },
      },
    },
  },
})
