import { useSyncExternalStore } from 'react'
import { NO_FILTERS, type Filters } from '../lib/filter'
import { go } from '../ui/overlay'

/* Kept outside the screen so your search survives switching tabs. */
let filters: Filters = NO_FILTERS
const listeners = new Set<() => void>()
export function setFilters(patch: Partial<Filters>) {
  filters = { ...filters, ...patch }
  listeners.forEach((fn) => fn())
}
export const useFilters = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => filters)

/** Opens Browse showing just this slice of the library. */
export function browseOnly(patch: Partial<Filters>) {
  setFilters({ ...NO_FILTERS, ...patch })
  go('/browse')
}
