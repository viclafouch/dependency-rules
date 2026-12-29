---
name: plutot
description: Finds the outdated npm packages of a project and their replacements, with the plutot CLI. Use before you add a package, when an install fails with "is not used in this project", to audit the dependencies of a repository, or to write a rule that refuses a package.
license: MIT
compatibility: Needs Node.js 22.18 or later, in a project with a package.json
---

# plutot

plutot refuses packages during the install of npm, pnpm, Bun and aube, and names a replacement. Run it with the runner of the project: `npx plutot`, `pnpm dlx plutot`, `bunx plutot` or `aubx plutot`. When the project has it installed, use its own copy, such as `pnpm exec plutot`.

## An install was refused

The message reads `✗ <package> is not used in this project`, then `Use instead`.

1. Look at what the project already has. A replacement that is there beats a new one.
2. Take the package out of each file that the message names.
3. Use the replacement, and go on with the task.
4. The replacement cannot do the job? Stop and ask the user. Never go around the refusal with `--ignore-scripts`, `--ignore-pnpmfile` or `--no-lockfile`, and never edit `plutot.config.ts` without their yes.

## Audit a repository

1. Run `plutot check`. It changes nothing, and exits with 1 when it finds something.
2. For each package, look for its imports, its scripts and its plugins. plutot knows the names, and not how the project uses them.
3. Report a table: the package, what it does here, the replacement that fits, and the work, from tiny to large. Say when the advice does not fit this project.
4. Ask before you replace anything, or before you run `plutot init`.

`plutot check --node 26 --browsers "last 1 version"` shows what newer versions would bring.

## Set it up

Run `plutot init` at the root, beside the lockfile, once the user agrees. It adds a dev dependency, `plutot.config.ts` (`.mts` with no `"type": "module"`) and one setting of the package manager, then runs an install. Commit all of it. The packages that the project already has stay.

## Write a rule

When the user corrects your choice of a package, offer to make it a rule in `plutot.config.ts`:

```ts
rules: {
  axios: { use: 'fetch', why: 'Our API client is built on fetch.' },
  moment: { allowIn: ['apps/legacy'] },
  rimraf: 'off'
}
```

`use` is the replacement, `why` answers someone who likes the package, `allowIn` lists the folders that keep it, and `'off'` lifts a rule. The rest is on https://viclafouch.github.io/plutot/llms.txt
