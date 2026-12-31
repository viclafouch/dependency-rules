export const HELP = `plutot check             List every package that breaks a rule. It installs and changes nothing.
plutot check moment      Say whether a rule refuses this package, before you add it. It takes several names.
plutot init              Set the project up, so that an install refuses these packages
plutot --version         The version of plutot that runs

Options of check:
  --node 26               As if the project ran on this Node.js
  --browsers "last 2 years"
                          As if the project supported these browsers, such as "chrome 120" or "baseline 2024"
  --base origin/main      Only what is new since this branch was created from that one
  --list @acme/plutot-config
                          The shared list to follow, instead of those of the config. It can be repeated.

check exits with 1 when a package breaks a rule.
The guide: https://viclafouch.github.io/plutot/llms.txt`
