# Questions

## My project already has old packages. Will it break?

No. plutot looks at new packages alone. The ones that you already have stay, and you replace them when you want.

## Can it advise something that does not work for me?

It reads which version of Node.js and which browsers your project supports. When the best choice is too recent for you, it names another one.

## What if I want the package that it refuses?

You decide. One line in `plutot.config.ts` lets it in, everywhere or in one part of the project. Your AI is told to ask you before it writes that line.

## Is it safe?

It brings no other package, and never updates by itself. [One page lists all that it can do](https://github.com/viclafouch/plutot/blob/main/SECURITY.md).

## Which versions does it need?

npm 12, pnpm 10.20, Bun 1.3.14 or aube 2, with Node.js 22.18, on macOS or Linux. pnpm 12 needs its version 12.16. `plutot check` works with every package manager, Yarn included.

## A refused package came in on a fresh clone

npm and aube call plutot once it is in `node_modules`. After `git clone`, run a plain install before you add a package. pnpm and Bun check from the first command. In CI, `plutot check --base` catches the rest.

## Why is it not written in Rust?

A pnpm install would gain 2 ms. npm, pnpm, Bun and aube take JavaScript alone at that place, and starting it is what costs. And you can read all of its code.

## My Docker image stops building

An image that copies `package.json` and the lockfile alone needs one more file: `.npm-extension.mjs` for npm, `pnpm-workspace.yaml` for pnpm.
