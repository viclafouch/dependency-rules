# Config

`plutot.config.ts` is one file at the root of your project. It says which packages may come in. `plutot init` creates it for you.

**Every field is optional.** This one is enough to start, as plutot already has [default rules](https://viclafouch.github.io/plutot/rules/):

```ts
// plutot.config.ts
import { defineConfig } from 'plutot'

export default defineConfig({})
```

| You want to | Field |
| ----------- | ----- |
| Use one package rather than another | [`replace`](#replace) |
| Refuse a package, with nothing instead | [`block`](#block) |
| Let in a package that a rule refuses | [`allow`](#allow) |
| Say yes to each new package yourself | [`newPackages`](#newpackages) |
| Have other rules in one folder | [`overrides`](#overrides) |
| Turn the default rules off | [`recommended`](#recommended) |
| Share your rules between projects | [`extends`](#extends) |

## replace

**Not this package, rather that one.** Your project uses `fetch`, and your agent installs `axios` out of habit. With this field, the install fails, and the message tells your agent to use `fetch`.

```ts
export default defineConfig({
  replace: {
    // Not this one: rather that one
    axios: 'fetch',

    // The same, with a reason
    prisma: {
      with: 'drizzle-orm',
      why: 'Our schema is in Drizzle.'
    },

    // Every package that starts with @acme-old/
    '@acme-old/*': '@acme/ui'
  }
})
```

Your agent then reads:

```text
✗ axios is not used in this project.
  Use instead: fetch
```

What you write after the name is a text, for a person or an agent to read. It can be a package, or a sentence such as `'the Button of our design system'`.

## block

**Not this package, and nothing instead.** Use it when there is no replacement to name. The reason is required: without it, nobody knows what to do next.

```ts
export default defineConfig({
  block: {
    // The package: the reason
    lodash: 'We write these helpers ourselves.',

    // Every package that starts with @acme-old/
    '@acme-old/*': 'We are leaving these.'
  }
})
```

## allow

**This package may come in, although a rule refuses it.** The rule can be a default one, one of a shared list, or one of yours such as `@acme-old/*`.

```ts
export default defineConfig({
  block: {
    '@acme-old/*': 'We are leaving these.'
  },
  allow: [
    // The name alone
    '@acme-old/icons',

    // The same, with a reason
    { name: 'ts-node', why: 'NestJS needs it.' },

    // Every package that starts with @types/
    '@types/*'
  ]
})
```

**The exact name wins**, whoever wrote it. Here `@acme-old/icons` comes in, and the rest of `@acme-old` does not. In the same way, `@types/*` leaves `@types/glob` out, as a default rule has its exact name: write `'@types/glob'` to let it in.

The reason is for the next person, and the next agent: `plutot check ts-node` prints it, so nobody removes the package by mistake.

> [!WARNING]
> The star works after an `@name/` alone. plutot stops at `eslint-*`, and tells you. It also stops when one package is in two of these three fields.

## newPackages

**What happens to a package that no rule names?** By default it comes in. An agent that builds a page can add five of them before you notice. With `'ask'`, you keep control, and you know what comes in.

```ts
export default defineConfig({
  // 'allow'  It comes in, unless a rule refuses it.
  //          This is the default.
  // 'ask'    It waits until you say yes.
  newPackages: 'ask',

  // The packages that you have said yes to
  allow: ['zod', 'hono', '@types/*']
})
```

You ask your agent for a booking page. With `'ask'`:

1. It lists **every package that it plans to add**, and checks them all at once.
2. It asks you **one question for all of them**, and not one by one. plutot tells it to open its question tool, the window where an agent lets you pick an answer, so you are notified.
3. It adds the names that you accept to `allow`, and installs them.

| Your agent wants | What happens |
| ---------------- | ------------ |
| `zod` | It comes in, as it is in `allow` |
| `dayjs` | It waits for your yes |
| `moment` | It is refused, as a default rule names what to use instead |

With `'ask'` and no `allow`, nothing new comes in at all.

You are never asked about the packages that the last commit has anywhere in the repository, about your own workspaces and folders, or about what an accepted package brings with it.

> [!TIP]
> An agent can also edit this file. To be the only one who can, protect `plutot.config.ts` with a `CODEOWNERS` file. The [skill](https://viclafouch.github.io/plutot/docs/agents/#install-the-skill) teaches your agent to ask once, and to ask early.

## overrides

**Other rules, for some folders alone.** An old app of your monorepo still needs `moment`, and you do not want it anywhere else.

```ts
export default defineConfig({
  overrides: [
    {
      // 'apps/legacy'  This folder
      // 'apps/*'       Every folder inside apps
      // '*'            Every folder
      workspaces: ['apps/legacy'],

      // The same three fields as above
      allow: ['moment']
    },
    {
      workspaces: ['apps/web', 'apps/admin'],
      replace: { jsdom: 'vitest' },
      block: { express: 'No server here.' }
    }
  ]
})
```

A folder is one of your **workspaces**: it has its own `package.json`. When two overrides speak of the same package, the last one wins.

## recommended

**The default rules of plutot**: [packages](https://viclafouch.github.io/plutot/rules/) that are deprecated, abandoned, renamed, or built into the platform. For the same name, your own rules win over them.

```ts
export default defineConfig({
  // true      Those of the plutot that you have.
  //           This is the default.
  // 'latest'  The newest, with no update of plutot.
  //           It downloads them when a package
  //           comes in.
  // false     No default rule: yours alone.
  recommended: true
})
```

## extends

**The same rules in several projects.** You write them once, in a small package, and each project follows it.

```ts
export default defineConfig({
  // The names of the packages that hold your rules.
  // The last one wins over the others.
  extends: ['@acme/plutot-config']
})
```

For the same name, your list wins over the default rules, and what a project writes itself wins over your list.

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

And `rules.json`, with `replace`, `block` and `allow`:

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

In each project, add `@acme/plutot-config` to the dev dependencies, then name it in `extends`.

### 3. Change a rule once

Publish a new version. Each project takes it like any other update, by hand or with a tool such as Renovate or Dependabot, **in a diff that you can read**. Nothing changes behind your back.

A new rule blocks no install: the packages that a project already has stay, and `plutot check` lists them when you want to move.

> [!TIP]
> What would your list change in a project? Install the package there, then run `plutot check --list @acme/plutot-config`.

> [!WARNING]
> The list has to be installed, and named in the dev dependencies of the project. On a fresh clone, run a plain install before you add a package. In your CI, install the dependencies before `plutot check`.

## Every field of a replacement

`axios: 'fetch'` is enough most of the time. An object says more, and only `with` is required:

```ts
export default defineConfig({
  replace: {
    moment: {
      // What to use instead. Required.
      with: 'Temporal',

      // The reason, in one or two sentences
      why: 'JavaScript has its own dates now.',

      // The page that says it
      source: 'https://momentjs.com/news/',

      // true   Nothing to install: Node.js or
      //        the browser has it.
      // false  It is a package.
      //        This is the default.
      builtIn: true,

      // The versions that have the replacement.
      // The rule waits until you run them.
      needs: {
        node: '26',
        browsers: {
          chrome: '144',
          firefox: '139',
          safari: '27.3'
        }
      },

      // What to use until then. Without it,
      // the package comes in for now.
      otherwise: 'date-fns',

      // The websites whose copy is fine
      allowFrom: ['cdn.example.com']
    }
  }
})
```

plutot reads the versions of your project by itself. [Check and CI](https://viclafouch.github.io/plutot/docs/check/#it-follows-your-versions) says where.
