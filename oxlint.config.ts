import { defineConfig } from 'oxlint'
import {
  createTerminalFilesOverride,
  imports,
  node,
  typescript,
  vitest
} from '@viclafouch/oxc-config'

export default defineConfig({
  extends: [typescript, vitest, imports, node],
  overrides: [
    createTerminalFilesOverride(['src/commands.ts', 'src/init.ts']),
    {
      // It measures time, and two installs at once would slow each other down.
      files: ['tests/benchmark.ts'],
      rules: {
        'no-await-in-loop': 'off',
        'viclafouch/no-wall-clock-in-tests': 'off'
      }
    },
    {
      // `npm_command` and `PWD` tell what was typed and where, Git takes `GIT_NO_LAZY_FETCH`, GitHub says that it runs the command, `init` asks for a proof that the rules run, and the tests hand a throwaway home to each package manager.
      files: [
        'src/commands.ts',
        'src/history.ts',
        'src/init.ts',
        'src/npm.ts',
        'src/proof.ts',
        'src/scanner.ts',
        'tests/run.ts'
      ],
      rules: { 'node/no-process-env': 'off' }
    }
  ]
})
