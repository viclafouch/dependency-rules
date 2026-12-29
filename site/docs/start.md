# Get started

A **package** is a box of ready-made code that your project orders. An AI orders *from memory*, so it often asks for old boxes. plutot checks each new one during the install.

<!-- swap:request:fetch -->

## Look first

This lists the packages to replace in your project.

<!-- commands:check -->

> [!TIP]
> It installs nothing and changes nothing. You can run it on any project, right now.

## Set it up

Run this at the root of the project, beside the lockfile.

<!-- commands:init -->

It adds plutot to your dev dependencies, and writes `plutot.config.ts` with one setting for your package manager. *A project with no `"type": "module"` gets `plutot.config.mts`.*

> [!IMPORTANT]
> Commit all of it. The rules then work for your whole team, and for every agent.

The packages that you already have stay. From now on, a new one that breaks a rule is refused.

## What your AI reads

<!-- refusal -->

The answer comes at the second it makes the mistake, so it has nothing to learn before.
