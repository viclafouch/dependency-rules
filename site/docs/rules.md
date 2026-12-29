# Write your rules

Your rules live in `plutot.config.ts`, at the root of the project.

<!-- config -->

## Start from a list

- `recommended` holds facts: a package that is abandoned, renamed, or built into the platform.
- `opinionated` is the taste of the author: TanStack first, then tools written in Rust.

You can extend both. Your own rules win. [See every package](https://viclafouch.github.io/plutot/packages/).

## What a rule can say

| Field       | What it does                                                     |
| ----------- | ---------------------------------------------------------------- |
| `use`       | The replacement                                                  |
| `why`       | The reason, in one or two sentences                              |
| `source`    | The page that says it                                            |
| `allowIn`   | The folders that keep the package, such as `apps/*`              |
| `needs`     | The Node.js and the browsers that the replacement needs          |
| `otherwise` | The advice until the project has them                            |

Write `'off'` in place of a rule to lift it. A rule names one package, or a whole scope such as `@acme/*`.
