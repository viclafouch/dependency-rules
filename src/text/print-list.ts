const MAX_PLACES = 5

export const printPlaces = (places: readonly string[]) => {
  const others = places.length - MAX_PLACES

  return others > 0
    ? `${places.slice(0, MAX_PLACES).join(', ')} and ${others} more`
    : places.join(', ')
}

export const printList = (items: readonly string[]) => {
  return items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}
