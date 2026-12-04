import { configDefaults, defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.js'

export default defineConfig((env) =>
  mergeConfig(viteConfig(env), {
    test: {
      environment: 'jsdom',
      // pronator keeps its own test setup (React, Playwright e2e); smilefa tests
      // run in its own browser harness, not Vitest.
      exclude: [
        ...configDefaults.exclude,
        'src/modules/pronator/**',
        'src/modules/smilefa/js/tests/**',
      ],
    },
  }),
)
