# Q&A

## How does it work?

plutot is a small script that your package manager calls during each install. It keeps what is new since your last commit, compares it with your rules, and makes the install fail when one of them refuses a package. There is no server, no account, and nothing runs in the background.

`plutot init` puts it where each package manager lets a project add its own check:

| Tool          | The place                  | The file                |
| ------------- | -------------------------- | ----------------------- |
| :pnpm: pnpm   | a hook, in a `pnpmfile`    | `pnpm-workspace.yaml`   |
| :npm: npm     | an extension               | `.npm-extension.mjs`    |
| :bun: Bun     | the security scanner       | `bunfig.toml`           |
| :aube: aube   | the security scanner       | the workspace file      |
| :yarn: Yarn   | none                       | run `plutot check` yourself  |

You commit this file, so the check follows the project to every machine, for every person and every agent.

## What does it never touch?

- **Your code.** It never edits it. You, or your agent, make the change.
- **The packages of your packages.** It looks only at those that your project asks for by name.
- **Your data.** It sends nothing. It downloads the default rules if you write `recommended: 'latest'`, and [Git can fetch old files](https://github.com/viclafouch/plutot/blob/main/SECURITY.md) of a partial clone.

## Do I need an AI agent, a team or a CI?

**No.** One project and a terminal are enough. The install refuses a package in the same way, whoever types the command.

## My project already has old packages. Will it break?

**No.** plutot looks only at *new* packages. The ones that you already have stay, and you replace them when you want.

## Who decides what is refused?

**You do.** plutot comes with default rules, for the packages that are deprecated, abandoned, renamed, or built into the platform. Each one has its source. [Your config](https://viclafouch.github.io/plutot/docs/config/) wins over them.

## `npx` fails in my project

Your project asks for another package manager, in `devEngines`, or a hook blocks npm. Pick yours above any command of these pages: `pnpm dlx`, `bunx`, `aubx` and `yarn dlx` do the same as `npx`. With Yarn 1, which has no `dlx`, `npx` works.

## Can it advise something that does not work for me?

**Rarely.** It reads which version of :node: Node.js and which browsers your project supports. When the best choice is too recent for you, it names another one, or lets the package in until you are ready. It starts from Node.js 18 and the browsers of 2020: with older ones, check a replacement yourself. It does not look at the versions of your other packages: when the message names a version that you do not have yet, update that package first. [See how](https://viclafouch.github.io/plutot/docs/check/#it-follows-your-versions).

## What if I want the package that it refuses?

**You decide.** One line in `plutot.config.ts` lets it in, everywhere or in one part of the project.

```ts
overrides: [{ workspaces: ['apps/legacy'], allow: ['moment'] }]
```

> [!NOTE]
> Your agent is told to ask you before it writes that line.

## Is it safe?

**Yes.** It brings no other package, and never updates by itself. [One page lists all that it can do](https://github.com/viclafouch/plutot/blob/main/SECURITY.md).

## Which versions does it need?

| Tool           | From                              |
| -------------- | --------------------------------- |
| :npm: npm      | 12                                |
| :pnpm: pnpm    | 10.20, or 12.16 for pnpm 12       |
| :bun: Bun      | 1.3.14                            |
| :aube: aube    | 2                                 |
| :node: Node.js | 22.18, to run plutot              |

The standalone program of pnpm 10 brings its own Node.js, which is too old: install pnpm 10 with npm, or move to pnpm 11 or later.

It runs on :apple: macOS and :linux: Linux. `plutot check` works with every package manager, :yarn: Yarn included.

> [!WARNING]
> On Windows an install goes on, but some refusals are missing. Run `plutot check` there.

## Someone on my team still has npm 11

It skips the rules without a word, and writes a lockfile that `npm ci` then refuses. Node.js can come with it, so ask for npm 12 in `package.json`. Every npm from 10.9 to 11 then stops with an error:

```json
"devEngines": {
  "packageManager": { "name": "npm", "version": ">=12" }
}
```

## :docker: My Docker image stops building

The lockfile now needs one more file beside it. Add it to the same `COPY`: `.npm-extension.mjs` for npm, `pnpm-workspace.yaml` for pnpm.

```dockerfile
COPY package*.json .npm-extension.mjs ./
RUN npm ci
```

## knip or Fallow says that something is unused

Add `plutot.config.ts` to their `entry`, and the package of [your shared list](https://viclafouch.github.io/plutot/docs/config/#extends) to the dependencies that they ignore.

## A refused package came in on a fresh clone

npm and aube call plutot once it is in `node_modules`. After `git clone`, run a plain install before you add a package. pnpm and Bun check from the first command.

## How do I take it out?

Remove the package, `plutot.config.ts`, and what `init` wrote:

| Tool | What to remove |
| ---- | -------------- |
| :npm: npm | `.npm-extension.mjs` |
| :pnpm: pnpm | `plutot` in `configDependencies` and in `pnpmfile`, in `pnpm-workspace.yaml` |
| :bun: Bun | `[install.security]` in `bunfig.toml` |
| :aube: aube | `plutot.scanner.mjs`, and `securityScanner` in the workspace file |

## :rust: Why is it not written in Rust?

A pnpm install would save only **2 ms**. npm, pnpm, Bun and aube accept only JavaScript at that place, and starting it is what costs. And you can read all of its code.

## Why is there no MCP server?

An agent already has a terminal. One command gives it the same answer, with nothing to run in the background, and no tool definition to fill its context.
