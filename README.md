# plutot

_Plutôt_ is French for “rather”: not `moment`, rather `Temporal`.

**Your AI agent installs `moment`. It reads why not, and what to use instead, 0.2 seconds later.**

```
$ pnpm add moment

✗ moment is not used in this project.
  Use instead: date-fns, or Temporal from Node.js 26, Chrome 144, Firefox 139 and Safari 27.3
  Why: Moment is in maintenance mode and takes no new feature. Its own team advises new projects to pick something else.
  Source: https://momentjs.com/news/
```

You decide which packages your project uses. The install itself refuses the others, before anyone writes code on top of them.

## Try it on any project

It installs nothing in the project, and changes nothing:

```bash
npx plutot check
```

It works with every package manager, Yarn included. The list follows your project: with Node.js 22, it never advises something that needs Node.js 26. It reads `engines`, `devEngines`, `.nvmrc` and your [browserslist](https://browsersl.ist).

What would you gain with newer versions?

```
$ npx plutot check --node 26 --browsers "last 1 version"

✗ temporal-polyfill
  Use instead: Temporal
```

- `--node 26`: as if you were on this Node.js.
- `--browsers`: any query of browserslist, such as `"chrome 120, firefox 121, safari 17.2"`, `"last 2 years"` or `"baseline 2024"`. The usage in a country and `supports` need browserslist in your project.
- `--list opinionated`: another list. It can be repeated.

## Requirements

- npm 12, pnpm 10.20 (12.16 for pnpm 12), Bun 1.3.14 or aube 2, or later
- Node.js 22.18 or later, to run this package. The project that you check can target an older one.
- macOS or Linux: Windows is not tested yet

With another package manager, or an older one, only `check` works.

## Setup

At the root of a project that has its lockfile:

```bash
npx plutot init
```

## Config

```ts
// plutot.config.ts
import { defineConfig } from 'plutot'

export default defineConfig({
  extends: ['recommended'],
  rules: {
    axios: { use: 'fetch', why: 'Our API client is built on fetch.' },
    moment: { allowIn: ['apps/legacy'] },
    rimraf: 'off',
    glob: { use: 'node:fs', needs: { node: '22.17' }, otherwise: 'tinyglobby' }
  }
})
```

- [`recommended`](recommended.json): packages that are deprecated, abandoned, renamed, or that the platform replaces.
- [`opinionated`](opinionated.json): the choices of the author, on top. TanStack first, then tools written in Rust.
- `recommended@latest` and `opinionated@latest` read the list again on GitHub each time a new package comes in.

Every rule says why, and links its source. A rule with `needs` waits until your Node.js and your browsers have the replacement. Until then, it advises `otherwise`, or says nothing.

## Benchmark

|      | A refusal | An install, without the rules | With the rules |
| ---- | --------: | ----------------------------: | -------------: |
| Bun  |    106 ms |                         19 ms |          70 ms |
| aube |    188 ms |                         17 ms |          17 ms |
| pnpm |    232 ms |                         22 ms |          88 ms |
| npm  |    292 ms |                        226 ms |         298 ms |

Median of 11 runs in a repository of 52 workspaces, on an Apple M3 Pro. The install has nothing new to add. Run it with `pnpm benchmark`.

## CI

An install checks what is new since the last commit. This command checks everything:

```bash
npx plutot check
```
