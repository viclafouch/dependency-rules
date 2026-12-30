# Get started

You decide which **packages** may come into your project. When your AI agent, a teammate or you add one that you refused, the install fails, and the message names the one to use instead.

<!-- swap -->

## Look first

This lists what to remove, replace or update in your project.

<!-- run plutot check -->

> [!TIP]
> It installs nothing and changes nothing. You can run it on any project, right now.

It answers like this. *Here, the project follows `recommended` and `viclafouch/opinionated`. It runs on Node.js 26 and the browsers of 2026. With `recommended` alone, only `moment`, `numeral` and `react-textarea-autosize` are refused.*

<!-- audit -->

A green line can be another package, or nothing at all: *a part of Node.js or of the browser that does the job*. It can also ask you to *update* a package that you already have. [Remove and update](https://viclafouch.github.io/plutot/docs/clean/) says more.

## Set it up

Run this at the root of the project, beside the lockfile.

<!-- run plutot init -->

It adds plutot to your dev dependencies, and writes `plutot.config.ts` with one setting for your package manager. *A project with no `"type": "module"` gets `plutot.config.mts`.*

Yarn cannot refuse a package during an install. With it, run `plutot check` [in your CI, or in a Git hook](https://viclafouch.github.io/plutot/docs/ci/).

> [!IMPORTANT]
> Commit all of it. The rules then hold for your whole team, and for every agent.

The packages that you already have stay. From now on, a new one that breaks a rule is refused.

## What your agent reads

<!-- refusal -->

Your agent sees this at the moment it makes the mistake, so it corrects itself and goes on. You have nothing to repeat in a prompt.

## Then, pick what you need

Each of these works without the others.

| You want to | Read |
| ----------- | ---- |
| Drop what an old project no longer needs | [Remove and update](https://viclafouch.github.io/plutot/docs/clean/) |
| Refuse a package of your choice, or let one in | [Refuse a package](https://viclafouch.github.io/plutot/docs/rules/) |
| Follow the same rules in several projects | [Share your rules](https://viclafouch.github.io/plutot/docs/share/) |
| Stop a refused package before it reaches `main` | [Check in your CI](https://viclafouch.github.io/plutot/docs/ci/) |
| Let your AI agent pick the right package | [Set up your AI agent](https://viclafouch.github.io/plutot/docs/agents/) |
