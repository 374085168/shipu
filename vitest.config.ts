import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  test: {
    include: ['src/engines/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/engines/**/*.ts'],
      exclude: ['src/engines/**/*.spec.ts', 'src/engines/types.ts'],
      thresholds: {
        lines: 95,
        statements: 95,
        functions: 95,
        branches: 80,
      },
    },
  },
})
