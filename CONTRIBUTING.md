# Contributing

## A rule

Most contributions are one entry in a JSON file.

- [`recommended.json`](recommended.json) holds facts alone: the package is deprecated, abandoned, renamed, or built into the platform. A package that is only worse than another one has no place there.
- [`opinionated.json`](opinionated.json) is the taste of the author. Open an issue before a pull request.

Projects on `recommended@latest` and `opinionated@latest` read these files straight from `main`: a merged rule reaches them at once, before any release.

```json
"left-pad": {
  "use": "String.prototype.padStart()",
  "why": "JavaScript does it with one built-in method.",
  "source": "https://www.npmjs.com/package/left-pad"
}
```

- `why` answers “why not?” to someone who likes the package, in one or two plain sentences with a fact.
- `source` is a page that says it: the author, the official docs, a measure.
- `needs` names the Node.js and the browsers that have the replacement, when Node.js 18 or the browsers of 2020 lack it.
- The names stay in alphabetical order. The tests check all of this.

## The code

```bash
pnpm install
pnpm run check
```

The tests run the real npm, pnpm, Bun and aube against a local registry. What plutot promises holds for the four of them, so it is a test in `tests/managers.test.ts`. A bug fix comes with a test that fails without it.

The title of a pull request makes the next version: `fix:` for a fix or a rule, `feat:` for something new.
