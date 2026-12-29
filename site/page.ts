const COPIED_MS = 2000
const TYPING_MS = 16
const PAUSE_MS = 500

const form = document.querySelector<HTMLFormElement>('.search')
const status = document.querySelector<HTMLElement>('.count')
const nothing = document.querySelector<HTMLElement>('.nothing')
const showAll = document.querySelector<HTMLButtonElement>('.all')
const typing = document.querySelector<HTMLElement>('.typing')
const canFindHidden = 'onbeforematch' in HTMLElement.prototype
const rows = [...document.querySelectorAll<HTMLElement>('.rules > li')].map(
  (element) => {
    return {
      element,
      isFamous: element.dataset.famous !== undefined,
      name: element.dataset.name ?? '',
      use: element.querySelector('.use')?.textContent.toLowerCase() ?? ''
    }
  }
)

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

const filterRows = (query: string) => {
  const shown = rows.filter(({ element, name, use, isFamous }) => {
    const isShown =
      query === '' ? isFamous : name.includes(query) || use.includes(query)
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

const openLinkedRow = () => {
  const id = decodeURIComponent(location.hash.slice(1))
  const row = document.querySelector<HTMLElement>(
    `.rules > li[id="${CSS.escape(id)}"]`
  )

  if (row !== null) {
    setShown(row, true)
    row.scrollIntoView({ block: 'center' })
  }
}

const startSearch = (target: HTMLFormElement) => {
  const input = target.elements.namedItem('q')

  if (input instanceof HTMLInputElement) {
    input.value = new URLSearchParams(location.search).get('q') ?? ''
  }

  target.hidden = false
  target.addEventListener('input', () => {
    const query = readQuery(target)
    const url = new URL(location.href)
    url.search =
      query === '' ? '' : new URLSearchParams({ q: query }).toString()
    history.replaceState(null, '', url)
    filterRows(query)
  })
  target.addEventListener('submit', (event) => {
    event.preventDefault()
  })
  filterRows(readQuery(target))
  openLinkedRow()
  addEventListener('hashchange', openLinkedRow)
}

const copy = async (button: HTMLButtonElement) => {
  const label = button.textContent
  const text =
    button.dataset.copy || button.previousElementSibling?.textContent || ''
  await navigator.clipboard.writeText(text)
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
  for (const { element } of rows) {
    setShown(element, true)
  }

  if (status !== null) {
    status.textContent = countRules(rows.length)
  }

  showAll.hidden = true
})

for (const button of document.querySelectorAll<HTMLButtonElement>(
  '[data-copy]'
)) {
  button.hidden = false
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
    const { managerChoice = 'npm' } = choice.dataset
    const { top } = choice.getBoundingClientRect()
    showManager(managerChoice)
    rememberManager(managerChoice)
    scrollBy({
      top: choice.getBoundingClientRect().top - top,
      behavior: 'instant'
    })
  })
}

const wait = async (ms: number) => {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

const typePrompt = async (target: HTMLElement, stage: HTMLElement) => {
  const text = target.textContent.trim().replaceAll(/\s+/gu, ' ')
  const typed = document.createElement('span')
  const rest = document.createElement('span')
  rest.className = 'rest'
  target.replaceChildren(typed, rest)
  stage.dataset.state = 'typing'

  const ends = Array.from({ length: text.length }, (_letter, index) => {
    return index + 1
  })
  await ends.reduce(async (before, end) => {
    await before
    typed.textContent = text.slice(0, end)
    rest.textContent = text.slice(end)
    await wait(TYPING_MS)
  }, Promise.resolve())

  rest.remove()
  await wait(PAUSE_MS)
  stage.dataset.state = 'done'
}

const startTyping = (target: HTMLElement) => {
  const stage = target.closest<HTMLElement>('.rewrite')

  if (
    stage === null ||
    matchMedia('(prefers-reduced-motion: reduce)').matches ||
    stage.getBoundingClientRect().top < innerHeight
  ) {
    return
  }

  stage.dataset.state = 'waiting'
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting === true) {
        observer.disconnect()
        void typePrompt(target, stage)
      }
    },
    { threshold: 0.6 }
  )
  observer.observe(target)
}

if (typing !== null) {
  startTyping(typing)
}
