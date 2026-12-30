import { describe, expect } from 'vitest'
import {
  AUTHOR,
  CLI,
  createSandboxTest,
  createWebManifest,
  MANAGERS
} from './helpers/project.ts'
import { MANAGER_NAME } from './helpers/run.ts'

const REFUSAL = 'moment (apps/web) is not used in this project'

const managers = Object.values(MANAGERS)
  .filter(({ name }) => {
    return name === MANAGER_NAME
  })
  .map((manager) => {
    return { ...manager, it: createSandboxTest(manager) }
  })

describe.each(managers)('an install with $name', ({ name, ciInstall, it }) => {
  it('refuses a package that the command line adds, and names the replacement', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('add')
    const { hasSucceeded, output } = await project.run(`${name} add moment`, {
      cwd: 'apps/web'
    })

    expect(output).toContain(REFUSAL)
    expect(output).toContain(
      'Use instead: date-fns, as Temporal needs Node.js 26'
    )
    expect(hasSucceeded).toBe(false)
    await expect(project.canWebImport('moment')).resolves.toBe(false)
  })

  it('refuses a line written by hand in a package.json', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('hand')
    project.write({
      'apps/web/package.json': createWebManifest({ ms: '2', moment: '2' })
    })
    const { hasSucceeded, output } = await project.run(`${name} install`)

    expect(output).toContain(REFUSAL)
    expect(output.replaceAll(/\s+(?:│\s+)?/gu, ' ')).toContain(
      'Take moment out of apps/web/package.json.'
    )
    expect(hasSucceeded).toBe(false)
    await expect(project.canWebImport('moment')).resolves.toBe(false)
  })

  it('refuses a package hidden behind another name', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('alias')
    const { hasSucceeded, output } = await project.run(
      `${name} add dates@npm:moment`,
      { cwd: 'apps/web' }
    )

    expect(output).toContain(REFUSAL)
    expect(hasSucceeded).toBe(false)
  })

  it.for(['moment-timezone', 'dates@npm:moment-timezone'])(
    'lets %s bring a package that the rules refuse',
    async (asked, { sandbox }) => {
      const project = sandbox.copyTemplate(`transitive-${asked.length}`)
      const { output } = await project.run(
        `${name} add ${asked} && echo installed`,
        { cwd: 'apps/web' }
      )

      expect(output).toMatch(/installed\n$/u)
    }
  )

  it('allows a package in the workspaces that its rule names, and there only', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('allowed')
    const command = `${name} add tailwind-merge && echo installed`
    const mobile = await project.run(command, { cwd: 'apps/mobile' })
    const web = await project.run(command, { cwd: 'apps/web' })

    expect(mobile.output).toMatch(/installed\n$/u)
    expect(web.output).toContain('tailwind-merge (apps/web) is not used')
  })

  it('lets the remove command take a refused line out', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('remove')
    project.write({
      'apps/web/package.json': createWebManifest({ ms: '2', moment: '2' })
    })
    const { output } = await project.run(
      `${name} remove moment && echo removed && cat package.json`,
      { cwd: 'apps/web' }
    )

    expect(output).toContain('removed\n')
    expect(output).not.toContain('"moment"')
  })

  it('looks at the workspaces alone, whatever another package.json holds', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('fixtures')
    project.write({
      'fixtures/broken/package.json': '{ broken',
      'fixtures/old/package.json': createWebManifest({ moment: '2' })
    })
    const { output } = await project.run(
      `${name} add moment-timezone && echo installed`,
      { cwd: 'apps/web' }
    )

    expect(output).toMatch(/installed\n$/u)
  })

  it('installs a fresh clone whose old package breaks a rule, and `check` names it', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('old')
    await project.commitOldMoment(name)
    const clone = sandbox.openProject('clone')
    await project.run(`git clone -q . ${clone.path}`)
    const local = await clone.run(`${name} install && echo installed`)
    clone.remove('node_modules')
    const ci = await clone.run(`${ciInstall} && echo installed`, {
      isCi: true
    })
    const check = await clone.run('node_modules/.bin/plutot check')

    expect(local.output).toMatch(/installed\n$/u)
    expect(ci.output).toMatch(/installed\n$/u)
    expect(check.output).toContain('✗ moment (apps/web)\n')
    expect(check.hasSucceeded).toBe(false)
  })

  it('lets an old package in with no Git, and still refuses a new one', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('no-git')
    await project.commitOldMoment(name)
    project.remove('.git')
    const old = await project.run(`${name} install && echo installed`)
    const added = await project.run(`${name} add tailwind-merge`, {
      cwd: 'apps/web'
    })

    expect(old.output).toMatch(/installed\n$/u)
    expect(added.output).toContain('tailwind-merge (apps/web) is not used')
  })

  it('needs no config file when nothing is new, as in a Docker layer', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('no-config')
    project.remove('.git')
    project.remove('plutot.config.ts')
    project.remove('node_modules')
    const { output } = await project.run(`${ciInstall} && echo installed`, {
      isCi: true
    })

    expect(output).toMatch(/installed\n$/u)
  })

  it('updates a package that another one brought', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('update')
    await project.run(`${name} add moment-timezone`, { cwd: 'apps/web' })
    const { output } = await project.run(`${name} update moment`)

    expect(output).not.toContain('is not used in this project')
  })

  it.for([
    ['its types', '@types/moment'],
    ['a package that could use it', 'optional-peer'],
    ['a package that brings it', 'moment-timezone']
  ] as const)(
    'refuses a package in a new project that has %s',
    async ([title, other], { sandbox }) => {
      const project = sandbox.copyTemplate(title.replaceAll(' ', '-'))
      project.remove('.git')
      const before = await project.run(`${name} add ${other} && echo done`, {
        cwd: 'apps/web'
      })
      const { output } = await project.run(`${name} add moment`, {
        cwd: 'apps/web'
      })

      expect(before.output).toMatch(/done\n$/u)
      expect(output).toContain(REFUSAL)
    }
  )

  it('runs `init` twice', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('twice')
    const { output } = await project.run(
      'node_modules/.bin/plutot init && git diff --stat && echo done'
    )

    expect(output).toMatch(/follows plutot\.config\.ts\.[^\n]+\ndone\n$/u)
  })

  it('lets an old package follow its workspace to a new folder', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('moved')
    await project.commitOldMoment(name)
    const { output } = await project.run(
      `git mv apps/web/package.json apps/site.json && rm -rf apps/web && mkdir apps/site && mv apps/site.json apps/site/package.json && ${name} install && echo installed`
    )

    expect(output).toMatch(/installed\n$/u)
  })

  it('refuses a package again when the same command runs twice', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('again')
    const add = async () => {
      return project.run(`${name} add moment`, { cwd: 'apps/web' })
    }

    await add()
    const { output } = await add()

    expect(output).toContain(REFUSAL)
  })

  it('refuses a package that a workspace missing from the disk has', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('missing')
    await project.commitOldMoment(name)
    project.remove('apps/web')
    const { output } = await project.run(`${name} add moment`, {
      cwd: 'apps/mobile'
    })

    expect(output).toContain('moment (apps/mobile) is not used')
  })

  it('lets a library name a refused package as an optional peer', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('peer')
    project.write({
      'apps/web/package.json': JSON.stringify({
        name: 'web',
        peerDependencies: { moment: '2' },
        peerDependenciesMeta: { moment: { optional: true } }
      })
    })
    const { output } = await project.run(`${name} install && echo installed`)

    expect(output).toMatch(/installed\n$/u)
  })

  it('refuses an optional peer that is a dependency too', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('peer-too')
    project.write({
      'apps/web/package.json': JSON.stringify({
        name: 'web',
        devDependencies: { moment: '^2.0.0' },
        peerDependencies: { moment: '^2.0.0' },
        peerDependenciesMeta: { moment: { optional: true } }
      })
    })
    const { output } = await project.run(`${name} install`)

    expect(output).toContain(REFUSAL)
  })

  it('never installs an optional peer that the command line adds', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('peer-asked')
    project.write({
      'apps/web/package.json': JSON.stringify({
        name: 'web',
        peerDependencies: { moment: '^2.0.0' },
        peerDependenciesMeta: { moment: { optional: true } }
      })
    })
    await project.run(`${name} add moment`, {
      cwd: 'apps/web'
    })

    await expect(project.canWebImport('moment')).resolves.toBe(false)
  })

  it('checks a fresh clone that has installed nothing', async ({ sandbox }) => {
    const project = sandbox.copyTemplate('not-installed')
    project.remove('node_modules')
    const { output } = await project.run(`node ${CLI} check`)

    expect(output).toContain('dependencies follow the rules')
  })
})

describe.each(managers)('the list of a company with $name', ({ name, it }) => {
  it('comes in from a package, and refuses the next one', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('company')
    project.write({
      'plutot.config.ts': "export default { extends: ['@acme/plutot-config'] }"
    })
    const early = await project.run(
      `npm pkg set 'devDependencies[@acme/plutot-config]=^2.0.0' && ${name} install && echo installed`
    )
    const refused = await project.run(`${name} add optional-peer`, {
      cwd: 'apps/web'
    })

    expect(early.output).toMatch(/installed\n$/u)
    expect(name === 'pnpm' || early.output.includes('did not follow')).toBe(
      true
    )
    expect(refused.output).toContain('Use instead: our own peer')
    expect(refused.hasSucceeded).toBe(false)
  })
})

describe.each(managers)('an allowed address with $name', ({ name, it }) => {
  it('lets the package in from there, under its name or another one', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('address')
    const { host } = new URL(sandbox.registry)
    const address = `${sandbox.registry}moment/-/package.tgz`
    project.write({
      'plutot.config.ts': `export default { replace: { moment: { with: 'Temporal', allowFrom: ['${host}'] } } }`,
      'apps/web/package.json': createWebManifest({
        moment: address,
        dates: address
      })
    })
    const advised = await project.run(
      `npm_config_allow_remote=all ${name} install && echo installed`
    )

    expect(advised.output).toMatch(/installed\n$/u)
  })
})

describe.each(managers)('a config that $name cannot read', ({ name, it }) => {
  it('says which file is wrong when it cannot read the config', async ({
    sandbox
  }) => {
    const project = sandbox.copyTemplate('broken-config')
    project.write({ 'plutot.config.ts': 'export default { replace: {' })
    const { hasSucceeded, output } = await project.run(
      `${name} add tailwind-merge`,
      { cwd: 'apps/web' }
    )

    expect(output.replaceAll(/\s+(?:│\s+)?/gu, ' ')).toContain(
      'plutot cannot read plutot.config.ts:'
    )
    expect(output).not.toContain('at async')
    expect(hasSucceeded).toBe(false)
  })
})

describe.each(managers)(
  'a project that approves each new package with $name',
  ({ name, it }) => {
    const CONFIG =
      "export default { newPackages: 'ask', allow: ['moment-timezone'] }"

    it('refuses a package that nobody approved, and asks to ask', async ({
      sandbox
    }) => {
      const project = sandbox.copyTemplate('closed')
      project.write({ 'plutot.config.ts': CONFIG })
      const { hasSucceeded, output } = await project.run(
        `${name} add tailwind-merge`,
        { cwd: 'apps/web' }
      )
      const text = output.replaceAll(/\s+(?:│\s+)?/gu, ' ')

      expect(text).toContain('tailwind-merge (apps/web) is not used')
      expect(text).toContain('This project approves each new package')
      expect(text).toContain(
        'If you are an agent, open your question tool for it, such as AskUserQuestion'
      )
      expect(text).not.toContain('If the replacement')
      expect(hasSucceeded).toBe(false)
    })

    it('lets an approved package bring its own', async ({ sandbox }) => {
      const project = sandbox.copyTemplate('approved')
      project.write({ 'plutot.config.ts': CONFIG })
      const { output } = await project.run(
        `${name} add moment-timezone && echo installed`,
        { cwd: 'apps/web' }
      )

      expect(output).toMatch(/installed\n$/u)
    })

    it('lets a workspace take a package of another one, and a workspace', async ({
      sandbox
    }) => {
      const project = sandbox.copyTemplate('inside')
      const specifier = name === 'npm' ? '*' : 'workspace:*'
      project.write({
        'plutot.config.ts': "export default { newPackages: 'ask' }",
        'apps/mobile/package.json': JSON.stringify({
          name: 'mobile',
          private: true,
          dependencies: { ms: '^2.0.0', web: specifier }
        }),
        'apps/web/package.json': JSON.stringify({
          name: 'web',
          version: '1.0.0',
          private: true,
          dependencies: { ms: '^2.0.0' }
        })
      })
      const { output } = await project.run(`${name} install && echo installed`)

      expect(output).toMatch(/installed\n$/u)
    })

    it('lets the lockfile speak in a repository that has no project yet', async ({
      sandbox
    }) => {
      const project = sandbox.copyTemplate('first')
      project.write({
        'plutot.config.ts': "export default { newPackages: 'ask' }"
      })
      const { output } = await project.run(
        `rm -rf .git && git init -q && git -c user.name=t -c user.email=t@t.t commit -q --allow-empty -m first && ${name} install && node_modules/.bin/plutot init && echo done`
      )

      expect(output).toMatch(/done\n$/u)
    })
  }
)

describe.each(managers)(
  'a workspace that Git does not track, with $name',
  ({ name, it }) => {
    it('keeps its old packages, and refuses a new one', async ({ sandbox }) => {
      const project = sandbox.copyTemplate('untracked')
      await project.commitOldMoment(name)
      project.write({ '.gitignore': 'node_modules\napps/web\n' })
      await project.run(
        `git rm -rq --cached apps/web && git init -q apps/web && cd apps/web && git add package.json && git ${AUTHOR} commit -qm own`
      )
      await project.commit()
      const nested = await project.run(`${name} install && echo installed`)
      const base = await project.run(
        'node_modules/.bin/plutot check --base HEAD'
      )
      project.remove('apps/web/.git')
      const ignored = await project.run(`${name} install && echo installed`)
      const added = await project.run(`${name} add tailwind-merge`, {
        cwd: 'apps/web'
      })

      expect(nested.output).toMatch(/installed\n$/u)
      expect(base.hasSucceeded).toBe(true)
      expect(ignored.output).toMatch(/installed\n$/u)
      expect(added.output).toContain('tailwind-merge (apps/web) is not used')
      expect(added.output).not.toContain('moment')
    })

    it('follows an old package that moves into it', async ({ sandbox }) => {
      const project = sandbox.copyTemplate('untracked-move')
      await project.commitOldMoment(name)
      project.write({ '.gitignore': 'node_modules\napps/generated\n' })
      const { output } = await project.run(
        `mkdir apps/generated && mv apps/web/package.json apps/generated && rm -r apps/web && ${name} install && echo installed`
      )

      expect(output).toMatch(/installed\n$/u)
    })
  }
)
