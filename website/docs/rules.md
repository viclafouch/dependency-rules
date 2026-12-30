# Refuse a package

One line refuses a package, one line lets it in. These lines are your **rules**, and they live in `plutot.config.ts`, at the root of the project.

<!-- config -->

## Start from a list

| List | What is in it |
| ---- | ------------- |
| `recommended` | **Facts.** A package that is deprecated, abandoned, renamed, or built into the platform. `init` turns it on |
| `@your-team/plutot-config` | **Your opinion**, in a package that all your projects follow. [Share your rules](https://viclafouch.github.io/plutot/docs/share/) |

Turn a list on by its name, in `extends`:

```ts
export default defineConfig({
  extends: [
    'recommended',
    '@your-team/plutot-config'
  ]
})
```

A list wins over the one before it, and your own rules win over them all. [See every package](https://viclafouch.github.io/plutot/packages/).

`recommended` changes when you update plutot. Add `@latest`, as in `recommended@latest`, to download it again each time a new package comes in.

## What makes a fact

A package enters `recommended` only when everybody can check the reason:

1. **Its author says stop.** It is deprecated, archived or renamed, on its own page.
2. **The platform does the whole job**, or the framework that you already have. The rule names the Node.js and the browsers that it takes.
3. **Nobody looks after it.** It has had no release for three years.

A rule speaks of the *latest* versions. When the replacement came with a version of a package, the rule names it, so that a project that is behind [knows what to update](https://viclafouch.github.io/plutot/docs/clean/).

The replacement has to hold too: maintained, not deprecated, and with no known security hole.

*Faster*, *smaller* and *nicer* are good reasons, and people argue about them. They make an **opinion**, so they belong in *your* rules, or in [the list of your team](https://viclafouch.github.io/plutot/docs/share/).

> [!CAUTION]
> plutot also ships `viclafouch/opinionated`, **the taste of its author, and not advice**. It is off, and it refuses excellent packages only because one person likes another one. Nobody should choose a library for that reason. [Read it](https://viclafouch.github.io/plutot/viclafouch/opinionated.json) out of curiosity, then write your own.

## What a rule can say

| Field       | What it does                                              |
| ----------- | --------------------------------------------------------- |
| `use`       | The replacement                                           |
| `why`       | The reason, in one or two sentences                       |
| `source`    | The page that says it                                     |
| `allowIn`   | The folders that keep the package, such as `apps/*`       |
| `allowFrom` | The hosts whose copy is fine, such as `cdn.sheetjs.com`   |
| `builtIn`   | `true` when the replacement needs no package              |
| `needs`     | The Node.js and the browsers that the replacement needs   |
| `otherwise` | The advice until the project has them                     |

Write `'allow'` in place of a rule to let the package in, whatever a list says. A rule names one package, or a whole scope such as `@acme/*`, and the name wins over its scope:

```ts
rules: {
  '@acme/*': { why: 'We are leaving these.' },
  '@acme/icons': 'allow'
}
```

> [!WARNING]
> `eslint-*` is not a scope. plutot stops and tells you, so that a rule never fails in silence.

## Let in only what you approved

By default, everything comes in but what a rule refuses. `allowOnly` turns it around: **nothing new comes in but what you name.**

```ts
export default defineConfig({
  extends: ['recommended'],
  allowOnly: ['zod', 'hono', '@types/*']
})
```

| Your agent adds | What happens |
| --------------- | ------------ |
| `zod` | It comes in, as it is in the list |
| `dayjs` | It is refused: your agent has to ask you, and you add it to the list if you agree |
| `moment` | It is refused, and the message names what to use instead |

An empty list, `allowOnly: []`, lets no new package in at all.

These always come in: the packages that the last commit has anywhere in the repository, your own workspaces and folders, and what an approved package brings with it.

A name in `allowOnly` wins over `recommended`, and a rule of yours wins over both. `'allow'` in your rules approves a package too, and so do `allowIn` and `allowFrom`, in your rules or in a list, for the folders and the hosts that they name. A whole scope does not lift a fact: with `@types/*`, plutot still tells you that `@types/glob` is useless.

> [!TIP]
> An agent can edit this file too. To approve each name yourself, protect `plutot.config.ts` with a `CODEOWNERS` file.

## A rule that waits

*Temporal* is the new date API of JavaScript. Not every project can run it yet, so the rule names what it needs, and what to take until then.

```ts
moment: {
  use: 'Temporal',
  builtIn: true,
  needs: {
    node: '26',
    browsers: { chrome: '144', firefox: '139', safari: '27.3' }
  },
  otherwise: 'date-fns'
}
```

plutot compares it with the versions of your project. [Remove and update](https://viclafouch.github.io/plutot/docs/clean/) says where it reads them.
