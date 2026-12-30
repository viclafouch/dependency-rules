import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect } from 'vitest'
import { parseTolerantly } from '../src/project/manifest.ts'
import {
  createSandboxTest,
  createWebManifest,
  MANAGERS
} from './helpers/project.ts'

const NO_RULES = 'export default { recommended: false }'
const RULES = "export default { replace: { moment: 'Temporal' } }"

const writeInFile = (text: string, file: string, specifier: string) => {
  if (file === 'package.json') {
    return JSON.stringify({
      ...parseTolerantly(text),
      catalog: { dates: specifier }
    })
  }

  const [settings = ''] = text.split('catalog:')

  return `${settings.trimEnd()}\ncatalog:\n  dates: '${specifier}'\n`
}

describe.each(
  [MANAGERS.aube, MANAGERS.bun, MANAGERS.pnpm].map((manager) => {
    return { ...manager, it: createSandboxTest(manager) }
  })
)('a catalog of $name', ({ name, workspaceFile, it }) => {
  const file = workspaceFile ?? 'package.json'
  const createProject = async (
    copyTemplate: (title: string) => {
      path: string
      commit: () => Promise<void>
      write: (files: Readonly<Record<string, string>>) => void
      run: (command: string) => Promise<{ output: string }>
    },
    title: string,
    specifier: string
  ) => {
    const project = copyTemplate(title)
    const writeCatalog = (nextSpecifier: string) => {
      const text = readFileSync(join(project.path, file), 'utf8')
      project.write({ [file]: writeInFile(text, file, nextSpecifier) })
    }

    writeCatalog(specifier)
    project.write({
      'apps/web/package.json': createWebManifest({ dates: 'catalog:' }),
      'plutot.config.ts': NO_RULES
    })
    await project.run(`${name} install`)
    project.write({ 'plutot.config.ts': RULES })
    await project.commit()

    return { ...project, writeCatalog }
  }

  it('keeps an old package under another name', async ({ sandbox }) => {
    const project = await createProject(
      sandbox.copyTemplate,
      'old',
      'npm:moment@2'
    )
    const { output } = await project.run(
      `cd apps/mobile && ${name} add optional-peer && echo installed`
    )

    expect(output).toMatch(/installed\n$/u)
  })

  it('keeps it with no Git', async ({ sandbox }) => {
    const project = await createProject(
      sandbox.copyTemplate,
      'no-git',
      'npm:moment@2'
    )
    const { output } = await project.run(
      `rm -rf .git && ${name} install && echo installed`
    )

    expect(output).toMatch(/installed\n$/u)
  })

  it('keeps it when its workspace moves', async ({ sandbox }) => {
    const project = await createProject(
      sandbox.copyTemplate,
      'moved',
      'npm:moment@2'
    )
    const { output } = await project.run(
      `mkdir apps/site && mv apps/web/package.json apps/site && rm -rf apps/web && ${name} install && echo installed`
    )

    expect(output).toMatch(/installed\n$/u)
  })

  it('refuses the package that an old line now names', async ({ sandbox }) => {
    const project = await createProject(
      sandbox.copyTemplate,
      'changed',
      'npm:ms@2'
    )
    project.writeCatalog('npm:moment@2')
    const { output } = await project.run(`${name} install`)

    expect(output).toContain('moment (apps/web) is not used in this project')
  })
})
