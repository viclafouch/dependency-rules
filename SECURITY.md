# Security

## Report a problem

[Report it in private](https://github.com/viclafouch/plutot/security/advisories/new), never in a public issue. Only the latest version gets fixes.

## What plutot can do to your project

It runs inside your installs, so here is all of it.

- **Nothing changes by itself.** Your lockfile pins one version and its hash. A new one comes in when you update it, in a diff that you review.
- **It brings nothing else.** It has no dependency and no install script. Tests keep it so.
- **It reads the lockfile of pnpm and leaves it as it is.** Its hooks change no package and no setting.
- **It starts two programs:** `git`, to read your commits, and `ps`, to read the command that you typed. `init` also runs your package manager.
- **It is offline**, unless you write `recommended: 'latest'`. It then downloads a JSON file from this repository, and keeps a copy in `node_modules/.cache/plutot`. It is data, never code: it can refuse a package or change the text of a suggestion. An agent reads that text, so leave that line out to review each change. In a partial clone, `plutot check --base` also lets Git fetch the old files that it compares, from your own remote.
- **It reads the lists that you name in `extends`.** A list of your own is a package that you installed, so your lockfile pins it too. plutot reads its JSON file, and never runs it.
- **It deletes one thing:** with pnpm, the refused package that the same install has just put in `node_modules`.
- **`init` writes to your project**, and nothing else does but the copy above: the config, and the setting that each package manager needs.

`plutot.config.ts` is code of your project, like the config of a linter, and every install and `plutot check` run it. A browserslist that `extends` a package runs that package too. Read them first in a repository that you do not trust.

## Where a version comes from

Since 1.0.0, GitHub Actions builds and publishes each version from this repository, with no token to steal. Its [provenance](https://docs.npmjs.com/generating-provenance-statements) names the commit, and `npm audit signatures` verifies it.
