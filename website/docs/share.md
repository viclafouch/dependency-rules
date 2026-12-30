# Share your rules

You have several projects, and the same rules for all of them. Write them **once**, in a package, and let each project follow it. It works for a company, a team, or one person.

## 1. Make the package

It holds two files. The rules are plain data, so there is nothing to build.

```json
{
  "name": "@acme/plutot-config",
  "version": "1.0.0",
  "exports": "./rules.json",
  "files": ["rules.json"]
}
```

And `rules.json`, with [the same three words as your config](https://viclafouch.github.io/plutot/docs/rules/):

```json
{
  "replace": {
    "axios": {
      "with": "@acme/http",
      "why": "Our client adds the login and the retries."
    },
    "styled-components": "@acme/design-system"
  },
  "block": { "left-pad": "Write it yourself." },
  "allow": ["ts-node"]
}
```

Publish it where your other packages live. *A private registry works: your package manager already knows how to read it.*

## 2. Follow it

In each project, add `@acme/plutot-config` to the dev dependencies, then name it in `plutot.config.ts`:

```ts
import { defineConfig } from 'plutot'

export default defineConfig({
  extends: ['@acme/plutot-config']
})
```

Your list wins over the facts of plutot, and the last list wins over the others. A project can still add rules of its own, on top.

## 3. Change a rule once

Publish a new version. Each project takes it like any other update, by hand or with a tool such as Renovate or Dependabot, **in a diff that you can read**. Nothing changes behind your back.

A new rule blocks no install: the packages that a project already has stay, and `plutot check` lists them when you want to move.

> [!TIP]
> What would your list change in a project? Install the package there, then run `plutot check --list @acme/plutot-config`.

> [!WARNING]
> The list has to be installed, and named in the dev dependencies of the project. On a fresh clone, run a plain install before you add a package. In your CI, install the dependencies before `plutot check`.
