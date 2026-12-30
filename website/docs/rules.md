# Refuse a package

Your rules live in `plutot.config.ts`, at the root of the project. **Three words say it all**: `replace`, `block` and `allow`.

<!-- config -->

An empty config works too: plutot starts with [facts](https://viclafouch.github.io/plutot/packages/) that everybody can check, and yours come on top.

## The three words

| Word | What it does |
| ---- | ------------ |
| `replace` | Refuses a package, and names what to use instead |
| `block` | Refuses a package that nothing replaces, and says why |
| `allow` | Lets a package in, whatever another rule says |

Each one takes the name of a package, or a whole scope such as `@acme/*`. **The name wins over its scope**: with the config above, `@acme/icons` comes in, and the rest of `@acme` does not. Your config wins over the facts.

> [!WARNING]
> `eslint-*` is not a scope. plutot stops and tells you, so that a rule never fails in silence. It also stops when one package is in two of the words.

## Approve each new package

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

With no `allow`, no new package comes in at all.

These need no approval: the packages that the last commit has anywhere in the repository, your own workspaces and folders, and what an approved package brings with it. A whole scope does not lift a fact: with `@types/*`, plutot still tells you that `@types/glob` is useless.

> [!TIP]
> An agent can edit this file too. To approve each name yourself, protect `plutot.config.ts` with a `CODEOWNERS` file.

## One folder alone

```ts
overrides: [
  { workspaces: ['apps/legacy'], allow: ['moment'] },
  { workspaces: ['apps/*'], replace: { jsdom: 'the browser mode of Vitest' } }
]
```

An override takes the same three words, for the workspaces that it names. The last one wins.

## What makes a fact

A package enters the facts of plutot only when everybody can check the reason:

1. **Its author says stop.** It is deprecated, archived or renamed, on its own page.
2. **The platform does the whole job**, or the framework that you already have. The rule names the Node.js and the browsers that it takes.
3. **Nobody looks after it.** It has had no release for three years.

A rule speaks of the *latest* versions. When the replacement came with a version of a package, the rule names it, so that a project that is behind [knows what to update](https://viclafouch.github.io/plutot/docs/clean/).

The replacement has to hold too: maintained, not deprecated, and with no known security hole.

*Faster*, *smaller* and *nicer* are good reasons, and people argue about them. They make an **opinion**, so they belong in *your* rules, or in [the list of your team](https://viclafouch.github.io/plutot/docs/share/).

The facts change when you update plutot. `recommended: 'latest'` downloads them again each time a new package comes in, and `recommended: false` turns them off.

## What a replacement can say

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

## A replacement that waits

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

plutot compares it with the versions of your project. [Remove and update](https://viclafouch.github.io/plutot/docs/clean/) says where it reads them.
