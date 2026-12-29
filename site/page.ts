const COPIED_MS = 2000
const TYPING_MS = 16
const ERASING_MS = 30
const PAUSE_MS = 500
const READING_MS = 900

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

type Frame = { after: number; show: () => void }

const typeInto = (target: HTMLElement, text: string): Frame[] => {
  return Array.from({ length: text.length }, (_letter, index) => {
    return {
      after: TYPING_MS,
      show: () => {
        target.textContent = text.slice(0, index + 1)
      }
    }
  })
}

const startSession = (session: HTMLElement) => {
  const find = (selector: string) => {
    return session.querySelector<HTMLElement>(selector)
  }
  const log = find('.log')
  const keys = find('.keys')
  const crossed = find('.crossed')
  const bar = find('.cases')
  const control = find('.control')
  const tabs = [
    ...session.querySelectorAll<HTMLButtonElement>('[data-show-case]')
  ]

  if (
    log === null ||
    keys === null ||
    crossed === null ||
    bar === null ||
    control === null
  ) {
    return
  }

  const canMove = !matchMedia('(prefers-reduced-motion: reduce)').matches
  let frames: readonly Frame[] = []
  let position = 0
  let timer = 0

  const setState = (state: 'done' | 'paused' | 'playing') => {
    session.dataset.state = state
    control.textContent = { done: 'Replay', paused: 'Play', playing: 'Pause' }[
      state
    ]
  }

  const play = () => {
    const frame = frames[position]

    if (frame === undefined) {
      setState('done')

      return
    }

    setState('playing')
    timer = window.setTimeout(() => {
      frame.show()
      position += 1
      play()
    }, frame.after)
  }

  const createFrames = (chosen: HTMLElement): Frame[] => {
    const { prompt = '', crossedOut = '' } = chosen.dataset
    const words = crossedOut.split(' ')
    const erase = words.map((_word, index) => {
      return {
        after: ERASING_MS,
        show: () => {
          crossed.textContent = words
            .slice(0, words.length - index - 1)
            .join(' ')
        }
      }
    })
    const change: Frame[] =
      crossedOut === ''
        ? []
        : [
            ...typeInto(crossed, crossedOut),
            {
              after: PAUSE_MS,
              show: () => {
                crossed.classList.add('struck')
              }
            },
            { after: READING_MS, show: () => {} },
            ...erase
          ]
    const lines = [...chosen.querySelectorAll<HTMLElement>('p')].map(
      (line, index) => {
        return {
          after: index === 0 ? PAUSE_MS : Number(line.dataset.wait),
          show: () => {
            keys.textContent = ''
            line.hidden = false
            log.scrollTop = log.scrollHeight
          }
        }
      }
    )

    return [...typeInto(keys, prompt), ...change, ...lines]
  }

  const showCase = (id: string | undefined) => {
    clearTimeout(timer)
    keys.textContent = ''
    crossed.textContent = ''
    crossed.classList.remove('struck')
    log.scrollTop = 0

    for (const tab of tabs) {
      tab.setAttribute('aria-pressed', String(tab.dataset.showCase === id))
    }

    for (const element of log.querySelectorAll<HTMLElement>('.case')) {
      element.hidden = element.dataset.case !== id

      if (canMove && !element.hidden) {
        for (const line of element.querySelectorAll('p')) {
          line.hidden = true
        }

        frames = createFrames(element)
        position = 0
      }
    }
  }

  bar.hidden = false

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      showCase(tab.dataset.showCase)

      if (canMove) {
        play()
      }
    })
  }

  if (!canMove) {
    return
  }

  control.hidden = false
  control.addEventListener('click', () => {
    if (session.dataset.state === 'playing') {
      clearTimeout(timer)
      setState('paused')
    } else {
      if (session.dataset.state === 'done') {
        showCase(
          tabs.find((tab) => {
            return tab.getAttribute('aria-pressed') === 'true'
          })?.dataset.showCase
        )
      }

      play()
    }
  })

  showCase(tabs[0]?.dataset.showCase)
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting === true) {
        observer.disconnect()
        play()
      }
    },
    { threshold: 0.4 }
  )
  observer.observe(log)
}

const session = document.querySelector<HTMLElement>('.demo')

if (session !== null) {
  startSession(session)
}
