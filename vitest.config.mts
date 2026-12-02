import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(import.meta.dirname, 'src/shared'),
      '@core': resolve(import.meta.dirname, 'src/core'),
      '@procedures': resolve(import.meta.dirname, 'src/procedures'),
      '@applicants': resolve(import.meta.dirname, 'src/applicants'),
      '@monitoring': resolve(import.meta.dirname, 'src/monitoring'),
      '@database': resolve(import.meta.dirname, 'src/database')
    }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 30000
  }
})
