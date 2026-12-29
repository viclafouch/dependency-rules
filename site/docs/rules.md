# Write your rules

Your rules live in `plutot.config.ts`, at the root of the project.

<!-- config -->

## Start from a list

- `recommended` holds **facts**: a package that is abandoned, renamed, or built into the platform.
- `opinionated` is the **taste of the author**: TanStack first, then tools written in :rust: Rust.

You can extend both, and your own rules win. [See every package](https://viclafouch.github.io/plutot/packages/).

> [!NOTE]
> Add `@latest`, as in `recommended@latest`, to download the list again each time a new package comes in.

## What a rule can say

| Field       | What it does                                            |
| ----------- | ------------------------------------------------------- |
| `use`       | The replacement                                         |
| `why`       | The reason, in one or two sentences                     |
| `source`    | The page that says it                                   |
| `allowIn`   | The folders that keep the package, such as `apps/*`     |
| `needs`     | The Node.js and the browsers that the replacement needs |
| `otherwise` | The advice until the project has them                   |

Write `'off'` in place of a rule to lift it. A rule names one package, or a whole scope such as `@acme/*`.

> [!WARNING]
> `eslint-*` is not a scope. plutot stops and tells you, so that a rule never fails in silence.

## A rule that waits

*Temporal* is the new date API of JavaScript. Not every project can run it yet, so the rule names what it needs, and what to take until then.

```ts
moment: {
  use: 'Temporal',
  needs: {
    node: '26',
    browsers: { chrome: '144', firefox: '139', safari: '27.3' }
  },
  otherwise: 'date-fns'
}
```

plutot reads what your project supports: :node: `engines` and `.nvmrc`, :chrome: :firefox: :safari: your browserslist.
