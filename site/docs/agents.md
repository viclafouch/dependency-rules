# Set up your AI agent

An instruction can be forgotten, *a failed install cannot*. The refusal shows in the terminal, where every agent already looks, so a refusal needs no setup.

<!-- agents -->

## Audit a repository

Which packages could you replace, or remove? Paste this to your agent. It looks, explains, and waits for your yes.

<!-- prompt -->

## Ask before you add

An agent can ask about a package before it installs it. It works in any project, with no setup.

<!-- run plutot check moment axios -->

It says which of them a rule refuses, and what to use instead.

## Install the skill

A **skill** is a page of instructions that an agent opens when it needs them. This one teaches it to ask before it adds a package, to react to a refusal, to audit a project, and to write a rule.

<!-- run skills add viclafouch/plutot -->

plutot also ships it. In a project that already has plutot, pnpm 12.11 or later links it, and keeps it at the version that you use:

```bash
pnpm approve plutot
```

> [!CAUTION]
> A refusal is *your* decision. The skill tells the agent to ask you before it lifts a rule or skips the check.

## Read these pages as an agent

- [llms.txt](https://viclafouch.github.io/plutot/llms.txt): the short guide, and the map of the site
- Each page has a :markdown: Markdown version: add `index.md` to its address
- [recommended.json](https://viclafouch.github.io/plutot/recommended.json) and [viclafouch/opinionated.json](https://viclafouch.github.io/plutot/viclafouch/opinionated.json): every rule as data

## Why there is no MCP server

An agent already has a terminal. One command gives it the same answer, with nothing to run in the background.
