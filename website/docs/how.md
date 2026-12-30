# How it works

plutot is a **small script** that your package manager calls during each install. There is no server, no account, and nothing runs in the background.

## During an install

1. You, or your agent, type `pnpm add moment`.
2. The package manager finds what to install, and calls plutot.
3. plutot reads your `package.json` files, and keeps only *what is new since your last commit*. The rest is left alone.
4. It compares each new package with your rules, and with the :node: Node.js and the browsers that you support.
5. No rule against it? The install goes on. Otherwise it **fails**, and the message names what to use instead.

It adds less than a tenth of a second, even in a repository of 52 workspaces.

## Where it plugs in

Each package manager has a place where a project can add its own check. `plutot init` fills it in, once.

| Tool          | The place                  | The file                |
| ------------- | -------------------------- | ----------------------- |
| :pnpm: pnpm   | a hook, in a `pnpmfile`    | `pnpm-workspace.yaml`   |
| :npm: npm     | an extension               | `.npm-extension.mjs`    |
| :bun: Bun     | the security scanner       | `bunfig.toml`           |
| :aube: aube   | the security scanner       | the workspace file      |
| :yarn: Yarn   | none                       | run `plutot check` yourself  |

You commit this file, so the check follows the project to every machine, for every person and every agent.

## What it leaves alone

- **Your code.** It never edits it. You, or your agent, make the change.
- **The packages of your packages.** It looks only at those that your project asks for by name.
- **Your data.** It sends nothing. It downloads something in one case: the facts, with `recommended: 'latest'`.

> [!NOTE]
> Somebody can still skip the check, with `--ignore-scripts` in npm for example. To stop that too, [check in your CI](https://viclafouch.github.io/plutot/docs/ci/).

The code is short, and open: [here is all that it can do](https://github.com/viclafouch/plutot/blob/main/SECURITY.md).
