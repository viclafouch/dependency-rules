# For agents

plutot is made for the agent that writes your code. It needs no plugin: the refusal shows in the terminal, *where every agent already looks*.

<!-- agents -->

## Audit a repository

Paste this to your agent. It looks, explains, and waits for your yes.

<!-- prompt -->

## Install the skill

A **skill** is a page of instructions that an agent opens when it needs them. This one teaches it to audit a project, to react to a refusal, and to write a rule.

```bash
npx skills add viclafouch/plutot
```

> [!CAUTION]
> The skill tells the agent to never go around a refusal, and to ask you before it changes a rule. *You* stay in charge.

## Read these pages as an agent

- [llms.txt](https://viclafouch.github.io/plutot/llms.txt): the short guide, and the map of the site
- Each page has a :markdown: Markdown version: add `index.md` to its address
- [recommended.json](https://viclafouch.github.io/plutot/recommended.json) and [opinionated.json](https://viclafouch.github.io/plutot/opinionated.json): every rule as data

## Why there is no MCP server

An agent already has a terminal. One command gives it the same answer, with nothing to run in the background.
