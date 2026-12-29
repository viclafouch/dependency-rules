# Check your pull requests

## Only what is new

This fails when a pull request adds a refused package. The old ones stay out of it.

```bash
npx plutot check --base origin/main
```

In GitHub Actions, each refusal also shows on its line of the `package.json`.

```yaml
plutot:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v7
      with:
        fetch-depth: 0
    - run: npx --yes plutot check --base "origin/${{ github.base_ref }}"
```

## Everything

This fails as long as one refused package is left.

```bash
npx plutot check
```

## Options

| Option                      | What it does                                          |
| --------------------------- | ----------------------------------------------------- |
| `--base origin/main`        | Only what is new since the branch left this one       |
| `--node 26`                 | As if the project ran on this Node.js                 |
| `--browsers "last 2 years"` | As if the project supported these browsers            |
| `--list opinionated`        | This list, instead of those of the config             |
