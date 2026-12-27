import type { Origin, Post } from './types'

export type Tri = 'any' | 'yes' | 'no'
export type Sort = 'newest' | 'oldest' | 'shortest' | 'longest'
export interface Filters {
  q: string
  pillars: string[]
  categories: string[]
  styles: string[]
  trackers: string[]
  tags: string[]
  favorite: Tri
  published: Tri
  verify: Tri
  origin: 'any' | Origin
  from: string
  to: string
  sort: Sort
}
export const NO_FILTERS: Filters = {
  q: '', pillars: [], categories: [], styles: [], trackers: [], tags: [],
  favorite: 'any', published: 'any', verify: 'any', origin: 'any', from: '', to: '', sort: 'newest',
}

// Posts are replaced, never mutated, so a WeakMap entry can not go stale.
const haystacks = new WeakMap<Post, string>()
function haystack(p: Post): string {
  let h = haystacks.get(p)
  if (h === undefined) {
    h = [p.text, p.pillar, p.category, p.style, p.tags.join(' '), p.tracker, p.source].join('\n').toLowerCase()
    haystacks.set(p, h)
  }
  return h
}

const tri = (want: Tri, value: boolean) => want === 'any' || (want === 'yes') === value
const within = (list: string[], value: string) => !list.length || list.includes(value)

export function filterPosts(posts: readonly Post[], f: Filters, hidePublished: boolean): Post[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean)
  // Date inputs are local calendar days, so compare against local midnight.
  const from = f.from ? new Date(`${f.from}T00:00:00`).getTime() : -Infinity
  const to = f.to ? new Date(`${f.to}T23:59:59.999`).getTime() : Infinity
  const out = posts.filter((p) => {
    if (hidePublished && f.published === 'any' && p.published) return false
    if (!within(f.pillars, p.pillar) || !within(f.categories, p.category) || !within(f.styles, p.style)) return false
    if (!within(f.trackers, p.tracker) || (f.origin !== 'any' && p.origin !== f.origin)) return false
    if (!tri(f.favorite, p.favorite) || !tri(f.published, p.published) || !tri(f.verify, p.verify)) return false
    if (f.tags.length && !f.tags.some((t) => p.tags.includes(t))) return false
    if (f.from || f.to) {
      const t = Date.parse(p.importedAt)
      if (t < from || t > to) return false
    }
    if (words.length) {
      const h = haystack(p)
      for (const w of words) if (!h.includes(w)) return false
    }
    return true
  })
  // The library is already held newest first.
  if (f.sort === 'oldest') out.reverse()
  if (f.sort === 'shortest') out.sort((a, b) => a.text.length - b.text.length)
  if (f.sort === 'longest') out.sort((a, b) => b.text.length - a.text.length)
  return out
}

export function activeCount(f: Filters): number {
  return f.pillars.length + f.categories.length + f.styles.length + f.trackers.length + f.tags.length +
    [f.favorite, f.published, f.verify, f.origin].filter((v) => v !== 'any').length + (f.from ? 1 : 0) + (f.to ? 1 : 0)
}

export function countBy(posts: readonly Post[], key: 'pillar' | 'category' | 'style' | 'tracker' | 'source'): Map<string, number> {
  const m = new Map<string, number>()
  for (const p of posts) m.set(p[key], (m.get(p[key]) ?? 0) + 1)
  return m
}
