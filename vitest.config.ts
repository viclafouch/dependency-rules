import { configDefaults, defineConfig } from 'vitest/config'

const MANAGERS_TEST = 'tests/managers.test.ts'

export default defineConfig({
  test: {
    expect: { requireAssertions: true },
    // Each test runs a real package manager
    testTimeout: 30_000,
    hookTimeout: 30_000,
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    // Vitest hides the console of a passing test from an agent
    silent: false,
    sequence: { shuffle: { files: true, tests: true } },
    projects: [
      {
        extends: true,
        test: {
          name: 'details',
          exclude: [...configDefaults.exclude, MANAGERS_TEST]
        }
      },
      ...['aube', 'bun', 'npm', 'pnpm'].map((name) => {
        return {
          extends: true as const,
          test: {
            name,
            include: [MANAGERS_TEST],
            env: { MANAGER_NAME: name }
          }
        }
      })
    ]
  }
})
