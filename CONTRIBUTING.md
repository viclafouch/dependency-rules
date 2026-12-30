# Contributing

## A rule

Most contributions are one entry in [`rules/recommended.json`](rules/recommended.json). It holds facts that everybody can check. One of these is enough: the author of the package deprecated, archived or renamed it, the platform or the framework does the whole job, or it has had no release for three years. Faster, smaller or nicer is no reason to be here: [a list of your own](https://viclafouch.github.io/plutot/docs/config/#extends) takes two files.

Projects with `recommended: 'latest'` read this file straight from `main`: a merged rule reaches them at once, before any release. The file can never move, and its format can never change, as the versions already installed look for it there.

```json
"left-pad": {
  "with": "String.prototype.padStart()",
  "builtIn": true,
  "why": "JavaScript does it with one built-in method.",
  "source": "https://www.npmjs.com/package/left-pad"
}
```

- `why` answers “why not?” to someone who likes the package, in one or two plain sentences with a fact that stays true. A size, a speed in figures or a “still in beta” is false at the next release: say “smaller” or “faster”, and let `source` give the figures.
- `source` is a page that says it: the author, the official docs, a measure.
- `builtIn` says that the replacement needs no package: Node.js, the browsers or JavaScript do it.
- `allowFrom` names the host of a better copy, when the package has one outside the registry.
- `needs` names the Node.js and the browsers that have the replacement, when Node.js 18 or the browsers of 2020 lack it. Name the browsers too when React Native lacks it: its rule then waits there. What needs `fetch` names Node.js 18 too, as many packages still run on 16.
- A rule speaks of the latest versions, so that a project that is behind has a reason to update. When the replacement came with a version of a package, `with` or `why` names it.
- A package that a popular and maintained tool makes its users install stays out, such as `react-router-dom` for Strapi or `temporal-polyfill` for FullCalendar. Look at its peer dependencies, and at the projects that it generates. For a rare tool, the `why` names it.
- A polyfill that people install for an engine other than a browser or Node.js, such as `@formatjs/intl-*` for Hermes, stays out of it too.
- The replacement is maintained and has no known security hole: `pnpm run advice` reads npm and [OSV](https://osv.dev) for each of them.
- The names stay in alphabetical order. The tests check most of this.

## The code

```bash
pnpm install
pnpm run check
```

The tests run the real npm, pnpm, Bun and aube against a local registry. What plutot promises holds for the four of them, so it is a test in `tests/managers.test.ts`. A bug fix comes with a test that fails without it.

The title of a pull request makes the next version: `fix:` for a fix or a rule, `feat:` for something new.
