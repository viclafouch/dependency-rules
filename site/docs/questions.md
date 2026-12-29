# Questions

## My project already has old packages. Will it break?

**No.** plutot looks at *new* packages alone. The ones that you already have stay, and you replace them when you want.

## Can it advise something that does not work for me?

**No.** It reads which version of :node: Node.js and which browsers your project supports. When the best choice is too recent for you, it names another one, or lets the package in until you are ready.

## What if I want the package that it refuses?

**You decide.** One line in `plutot.config.ts` lets it in, everywhere or in one part of the project.

```ts
moment: { allowIn: ['apps/legacy'] }
```

> [!NOTE]
> Your AI is told to ask you before it writes that line.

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

It runs on :apple: macOS and :linux: Linux. `plutot check` works with every package manager, :yarn: Yarn included.

> [!WARNING]
> On Windows an install goes on, but some refusals are missing. Run `plutot check` there.

## :docker: My Docker image stops building

The lockfile now needs one more file beside it. Add it to the same `COPY`: `.npm-extension.mjs` for npm, `pnpm-workspace.yaml` for pnpm.

```dockerfile
COPY package*.json .npm-extension.mjs ./
RUN npm ci
```

## A refused package came in on a fresh clone

npm and aube call plutot once it is in `node_modules`. After `git clone`, run a plain install before you add a package. pnpm and Bun check from the first command.

## :rust: Why is it not written in Rust?

A pnpm install would gain **2 ms**. npm, pnpm, Bun and aube take JavaScript alone at that place, and starting it is what costs. And you can read all of its code.
