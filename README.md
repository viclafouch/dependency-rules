# plutot

_Plutôt_ is French for “rather”: not `moment`, rather `Temporal`.

**Your AI agent installs `moment`. It reads why not, and what to use instead, 0.2 seconds later.**

```
$ pnpm add moment

✗ moment is not used in this project.
  Use instead: date-fns, as Temporal needs Node.js 26, Chrome 144, Firefox 139 and Safari 27.3
  Why: Moment is in maintenance mode and takes no new feature. Its own team advises new projects to pick something else.
  Source: https://momentjs.com/news/
```

You decide which packages your project uses. The install itself refuses the others, before anyone writes code on top of them.

## Try it on any project

It installs nothing in the project, and changes nothing:

```bash
npx plutot check       # or: pnpm dlx plutot check, bunx plutot check, aubx plutot check
```

`npx` stops in a project whose `devEngines` asks for another package manager: use the command of that one.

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

- npm 12, pnpm 10.20 (12.16 for pnpm 12), Bun 1.3.14 or aube 2, or later, for the whole team and the CI. The standalone pnpm 10 brings a Node.js that is too old.
- Node.js 22.18 or later, to run this package. The project that you check can target an older one.
- macOS or Linux. On Windows an install goes on, but some refusals are missing, those of `bun add` among them: run `plutot check` there

With another package manager, or an older one, only `check` works.

## Setup

At the root of a project that has its lockfile:

```bash
npx plutot init        # or: pnpm dlx plutot init, bunx plutot init, aubx plutot init
```

It checks that everything fits before it changes a file. Then commit what it wrote.

A tool that looks for unused files, such as knip or fallow, needs `plutot.config.ts` in its `entry`.

A Dockerfile that copies `package.json` and the lockfile alone needs one more file in the same `COPY`: `.npm-extension.mjs` for npm, `pnpm-workspace.yaml` for pnpm.

To take plutot out, remove the package, `plutot.config.ts`, and what `init` wrote:

| | |
| ---- | --- |
| npm | `.npm-extension.mjs` |
| pnpm | `plutot` in `configDependencies` and `pnpmfile`, in `pnpm-workspace.yaml` |
| Bun | `[install.security]` in `bunfig.toml` |
| aube | `plutot.scanner.mjs`, and `securityScanner` in the workspace file |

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

`allowIn` takes the folders of workspaces, such as `apps/legacy` or `apps/*`. A rule names one package, or a whole scope such as `@acme/*`.

## Security

This package runs inside your installs, so here is all that it can do.

- **Nothing changes by itself.** Your lockfile pins one version and its hash. A new one comes in when you update it, in a diff that you review.
- **It only says no.** It has no install script and no dependency. The hooks that it gives to pnpm read the lockfile and leave it as it is, and a test keeps it so.
- **It starts two programs**: `git`, to read your last commit, and `ps`, to read the command that you typed.
- **It is offline**, unless you extend a list with `@latest`. That one downloads a JSON file from this repository. It is data, never code: it can refuse a package or word an advice, and nothing else. An agent reads that advice, so stay on `recommended` and `opinionated` if you want to review each change.
- **It deletes one thing**: the refused package that the same install has just put in `node_modules`.
- **You can check where it comes from.** Since 1.0.0, GitHub Actions builds and publishes each version, with a [provenance](https://docs.npmjs.com/generating-provenance-statements) that `npm audit signatures` verifies.

`plutot.config.ts` is code of your project, like the config of a linter: `plutot check` runs it. Read it first in a repository that you do not trust.

## Benchmark

|      | A refusal | An install, without the rules | With the rules |
| ---- | --------: | ----------------------------: | -------------: |
| Bun  |     83 ms |                         17 ms |          61 ms |
| aube |    146 ms |                         15 ms |          15 ms |
| pnpm |    155 ms |                         19 ms |          71 ms |
| npm  |    244 ms |                        212 ms |         240 ms |

Median of 11 runs in a repository of 52 workspaces, on an Apple M3 Pro. The install has nothing new to add. Run it with `pnpm benchmark`.

Most of the difference is the package manager that starts JavaScript, the only language that it takes here. On a small project, an empty hook brings pnpm to 67 ms, and plutot to 69 ms.

## CI

An install checks what is new since the last commit. This command checks everything:

```bash
npx plutot check
```
