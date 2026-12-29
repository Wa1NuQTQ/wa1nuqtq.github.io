import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { defineConfig } from 'astro/config'

const resolve = createRequire(import.meta.url).resolve

export default defineConfig({
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'never' },
  integrations: [{
    name: 'onecap-notices',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const vision = dirname(resolve('@mediapipe/tasks-vision'))
        const three = dirname(dirname(resolve('three')))
        const mit = await readFile(join(three, 'LICENSE'), 'utf8')
        const notices = [
          'three.js and fflate 0.8.2 (https://github.com/101arrowz/fflate)',
          mit.replace('three.js authors', 'three.js authors\nCopyright (c) 2023 Arjun Barrett'),
          'MediaPipe Tasks Vision and Face Landmarker',
          await readFile(join(vision, 'LICENSE'), 'utf8'),
          await readFile(join(vision, 'NOTICE'), 'utf8'),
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
