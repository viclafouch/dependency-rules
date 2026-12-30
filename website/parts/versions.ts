import { escapeHtml } from './html.ts'

type Version = {
  year: string
  node: string
  packages: readonly {
    name: string
    native: string
    missing: string | null
    meanwhile: string
  }[]
}

const FIRST_YEAR = '2024'

const printPackage = ({
  name,
  native,
  missing,
  meanwhile
}: Version['packages'][number]) => {
  return missing === null
    ? `<li class="goes"><s>${escapeHtml(name)}</s><span>Remove it, and use ${escapeHtml(native)}</span></li>`
    : `<li class="stays"><span>${escapeHtml(name)}</span><span>${meanwhile === '' ? 'Keep it' : `Use ${escapeHtml(meanwhile)}`} until ${escapeHtml(missing)}</span></li>`
}

const printYear = ({ year, packages }: Version) => {
  const count = packages.filter(({ missing }) => {
    return missing === null
  }).length

  return `<div class="year year-${year}"><p><strong>${count} of these ${packages.length} packages can go</strong></p><ul role="list">${packages.map(printPackage).join('')}</ul></div>`
}

export const printVersions = (versions: readonly Version[]) => {
  const choices = versions.map(({ year, node }) => {
    return `<input type="radio" name="year" id="year-${year}" value="${year}"${year === FIRST_YEAR ? ' checked' : ''}><label for="year-${year}">Node.js ${node.split('.')[0]}, browsers of ${year}</label>`
  })

  return `<fieldset class="versions"><legend>What does your project run on?</legend>${choices.join('')}<div class="years" aria-live="polite">${versions.map(printYear).join('')}</div></fieldset>`
}
