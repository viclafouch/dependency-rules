# Check in your CI

An install already refuses most packages. A check in your CI stops the last ones, *whoever added them, and however they work*.

<!-- run plutot check --base origin/main -->

It fails when a branch **adds** a refused package. The old ones stay out of it.

| How you work | What to run |
| ------------ | ----------- |
| With pull requests, or merge requests | [GitHub Actions](#githubactions-github-actions), [GitLab CI](#gitlab-gitlab-ci) or [another CI](#another-ci) |
| You push straight to `main` | [Compare with the last push](#without-pull-requests) |
| With no CI | [A Git hook](#without-a-ci), on your machine |
| You want no refused package at all | [Check everything](#everything-at-once) |

The CI jobs below work with **every package manager**: a machine with Node.js already has `npx`, and `--force` lets it run in a project that asks for another one.

## :githubactions: GitHub Actions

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

## :gitlab: GitLab CI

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

## Another CI

Jenkins, CircleCI, Bitbucket, Azure: any machine with Git and Node.js 22.18 or later can run these two lines. Put the name of your main branch in the first one.

```shell
git fetch origin main
npx --yes --force plutot check --base FETCH_HEAD
```

> [!WARNING]
> Every job needs the whole history of Git: `fetch-depth: 0` on GitHub, `GIT_DEPTH: 0` on GitLab, a full clone elsewhere. Without it, plutot cannot find where the branch started, and says so.

Do your projects [share their rules](https://viclafouch.github.io/plutot/docs/share/)? Install the dependencies before this step.

## Without pull requests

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

## Without a CI

This looks at what you added since your last commit. Put it in a `pre-commit` hook, by hand or with a tool such as Husky or Lefthook, and the commit stops.

<!-- run plutot check --base HEAD -->

It is also the way to stop a package before the commit with :yarn: Yarn, which cannot refuse one during an install.

## Everything at once

This fails as long as one refused package is left, old or new. It needs no history, so it works in any CI.

<!-- run plutot check -->

## Options

| Option                      | What it does                                    |
| --------------------------- | ----------------------------------------------- |
| `--base origin/main`        | Only what is new since the branch left this one |
| `--node 26`                 | As if the project ran on this Node.js           |
| `--browsers "last 2 years"` | As if the project supported these browsers, such as `"chrome 120"` or `"baseline 2024"` |
| `--list recommended`        | This list, instead of those of the config       |
