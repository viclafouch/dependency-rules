# AGENTS.md

Lets a project decide which packages it uses. npm, pnpm, Bun and aube refuse the others at install time, and the message tells an AI agent what to use instead.

It runs inside the installs of people that nobody here can see: a crash blocks their work, and a silent pass lets the wrong package in.

- **It runs with nothing around it.** pnpm installs this package before everything else, and pnpm 10.20 leaves its dependencies out, so `dist` holds a copy of `yaml` and `browserslist`. The data of the browsers is as old as the last release.
- **It never advises what the project cannot run.** A replacement that Node.js 18 or the browsers of 2020 lack says so in `needs`. A test compares these browsers with the data of the web platform.
- **The same promise for each package manager.** A behaviour is a test in `tests/managers.test.ts`, which plays it with the four real tools: their latest versions, then the oldest ones of the README in the `oldest` job of the CI.
- **It deletes only what the same install put in `node_modules`.** An early version erased a whole project through an alias named `..`, and a later one a folder behind a link.
- **A reason answers "why not?" to someone who likes the package.** One or two plain sentences with a fact: a number with who measured it, a missing feature, a word of its author. The source is a page that says it.
- **`recommended.json` holds facts alone.** A package that is only worse than another one belongs to the other list.
- **`opinionated.json` is Victor's own list.** When an agent picks the wrong package, add one rule there. Projects on `opinionated@latest` read it straight from `main`, so a merged rule applies at once.
