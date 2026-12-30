# Contributing

## A rule

Most contributions are one entry in a JSON file.

- [`rules/recommended.json`](rules/recommended.json) holds facts that everybody can check. One of these is enough: the author of the package deprecated, archived or renamed it, the platform or the framework does the whole job, or it has had no release for three years. Faster, smaller or nicer is an opinion.
- [`rules/viclafouch/opinionated.json`](rules/viclafouch/opinionated.json) is the taste of one person, and not advice. Report what is false in it. For another taste, [make your own list](https://viclafouch.github.io/plutot/docs/share/): it takes two files. The README, the docs and the demos show `recommended` alone.

Projects on `recommended@latest` and `viclafouch/opinionated@latest` read these files straight from `main`: a merged rule reaches them at once, before any release. The two files can never move, as the versions already installed look for them there.

```json
"left-pad": {
  "use": "String.prototype.padStart()",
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
- A rule speaks of the latest versions, so that a project that is behind has a reason to update. When the replacement came with a version of a package, `use` or `why` names it.
- A package that a popular and maintained tool makes its users install stays out of `recommended`, such as `react-router-dom` for Strapi or `temporal-polyfill` for FullCalendar. Look at its peer dependencies, and at the projects that it generates. For a rare tool, the `why` names it.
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
