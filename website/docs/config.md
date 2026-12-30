# Config

The config is one file, `plutot.config.ts`, at the root of the project.

<!-- config -->

An empty config works too: it has [the default rules](https://viclafouch.github.io/plutot/rules/), and yours come on top.

## replace, block, allow

| Field | What it does |
| ----- | ------------ |
| `replace` | Refuses a package, and names what to use instead |
| `block` | Refuses a package that nothing replaces, and says why |
| `allow` | Lets in a package that a default rule or a shared list refuses |

A reason helps the next person, and the next agent: `plutot check ts-node` prints the one of an `allow` too.

Each field takes the name of a package, or a whole scope such as `@acme/*`. **The name wins over its scope**: with the config above, `@acme/icons` comes in, and the rest of `@acme` does not. Your config wins over the default rules.

> [!WARNING]
> `eslint-*` is not a scope. plutot stops and tells you, so that a rule never fails in silence. It also stops when one package is in two of these fields.

## newPackages

By default, everything comes in but what a rule refuses. One line turns it around:

```ts
export default defineConfig({
  newPackages: 'ask',
  allow: ['zod', 'hono', '@types/*']
})
```

| Your agent adds | What happens |
| --------------- | ------------ |
| `zod` | It comes in, as you allow it |
| `dayjs` | It is refused: your agent has to ask you, and you add it to `allow` if you agree |
| `moment` | It is refused, and the message names what to use instead |

With no `allow`, in your config or in a shared list, no new package comes in at all.

These need no approval: the packages that the last commit has anywhere in the repository, your own workspaces and folders, and what an approved package brings with it. A whole scope does not turn a default rule off: with `@types/*`, plutot still tells you that `@types/glob` is useless.

> [!TIP]
> An agent can edit this file too. To approve each name yourself, protect `plutot.config.ts` with a `CODEOWNERS` file.

## overrides

Rules for some folders alone:

```ts
overrides: [
  {
    workspaces: ['apps/legacy'],
    allow: ['moment']
  },
  {
    workspaces: ['apps/*'],
    replace: { jsdom: 'vitest' }
  }
]
```

`workspaces` takes a folder such as `apps/web`, `apps/*` for those inside, or `*` for all. Each override takes `replace`, `block` and `allow`, and the last one wins.

## recommended

The default rules. They change when you update plutot.

| Value | What it does |
| ----- | ------------ |
| `true` | On. This is the default |
| `false` | Off: your rules alone |
| `'latest'` | On, and downloaded again each time a new package comes in |

## extends

The same rules for several projects: write them **once**, in a package, and let each project follow it.

> [!TIP]
> [viclafouch/plutot-config](https://github.com/viclafouch/plutot-config) is a repository to copy, with its tests and its release. Click **Use this template**, then write the rules of your team.

### 1. Make the package

It holds two files. The rules are plain data, so there is nothing to build.

```json
{
  "name": "@acme/plutot-config",
  "version": "1.0.0",
  "exports": "./rules.json",
  "files": ["rules.json"]
}
```

And `rules.json`, with the same fields as your config:

```json
{
  "replace": {
    "axios": {
      "with": "@acme/http",
      "why": "Our client adds the login."
    },
    "styled-components": "@acme/design-system"
  },
  "block": { "left-pad": "Write it yourself." },
  "allow": ["ts-node"]
}
```

Publish it where your other packages live. *A private registry works: your package manager already knows how to read it.*

### 2. Follow it

In each project, add `@acme/plutot-config` to the dev dependencies, then name it in `plutot.config.ts`:

```ts
import { defineConfig } from 'plutot'

export default defineConfig({
  extends: ['@acme/plutot-config']
})
```

Your list wins over the default rules, and the last list wins over the others. A project can still add rules of its own, on top.

### 3. Change a rule once

Publish a new version. Each project takes it like any other update, by hand or with a tool such as Renovate or Dependabot, **in a diff that you can read**. Nothing changes behind your back.

A new rule blocks no install: the packages that a project already has stay, and `plutot check` lists them when you want to move.

> [!TIP]
> What would your list change in a project? Install the package there, then run `plutot check --list @acme/plutot-config`.

> [!WARNING]
> The list has to be installed, and named in the dev dependencies of the project. On a fresh clone, run a plain install before you add a package. In your CI, install the dependencies before `plutot check`.

## The fields of a replacement

`axios: 'fetch'` is enough. An object says more:

| Field       | What it does                                              |
| ----------- | --------------------------------------------------------- |
| `with`      | The replacement                                           |
| `why`       | The reason, in one or two sentences                       |
| `source`    | The page that says it                                     |
| `builtIn`   | `true` when the replacement needs no package              |
| `needs`     | The Node.js and the browsers that the replacement needs   |
| `otherwise` | The advice until the project has them                     |
| `allowFrom` | The hosts whose copy is fine, such as `cdn.sheetjs.com`   |

## A replacement that needs a recent version

*Temporal* is the new date API of JavaScript. Not every project can run it yet, so the rule names what it needs, and what to take until then.

```ts
replace: {
  moment: {
    with: 'Temporal',
    builtIn: true,
    needs: {
      node: '26',
      browsers: { chrome: '144', firefox: '139', safari: '27.3' }
    },
    otherwise: 'date-fns'
  }
}
```

plutot compares it with the versions of your project. [Check and CI](https://viclafouch.github.io/plutot/docs/check/#it-follows-your-versions) says where it reads them.
