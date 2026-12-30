const COPIED_MS = 2000

const form = document.querySelector<HTMLFormElement>('.search')
const status = document.querySelector<HTMLElement>('.count')
const nothing = document.querySelector<HTMLElement>('.nothing')
const showAll = document.querySelector<HTMLButtonElement>('.all')
const canFindHidden = 'onbeforematch' in HTMLElement.prototype
const rows = [...document.querySelectorAll<HTMLElement>('.rules > li')].map(
  (element) => {
    return {
      element,
      isFamous: element.dataset.famous !== undefined,
      lists: element.dataset.lists?.split(' ') ?? [],
      name: element.dataset.name ?? '',
      uses: new Map(
        [...element.querySelectorAll<HTMLElement>('.advice')].map((advice) => {
          const use = advice.querySelector('.use strong')

          return [
            advice.dataset.list,
            use?.textContent.toLowerCase() ?? ''
          ] as const
        })
      )
    }
  }
)

const list = document.querySelector<HTMLElement>('.rules')
const filters = [
  ...document.querySelectorAll<HTMLButtonElement>('button[data-filter]')
]

const setShown = (element: HTMLElement, isShown: boolean) => {
  if (isShown) {
    element.removeAttribute('hidden')
  } else {
    element.setAttribute('hidden', canFindHidden ? 'until-found' : '')
  }
}

const countRules = (count: number) => {
  return count === 1 ? '1 package' : `${count} packages`
}

const readFilter = () => {
  return list?.dataset.filter ?? 'recommended'
}

const matchIsInList = (lists: readonly string[]) => {
  return lists.includes(readFilter())
}

const filterRows = (query: string) => {
  const shown = rows.filter(({ element, name, uses, isFamous, lists }) => {
    const use = uses.get(readFilter()) ?? ''
    const isAsked =
      query === '' ? isFamous : name.includes(query) || use.includes(query)
    const isShown = isAsked && matchIsInList(lists)
    setShown(element, isShown)

    return isShown
  })

  if (status !== null) {
    status.textContent =
      query === '' ? 'A few of them:' : countRules(shown.length)
  }

  nothing?.toggleAttribute('hidden', shown.length > 0)
  showAll?.toggleAttribute('hidden', query !== '')
}

const readQuery = (target: HTMLFormElement) => {
  const value = new FormData(target).get('q')

  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

const setFilter = (name: string | undefined) => {
  if (list !== null) {
    list.dataset.filter = name
  }

  for (const filter of filters) {
    filter.setAttribute('aria-pressed', String(filter.dataset.filter === name))
  }
}

const openLinkedRow = (query: string) => {
  const id = decodeURIComponent(location.hash.slice(1))
  const target = document.querySelector(`.rules [id="${CSS.escape(id)}"]`)
  const row = target?.closest<HTMLElement>('.rules > li') ?? null

  if (row !== null) {
    const lists = row.dataset.lists?.split(' ') ?? []
    const asked = id.endsWith('--opinion') ? 'opinion' : readFilter()
    const name = lists.includes(asked) ? asked : lists[0]

    if (name !== readFilter()) {
      setFilter(name)
      filterRows(query)
    }

    setShown(row, true)
    row.scrollIntoView({ block: 'center' })
  }
}

const startSearch = (target: HTMLFormElement) => {
  const input = target.elements.namedItem('q')

  if (input instanceof HTMLInputElement) {
    input.value = new URLSearchParams(location.search).get('q') ?? ''
  }

  target.addEventListener('input', () => {
    const query = readQuery(target)
    const url = new URL(location.href)
    url.search =
      query === '' ? '' : new URLSearchParams({ q: query }).toString()
    history.replaceState(null, '', url)
    filterRows(query)
  })

  for (const filter of filters) {
    filter.addEventListener('click', () => {
      setFilter(filter.dataset.filter)
      filterRows(readQuery(target))
    })
  }

  target.addEventListener('submit', (event) => {
    event.preventDefault()
  })
  filterRows(readQuery(target))
  list?.toggleAttribute('data-ready', true)
  openLinkedRow(readQuery(target))
  addEventListener('hashchange', () => {
    openLinkedRow(readQuery(target))
  })
}

const copy = async (button: HTMLButtonElement) => {
  const label = button.textContent
  const text =
    button.dataset.copy || button.previousElementSibling?.textContent || ''
  await navigator.clipboard.writeText(text)
  button.style.minWidth = `${button.offsetWidth}px`
  button.textContent = 'Copied'
  button.disabled = true
  setTimeout(() => {
    button.textContent = label
    button.disabled = false
  }, COPIED_MS)
}

const currentLink = document.querySelector<HTMLElement>(
  '.sidebar [aria-current]'
)
const sidebar = document.querySelector<HTMLElement>('.sidebar')

if (currentLink !== null && sidebar !== null) {
  const link = currentLink.getBoundingClientRect()
  sidebar.scrollLeft += link.left - (sidebar.clientWidth - link.width) / 2
}

if (form !== null) {
  startSearch(form)
}

showAll?.addEventListener('click', () => {
  const shown = rows.filter(({ lists }) => {
    return matchIsInList(lists)
  })

  for (const { element } of shown) {
    setShown(element, true)
  }

  if (status !== null) {
    status.textContent = countRules(shown.length)
  }

  showAll.hidden = true
})

for (const button of document.querySelectorAll<HTMLButtonElement>(
  '[data-copy]'
)) {
  button.addEventListener('click', () => {
    void copy(button)
  })
}

const choices = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-manager-choice]')
]

const showManager = (manager: string | undefined) => {
  document.documentElement.dataset.manager = manager

  for (const choice of choices) {
    choice.setAttribute(
      'aria-pressed',
      String(choice.dataset.managerChoice === manager)
    )
  }
}

const rememberManager = (manager: string) => {
  try {
    localStorage.setItem('manager', manager)
  } catch (error) {
    console.warn('The choice stays on this page alone', error)
  }
}

showManager(document.documentElement.dataset.manager)

for (const choice of choices) {
  choice.addEventListener('click', () => {
    const { managerChoice = 'pnpm' } = choice.dataset
    showManager(managerChoice)
    rememberManager(managerChoice)
  })
}

const startSession = (session: HTMLElement) => {
  const control = session.querySelector<HTMLElement>('.control')
  const tabs = [
    ...session.querySelectorAll<HTMLButtonElement>('[data-show-case]')
  ]
  const cases = [...session.querySelectorAll<HTMLElement>('[data-case]')]

  if (control === null) {
    return
  }

  const setRotating = (isRotating: boolean) => {
    session.toggleAttribute('data-rotating', isRotating)
    control.textContent = isRotating ? 'Pause' : 'Play'
  }

  const showCase = (id: string | undefined) => {
    for (const tab of tabs) {
      tab.setAttribute('aria-pressed', String(tab.dataset.showCase === id))
    }

    for (const element of cases) {
      element.toggleAttribute('data-shown', element.dataset.case === id)
    }
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => {
      setRotating(false)
      showCase(tab.dataset.showCase)
    })
    tab.addEventListener('animationend', () => {
      showCase(tabs[(index + 1) % tabs.length]?.dataset.showCase)
    })
  }

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }

  control.addEventListener('click', () => {
    setRotating(!session.hasAttribute('data-rotating'))
  })
  setRotating(true)
}

const demo = document.querySelector<HTMLElement>('.demo')

if (demo !== null) {
  startSession(demo)
}

const diff = document.querySelector<HTMLElement>('.diff')

if (
  diff !== null &&
  matchMedia('(prefers-reduced-motion: no-preference)').matches
) {
  diff.dataset.state = 'waiting'
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting === true) {
        observer.disconnect()
        diff.dataset.state = 'done'
      }
    },
    { threshold: 0.6 }
  )
  observer.observe(diff)
}
