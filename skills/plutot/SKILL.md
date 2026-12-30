---
name: plutot
description: Checks npm packages against the rules of a project, and names what to use instead, remove or update. Use before you add or recommend a package, when an install says that one "is not used in this project", to audit or update the dependencies of a repository, or when the user wants to ban a package or allow it again.
license: MIT
compatibility: Needs Node.js 22.18 or later, in a project with a package.json
---

# plutot

Run it with the package manager of the project, which its lockfile names: `npx plutot`, `pnpm dlx plutot`, `bunx plutot`, `aubx plutot` or `yarn dlx plutot` (Yarn 2 or later). `npx` fails when `devEngines` asks for another one, and a hook can block it too. A project that has it installed has its own copy, `node_modules/.bin/plutot`: take that one, from the root, as `pnpm exec` can run an install first.

## Before you add a package

Start from the whole list. When a task needs several packages, such as a new app, name every one that you plan to add, and check them in one command, before the first install:

`plutot check zod hono drizzle-orm dayjs`

It says which of them a rule refuses, and what to use instead. It answers for the root of the project first, then for the workspaces that differ, and `Allowed in` lists the folders where the package may still go. A `✓` means that no rule refuses it: whether it is a good choice is still yours to judge.

## The project approves each new package

With `newPackages: 'ask'`, the maintainer keeps control of what comes in, and wants to know. The message says that the project "approves each new package".

1. Drop the packages that the platform, or a package that is already there, can do without.
2. Ask the user about all the others **in one call of your question tool**, before you install any of them: `AskUserQuestion` in Claude Code, `AskQuestion` in Cursor, `request_user_input` in Codex, `ask_user` in Copilot CLI. It opens a window and notifies them, when a plain message can be missed. Let them pick several answers, one for each package, with what it is for. When the tool takes fewer answers than you have packages, group those that go together, such as an ORM and its command line, or split them into several questions of the same call. With no such tool, as in a subagent, end your turn with the one question.
3. Add the names that they accept to `allow` in `plutot.config.ts`, then install them together.
4. Do without the ones that they refuse, or offer another way.

A package that you discover later takes a new question. Gather those too, rather than ask one by one.

## An install was refused

The maintainer decided this, and the message is the answer. Everything else in the project stays as it is.

1. Take the package out of each file that the message names.
2. Do the job with the replacement. When the project already has a package that does it, take that one.
3. Run the install again. It ends without a refusal.

A rule speaks of the latest versions. When the project is too old for the replacement, such as `glob` 7 for the types that `glob` 9 brings, the upgrade is part of the answer: offer it to the user, with what it would break.

When the replacement cannot do the job, tell the user what is missing, and wait: lifting a rule or skipping the check is their decision.

## Audit a repository

1. Run `plutot check`. It changes nothing, and exits with 1 when it finds something.
2. For each package it lists, find the imports, the scripts, the config and the plugins that use it. plutot reads only the names, so the real work shows only there. It also reads only the workspaces: a folder outside them, such as an example, takes its own run.
3. Report every package of the list in a table: what it does here, the replacement that fits, and the work, from tiny to large. Start with those that need no new package. Name the upgrades that a replacement needs, and what each one lets the project remove. Say so when a replacement does not fit this project.
4. Let the user choose what to replace, and whether to set plutot up.

To see what an upgrade would bring, name the versions that the project could move to, such as `plutot check --node 26 --browsers "last 1 version"`.

## Set it up

Once the user agrees, run `plutot init` at the root, beside the lockfile. It adds a dev dependency, `plutot.config.ts` (`.mts` without `"type": "module"`) and one setting of the package manager, then runs an install. It is done once it prints `✓ Each install now follows`, and all that it wrote is in the commit. The packages that the project already has stay.

## Write a rule

When the user corrects your choice of a package, offer to make it a rule, so that no agent picks it again:

```ts
// plutot.config.ts
export default defineConfig({
  replace: {
    axios: { with: 'fetch', why: 'Our API client is built on fetch.' }
  },
  block: { lodash: 'We write these helpers ourselves.' },
  allow: [{ name: 'ts-node', why: 'NestJS needs it.' }],
  overrides: [{ workspaces: ['apps/legacy'], allow: ['moment'] }]
})
```

`replace` names what to use instead, `block` says why nothing replaces it, `allow` lets in a package that another rule refuses, by its name alone or with a reason, and `overrides` does it for some folders alone. A key is the exact name of a package or a whole scope such as `@acme/*`, so `lodash` and `lodash-es` take one line each, and the exact name wins over the scope. With `newPackages: 'ask'`, every new package needs its name in `allow`.

When several projects need the same rule, offer a shared list: a package with one JSON file, named in `extends`. https://viclafouch.github.io/plutot/docs/config.md

Then run `plutot check axios`: it shows the rule as the next agent will read it. A package that the last commit still lists counts as one that the project has: once it is taken out, the refusal starts with the next commit.

Every field of a rule: https://viclafouch.github.io/plutot/docs/config.md
