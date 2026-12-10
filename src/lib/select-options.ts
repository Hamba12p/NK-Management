export type SelectOption = { value: string; label: string; group?: string; description?: string }

const normalise = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export function filterSelectOptions(options: readonly SelectOption[], query: string) {
  const words = normalise(query).split(/\s+/).filter(Boolean)
  return options.filter(option => words.every(word => normalise(`${option.label} ${option.group || ''} ${option.description || ''}`).includes(word)))
}

export function moveSelectIndex(length: number, current: number, key: string) {
  if (!length) return -1
  if (key === 'Home') return 0
  if (key === 'End') return length - 1
  return Math.max(0, Math.min(length - 1, current + (key === 'ArrowUp' ? -1 : 1)))
}

export function typeaheadSelectIndex(options: readonly SelectOption[], query: string, current: number) {
  const term = normalise(query)
  for (let step = 1; step <= options.length; step++) {
    const index = (current + step + options.length) % options.length
    if (normalise(options[index].label).startsWith(term)) return index
  }
  return current
}
