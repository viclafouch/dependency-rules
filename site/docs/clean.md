# Remove and update

The best replacement is often **no package at all**. Node.js, the browsers and JavaScript now do what you once had to install, and nobody comes back to remove the old packages.

plutot finds them for you. Each line of its answer leads to one of three things:

| What to do | For example |
| ---------- | ----------- |
| **Remove** it | `object-assign`, as JavaScript does the job |
| **Replace** it | `request`, with `fetch` |
| **Update** another package, then remove it | `@types/glob`, once `glob` is on version 9 |

<!-- run plutot check -->

At the end, it counts those that need *no new package*.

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

## See what a newer platform brings

What would you gain from a newer Node.js, or from dropping old browsers? Ask before you move:

<!-- run plutot check --node 26 --browsers "last 1 version" -->

The list shows every package that this upgrade makes useless. *It is a good reason to upgrade.*
