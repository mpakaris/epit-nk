// Unit tests that touch NO database. Deliberately has no globalSetup and loads no .env files:
// the default vitest.config.mjs cleans up records in the database before and after every run.
//   npx vitest run -c vitest.unit.config.mjs
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/i18n.test.js', 'tests/unit/**/*.test.js'],
  },
})
