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

<p align="center">
  <a href="https://viclafouch.github.io/plutot/docs/">Docs</a> ·
  <a href="https://viclafouch.github.io/plutot/packages/">Every package</a> ·
  <a href="https://viclafouch.github.io/plutot/llms.txt">llms.txt</a>
</p>

**Decide which packages get installed.** You write your choices once. When an AI agent, a teammate or you add a package that you refused, the install fails, and the error names the one to use instead.

It works with **npm**, **pnpm**, **Bun** and **aube**. _Plutôt_ is French for “rather”: not this one, rather that one.

## Describe the app, not the stack

**Before**, your stack is in every prompt, and one that forgets it brings back the wrong package:

```text
Build a booking app for my hotel with Drizzle and Tailwind. Do not use Prisma, axios or
styled-components. Guests pick their dates, pay online and get an email.
```

```text
Add a page to cancel a booking. Remember: Drizzle, Tailwind, and no axios.
```

**After**, you say what you want:

```text
Build a booking app for my hotel. Guests pick their dates, pay online and get an email.
```

```text
Add a page to cancel a booking.
```

Your choices are in one file of the project:

```ts
// plutot.config.ts
import { defineConfig } from 'plutot'

export default defineConfig({
  extends: ['recommended'],
  rules: {
    prisma: { use: 'drizzle-orm' },
    '@prisma/client': { use: 'drizzle-orm' },
    'styled-components': { use: 'tailwindcss' },
    axios: { use: 'fetch', why: 'Our API client is built on fetch.' }
  }
})
```

An agent that forgets them reads this, corrects itself, and goes on:

```diff
$ npm install axios

- ✗ axios is not used in this project.
+   Use instead: fetch
    Why: Our API client is built on fetch.
```

An instruction can get lost in a long context, _a failed install cannot_.

## Start with your agent

Paste this to Claude Code, Codex, Cursor, Copilot or Gemini CLI. It looks, explains, and waits for your yes:

```text
Audit the packages of this repository with plutot. Read https://viclafouch.github.io/plutot/llms.txt, then run its check with the package manager of this repository: it changes nothing. Tell me in plain words what it found, which packages need no replacement to install, what replaces the others, which updates would let more of them go, and how much work each change is. Ask me before you set it up, or replace or update anything.
```

Then teach it for good, with the [skill](skills/plutot/SKILL.md):

```bash
npx skills add viclafouch/plutot
```

From there, plain words are enough:

| You say | Your agent |
| --- | --- |
| “Add a date picker.” | asks plutot about a package before it adds it, and takes the one that you chose |
| “Clean up our dependencies.” | lists what to remove, replace or update, with the work that each one takes |
| “What could we drop with Node.js 26?” | runs the check as if you were already there |
| “Never use lodash again.” | offers to write the rule, so that no agent picks it again |

## Or look yourself

It lists what to remove, replace and update in your project. It installs nothing, and changes nothing:

```bash
npx plutot check        # npm
pnpm dlx plutot check   # pnpm
bunx plutot check       # Bun
aubx plutot check       # aube
yarn dlx plutot check   # Yarn 2 or later, else npx
```

```text
For Node.js 26.0, Chrome 159, Firefox 162, Safari 27.3

✗ object-assign
  Use instead: Object.assign()
  Why: JavaScript has it built in, and every browser supports it.
  Source: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/assign

✗ @types/glob
  Use instead: the types of the package itself, from version 9
  Why: glob has had its own types since version 9. In a project on an older one, update glob first, then remove this package.
  Source: https://www.npmjs.com/package/@types/glob

2 to replace. 1 of them needs no new package: Node.js or the browser does the job.
```

The best replacement is often no package at all. plutot reads the Node.js and the browsers that you support, and [waits, or names another package](https://viclafouch.github.io/plutot/docs/clean/), when the best choice is too recent for you.

| Ask | Answer |
| --- | --- |
| `plutot check moment` | May I add this one? |
| `plutot check --node 26 --browsers "last 1 version"` | What would an upgrade let me remove? |
| `plutot check --base origin/main` | Does this branch add a refused package? Made for [your CI](https://viclafouch.github.io/plutot/docs/ci/) |

## Set it up

At the root of the project, beside the lockfile:

```bash
npx plutot init
```

Commit what it wrote, and the rules follow the project, for your whole team and every agent. The packages that you already have stay.

An install can still skip them, with `ignore-scripts` in npm for example, and Yarn has no place to check one. [A line in your CI](https://viclafouch.github.io/plutot/docs/ci/), or in a Git hook, stops the last ones.

## Make it yours

A project follows lists, then its own rules. The last one wins.

| List | What is in it |
| --- | --- |
| [`recommended`](rules/recommended.json) | **Facts** that everybody can check: deprecated, abandoned, renamed, or built into the platform. On by default |
| `@acme/plutot-config` | **Yours**: a small package that all your projects follow. [Share your rules](https://viclafouch.github.io/plutot/docs/share/) |

Every rule of `recommended` has a reason and a source. Keep a package in one folder, refuse a whole scope, or let one in that a list refuses:

```ts
rules: {
  moment: { allowIn: ['apps/legacy'] },
  '@acme-legacy/*': { use: '@acme/ui' },
  'ts-node': 'allow'
}
```

Or turn it around, and let in **only what you approved**. For any other package, your agent has to ask you:

```ts
allowOnly: ['zod', 'hono', '@types/*']
```

[Everything that a rule can say](https://viclafouch.github.io/plutot/docs/rules/)

> [!WARNING]
> **[`viclafouch/opinionated`](rules/viclafouch/opinionated.json) is my taste, and not advice.** It is off, and it refuses excellent packages only because I like another one. I am nobody to tell you which library is better. Read it out of curiosity, then write [your own list](https://viclafouch.github.io/plutot/docs/share/).

## Good to know

- **It runs on** Node.js 22.18 or later, on macOS and Linux, with npm 12, pnpm 10.20 (12.16 for pnpm 12), Bun 1.3.14 or aube 2. Your project can target an older Node.js. [On Windows](https://viclafouch.github.io/plutot/docs/questions/#which-versions-does-it-need), some refusals are missing.
- **It brings no other package**, and runs inside your installs: [here is all that it can do](SECURITY.md).
- **Something is wrong?** [Docker, a fresh clone, knip, or how to take it out](https://viclafouch.github.io/plutot/docs/questions/).

A rule is missing or wrong? [Suggest it](https://github.com/viclafouch/plutot/issues/new?template=rule.yml), or read [how to contribute](CONTRIBUTING.md).

MIT © [Victor de la Fouchardiere](https://github.com/viclafouch)
