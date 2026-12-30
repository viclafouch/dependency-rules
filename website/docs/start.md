# Get started

You decide which **packages** may come into your project. When your AI agent, a teammate or you add one that you refused, the install fails, and the message names the one to use instead.

<!-- swap -->

## Look first

This lists what to remove, replace or update in your project.

<!-- run plutot check -->

> [!TIP]
> It installs nothing and changes nothing. You can run it on any project, right now.

It answers like this. *Here, the project has no rule of its own yet. It runs on Node.js 26 and the browsers of 2026.*

<!-- audit -->

A green line can be another package, or nothing at all: *a part of Node.js or of the browser that does the job*. It can also ask you to *update* a package that you already have. [Check and CI](https://viclafouch.github.io/plutot/docs/check/) says more.

## Set it up

Run this at the root of the project, beside the lockfile.

<!-- run plutot init -->

It adds plutot to your dev dependencies, and writes `plutot.config.ts` with one setting for your package manager. *A project with no `"type": "module"` gets `plutot.config.mts`.*

Yarn cannot refuse a package during an install. With it, run `plutot check` [in your CI, or in a Git hook](https://viclafouch.github.io/plutot/docs/check/#in-your-ci).

> [!IMPORTANT]
> Commit all of it. The rules then hold for your whole team, and for every agent.

The packages that you already have stay. From now on, a new one that breaks a rule is refused.

## What your agent reads

<!-- refusal -->

Your agent sees this at the moment it makes the mistake, so it corrects itself and goes on. You have nothing to repeat in a prompt.

## Then

- [Config](https://viclafouch.github.io/plutot/docs/config/): refuse a package of your choice, or let one in
- [Rules](https://viclafouch.github.io/plutot/rules/): everything that plutot refuses by default
- [Check and CI](https://viclafouch.github.io/plutot/docs/check/): clean an old project, and check each pull request
- [AI agents](https://viclafouch.github.io/plutot/docs/agents/): a prompt to copy, and a skill to install
