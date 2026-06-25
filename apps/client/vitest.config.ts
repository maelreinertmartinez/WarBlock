import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@warblock/shared': resolve(__dirname, '../../packages/shared/src/index.ts'),
      '@warblock/engine': resolve(__dirname, '../../packages/engine/src/index.ts'),
    },
  },
  test: {
    environment: 'jsdom',
  },
})
