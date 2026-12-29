# Get started

You decide which **packages** may come into your project. When your AI adds one that you refused, the install fails, and the message names the one to use instead.

<!-- swap -->

## Look first

This lists the packages to replace in your project.

<!-- run plutot check -->

> [!TIP]
> It installs nothing and changes nothing. You can run it on any project, right now.

It answers like this. *Here, the project follows `recommended` and `viclafouch/opinionated`. It runs on Node.js 26 and the browsers of 2026. With `recommended` alone, only `moment`, `numeral` and `react-textarea-autosize` are refused.*

<!-- audit -->

A green line can be another package, or nothing at all: *a part of Node.js or of the browser that does the job*. [Clean your project](https://viclafouch.github.io/plutot/docs/clean/) says more.

## Set it up

Run this at the root of the project, beside the lockfile.

<!-- run plutot init -->

It adds plutot to your dev dependencies, and writes `plutot.config.ts` with one setting for your package manager. *A project with no `"type": "module"` gets `plutot.config.mts`.*

Yarn cannot refuse a package during an install. With it, run `plutot check` in the CI.

> [!IMPORTANT]
> Commit all of it. The rules then hold for your whole team, and for every agent.

The packages that you already have stay. From now on, a new one that breaks a rule is refused.

## What your AI reads

<!-- refusal -->

Your agent sees this at the moment it makes the mistake, so it corrects itself and goes on. You have nothing to repeat in a prompt.
