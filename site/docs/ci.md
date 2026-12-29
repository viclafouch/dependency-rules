# Check your pull requests

An install stops most refused packages. This stops the last ones, *before the merge*.

<!-- run plutot check --base origin/main -->

It fails when a pull request **adds** a refused package. The old ones stay out of it.

## :githubactions: GitHub Actions

<!-- github -->

> [!TIP]
> Each refusal also shows on its line of the `package.json`, in the pull request. GitHub keeps the first 10.

## :gitlab: GitLab CI

<!-- gitlab -->

> [!WARNING]
> Both need the whole history: `fetch-depth: 0`, or `GIT_DEPTH: 0`. Without it, plutot cannot find where the branch left, and says so.

Does your config follow [a list of your company](https://viclafouch.github.io/plutot/docs/share/)? Install the dependencies before this step.

## Everything at once

This fails as long as one refused package is left.

<!-- run plutot check -->

## Options

| Option                      | What it does                                    |
| --------------------------- | ----------------------------------------------- |
| `--base origin/main`        | Only what is new since the branch left this one |
| `--node 26`                 | As if the project ran on this Node.js           |
| `--browsers "last 2 years"` | As if the project supported these browsers      |
| `--list recommended`        | This list, instead of those of the config       |
