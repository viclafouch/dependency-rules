# Check and CI

`plutot check` lists the packages that break a rule. It installs nothing, and changes nothing.

<!-- run plutot check -->

Each line of its answer leads to one of three things:

| What to do | For example |
| ---------- | ----------- |
| **Remove** it | `object-assign`, as JavaScript does the job |
| **Replace** it | `request`, with `fetch` |
| **Update** another package, then remove it | `@types/glob`, once `glob` is on version 9 |

At the end, it counts those that need *no new package*: Node.js, the browsers or JavaScript now do the job.

## It follows your versions

Advice is only good if your project can run it. plutot reads what you support:

| What | Where it reads it |
| ---- | ----------------- |
| :node: Node.js | `engines`, `devEngines`, `.nvmrc` or `.node-version` |
| :chrome: :firefox: :safari: Browsers | your browserslist |

It knows what changed since Node.js 18 and the browsers of 2020. With no browserslist, it takes the browsers of [Baseline Widely available](https://web.dev/baseline), on a computer and on a phone.

**React Native is not a browser.** Its engine has no `Temporal` and only a part of `Intl`. In a workspace that has `react-native`, a rule that needs a browser waits, and the package stays.

<!-- versions -->

When the replacement is too recent for you, plutot names another one, or leaves the package alone until you are ready.

> [!TIP]
> In a monorepo, each workspace has its own answer. An API on :node: Node.js 26 can drop a package that the website still needs.

## Update a package to remove another

A rule speaks of the *latest* versions. `glob` has had its own types since version 9, so plutot refuses `@types/glob`, even in a project on `glob` 7. The way out is to **update `glob`**, and one package goes away. The message says so, and your agent can offer it.

## Before an upgrade

What would you gain from a newer Node.js, or from dropping old browsers?

<!-- run plutot check --node 26 --browsers "last 1 version" -->

The list shows every package that this upgrade makes useless. *It is a good reason to upgrade.*

## Options

| Option                      | What it does                                    |
| --------------------------- | ----------------------------------------------- |
| `--base origin/main`        | Only what is new since the branch left this one |
| `--node 26`                 | As if the project ran on this Node.js           |
| `--browsers "last 2 years"` | As if the project supported these browsers, such as `"chrome 120"` or `"baseline 2024"` |
| `--list @acme/plutot-config` | This shared list, instead of those of the config |

## In your CI

An install already refuses most packages. A check in your CI stops the last ones, *whoever added them, and however they work*.

<!-- run plutot check --base origin/main -->

It fails when a branch **adds** a refused package. The old ones stay out of it. It does not compare two versions of a Git submodule: run it in the repository of that submodule too.

| How you work | What to run |
| ------------ | ----------- |
| With pull requests, or merge requests | [GitHub Actions](#githubactions-github-actions), [GitLab CI](#gitlab-gitlab-ci) or [another CI](#another-ci) |
| You push straight to `main` | [Compare with the last push](#without-pull-requests) |
| With no CI | [A Git hook](#without-a-ci), on your machine |
| You want no refused package at all | [Check everything](#everything-at-once) |

The CI jobs below work with **every package manager**: a machine with Node.js already has `npx`, and `--force` lets it run in a project that asks for another one.

### :githubactions: GitHub Actions

```yaml
name: plutot
on: pull_request

jobs:
  plutot:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - run: npx --yes --force plutot check --base "origin/${{ github.base_ref }}"
```

> [!TIP]
> Each refusal also shows on its line of the `package.json`, in the pull request. GitHub keeps the first 10.

### :gitlab: GitLab CI

```yaml
plutot:
  image: node:26
  variables:
    GIT_DEPTH: 0
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
  script:
    - npx --yes --force plutot check --base "$CI_MERGE_REQUEST_DIFF_BASE_SHA"
```

### Another CI

Jenkins, CircleCI, Bitbucket, Azure: any machine with Git and Node.js 22.18 or later can run these two lines. Put the name of your main branch in the first one.

```shell
git fetch origin main
npx --yes --force plutot check --base FETCH_HEAD
```

> [!WARNING]
> Every job needs the whole history of Git: `fetch-depth: 0` on GitHub, `GIT_DEPTH: 0` on GitLab, a full clone elsewhere. Without it, plutot cannot find where the branch started, and says so.

Do your projects [share their rules](https://viclafouch.github.io/plutot/docs/config/#extends)? Install the dependencies before this step.

### Without pull requests

On `main` itself, `--base origin/main` finds nothing new and always passes. Compare with what was there before the push. On GitHub:

```yaml
name: plutot
on:
  push:
    branches: [main]

jobs:
  plutot:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - run: npx --yes --force plutot check --base "${{ github.event.before }}"
```

### Without a CI

This looks at what you added since your last commit. Put it in a `pre-commit` hook, by hand or with a tool such as Husky or Lefthook, and the commit stops.

<!-- run plutot check --base HEAD -->

It is also the way to stop a package before the commit with :yarn: Yarn, which cannot refuse one during an install.

### Everything at once

This fails as long as one refused package is left, old or new. It needs no history, so it works in any CI.

<!-- run plutot check -->
