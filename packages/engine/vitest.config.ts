import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

const sharedSrc = resolve(__dirname, '../shared/src/index.ts')

export default defineConfig({
  resolve: {
    alias: {
      '@warblock/shared': sharedSrc,
    },
    preserveSymlinks: false,
  },
  test: {
    environment: 'node',
    server: {
      deps: {
        inline: [/@warblock/],
      },
    },
  },
})
