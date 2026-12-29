import { defineConfig } from 'astro/config'

export default defineConfig({
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'never' },
  vite: {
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
