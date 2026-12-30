<p align="center">
  <a href="https://viclafouch.github.io/plutot/">
    <img alt="Decide which packages get installed: moment is refused, use Temporal instead" src="https://raw.githubusercontent.com/viclafouch/plutot/main/.github/assets/banner.png">
  </a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/plutot"><img alt="npm" src="https://img.shields.io/npm/v/plutot?color=c4122f&label=npm"></a>
  <a href="https://github.com/viclafouch/plutot/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/viclafouch/plutot/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/npm/l/plutot?color=1f2650"></a>
</p>

**Decide which packages get installed.** A guardrail for your AI agents, and for your team. When one of them adds a package that you refused, the install fails, and the error names the one to use instead:

```diff
$ npm install moment   # in a project on Node.js 26 and the browsers of 2026

- ✗ moment is not used in this project.
+   Use instead: Temporal
    Why: Its team calls it a legacy project in maintenance mode, and accepts no new feature. A few packages still ask for it, such as react-datetime.
    Source: https://momentjs.com/news/
```

An instruction can get lost in a long context, *a failed install cannot*. Describe the app in your prompt, and leave the stack to the guardrail.

It also helps you **remove and update**. It reads which Node.js and which browsers you support, and tells you the packages that they made useless. When only a newer version stands in the way, it names that version.

It works with **npm**, **pnpm**, **Bun** and **aube**. _Plutôt_ is French for “rather”: not this one, rather that one.

## 🤖 For your agent

Paste this to Claude Code, Codex, Cursor, Copilot or Gemini CLI. It looks, explains, and waits for your yes:

```text
Audit the packages of this repository with plutot. Read https://viclafouch.github.io/plutot/llms.txt, then run its check with the package manager of this repository: it changes nothing. Tell me in plain words what it found, which packages need no replacement to install, what replaces the others, which updates would let more of them go, and how much work each change is. Ask me before you set it up, or replace or update anything.
```

Or teach it for good, with the [skill](skills/plutot/SKILL.md):

```bash
npx skills add viclafouch/plutot
```

📖 [Docs](https://viclafouch.github.io/plutot/docs/) · [Every package](https://viclafouch.github.io/plutot/packages/) · [llms.txt](https://viclafouch.github.io/plutot/llms.txt)

## 👀 Or try it yourself

Run it with the package manager of your project. It lists what to remove, what to replace and what to update for it, and changes nothing:

```bash
npx plutot check        # npm
pnpm dlx plutot check   # pnpm
bunx plutot check       # Bun
aubx plutot check       # aube
yarn dlx plutot check   # Yarn 2 or later, else npx
```

> [!TIP]
> `npx` fails when your project asks for another package manager in `devEngines`. Every `check` below works with each of the five.

One package that you are about to add?

```bash
npx plutot check moment
```

## 🧹 Remove what you no longer need, and update the rest

The best replacement is often no package at all. At the end, `check` counts those that need no new package:

```text
5 to replace. 3 of them need no new package: Node.js or the browser does the job.
```

The advice fits your project: plutot reads `engines`, `.nvmrc` and your browserslist, and waits when the replacement is too recent. What would a newer Node.js let you remove?

```bash
npx plutot check --node 26 --browsers "last 1 version"
```

A rule can also ask for a newer version of a package that you have. `glob` ships its own types since version 9: on `glob` 7, update it, and `@types/glob` goes away.

## 🚀 Set it up

At the root of the project, beside the lockfile:

```bash
npx plutot init
git add --all && git commit -m "chore: add plutot"
```

From now on, each install follows `plutot.config.ts` (`.mts` in a project with no `"type": "module"`). The packages that you already have stay.

## ✍️ Write your rules

```ts
// plutot.config.ts
import { defineConfig } from 'plutot'

export default defineConfig({
  extends: ['recommended'],
  rules: {
    // Refuse a package, and say why
    axios: { use: 'fetch', why: 'Our API client is built on fetch.' },

    // Refuse a whole scope
    '@radix-ui/*': { use: '@base-ui/react' },

    // Keep a package in some workspaces
    moment: { allowIn: ['apps/legacy'] },

    // Lift a rule
    'ts-node': 'off',

    // Wait until the project can run the replacement
    glob: { use: 'node:fs', needs: { node: '22.17' }, otherwise: 'tinyglobby' }
  }
})
```

| List | What is in it |
| --- | --- |
| [`recommended`](recommended.json) | **Facts** that everybody can check: deprecated, abandoned, renamed, or built into the platform. On by default |
| [`viclafouch/opinionated`](viclafouch/opinionated.json) | **My opinion**, off by default: native first, then TanStack, then tools written in Rust. Many packages that it replaces are excellent |
| `@acme/plutot-config` | **Yours**: a small package that all your projects follow. [Share your rules](https://viclafouch.github.io/plutot/docs/share/) |

The last list wins, and your own rules win over them all. Every rule of the first two has a reason and a source.

> [!NOTE]
> `recommended@latest` and `viclafouch/opinionated@latest` download the list from GitHub each time a new package comes in.

## ✅ In your CI, or in a Git hook

Fail a branch that adds a refused package, and leave the old ones alone:

```bash
npx plutot check --base origin/main
```

No pull requests, or no CI? This looks at what you added since your last commit. Put it in a Git hook:

```bash
npx plutot check --base HEAD
```

Or fail as long as one is left, old or new:

```bash
npx plutot check
```

In GitHub Actions, the refusals also show on their lines of the `package.json`.

<details>
<summary>A complete job for GitHub Actions</summary>

```yaml
name: plutot
on: pull_request

jobs:
  plutot:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - run: npx --yes --force plutot check --base "origin/${{ github.base_ref }}"
```

It works with every package manager. [GitLab, the other CIs, and a push straight to `main`](https://viclafouch.github.io/plutot/docs/ci/) are in the docs.

</details>

## 🧰 Options of `check`

| Option | |
| --- | --- |
| `--base origin/main` | Only what is new since the branch was created from this one |
| `--node 26` | As if the project ran on this Node.js |
| `--browsers "last 2 years"` | As if it supported these browsers, such as `"chrome 120"` or `"baseline 2024"` |
| `--list recommended` | This list, instead of those of the config. It can be repeated |

## 🦀 Why not in Rust?

Because a pnpm install would save only **2 ms**. The package managers accept only a hook in JavaScript, and starting it is what costs:

| `pnpm install`, small project | |
| --- | ---: |
| With an empty hook | 67 ms |
| With plutot | 69 ms |

npm and Bun would save about 20 ms at most, and half of it is Git. In exchange, you can read all of its code, and there is no binary to trust.

<details>
<summary>The whole benchmark</summary>

| | A refusal | An install, without the rules | With the rules |
| --- | ---: | ---: | ---: |
| Bun | 83 ms | 17 ms | 61 ms |
| aube | 146 ms | 15 ms | 15 ms |
| pnpm | 155 ms | 19 ms | 71 ms |
| npm | 244 ms | 212 ms | 240 ms |

Median of 11 runs in a repository of 52 workspaces, on an Apple M3 Pro, with nothing new to install. Run it with `pnpm benchmark`.

</details>

## 📋 Good to know

<details>
<summary>Which versions does it need?</summary>

- npm 12, pnpm 10.20 (12.16 for pnpm 12), Bun 1.3.14 or aube 2, or later, for the whole team and the CI. The standalone pnpm 10 brings a Node.js that is too old.
- Node.js 22.18 or later, to run plutot. Your project can target an older one.
- macOS or Linux. On Windows an install goes on, but some refusals are missing, those of `bun add` among them.

`plutot check` works everywhere else, Yarn included. With your own shared list, run an install before it.

</details>

<details>
<summary>A refused package came in on a fresh clone</summary>

npm and aube call plutot once it is in `node_modules`. After `git clone`, run a plain install before you add a package. pnpm and Bun check from the first command.

</details>

<details>
<summary>My Docker image stops building</summary>

An image that copies `package.json` and the lockfile alone needs one more file in the same `COPY`: `.npm-extension.mjs` for npm, `pnpm-workspace.yaml` for pnpm. `init` names the Dockerfiles to change.

</details>

<details>
<summary>knip or fallow says that the config is unused</summary>

Add `plutot.config.ts` to their `entry`, and the package of your shared list to the dependencies that they ignore.

</details>

<details>
<summary>How do I take it out?</summary>

Remove the package, `plutot.config.ts`, and what `init` wrote:

- npm: `.npm-extension.mjs`
- pnpm: `plutot` in `configDependencies` and in `pnpmfile`, in `pnpm-workspace.yaml`
- Bun: `[install.security]` in `bunfig.toml`
- aube: `plutot.scanner.mjs`, and `securityScanner` in the workspace file

</details>

🔒 It runs inside your installs: [here is all that it can do](SECURITY.md).

💬 A rule is missing or wrong? [Suggest it](https://github.com/viclafouch/plutot/issues/new?template=rule.yml), or read [how to contribute](CONTRIBUTING.md).
