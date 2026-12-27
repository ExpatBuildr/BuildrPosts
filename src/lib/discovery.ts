import { shuffle } from './text'
import type { Post } from './types'

const QUICK_MAX = 280
const DEEP_MIN = 500
const DEEP_STYLES = new Set(['Educational', 'Storytelling', 'Practical Advice', 'Industry Insights'])
const ENGAGE_STYLES = new Set(['Questions', 'Engagement Hooks', 'Hot Takes', 'Controversial Opinions'])
const INCOME_PILLARS = new Set(['Remote Work', 'Entrepreneurship', 'Making Money Online'])
const INCOME_WORDS = /\b(income|earn(ing|ings|ed)?|freelanc\w*|side hustle|clients?|remote jobs?|salary|revenue)\b/i

/** Short and publishable as is, so anything still needing a fact check is left out. */
export const isQuick = (p: Post) => p.text.length <= QUICK_MAX && !p.verify
export const isDeep = (p: Post) => p.text.length >= DEEP_MIN || (DEEP_STYLES.has(p.style) && p.text.length > QUICK_MAX)
export const isEngaging = (p: Post) => ENGAGE_STYLES.has(p.style) || /\?\s*$/.test(p.text)
export const isOpportunity = (p: Post) =>
  INCOME_PILLARS.has(p.pillar) || INCOME_WORDS.test(p.text) || p.tags.some((t) => INCOME_WORDS.test(t))

const pick = <T,>(items: readonly T[], rnd: () => number): T => items[Math.floor(rnd() * items.length)]

/** A random post that is not the one already on screen, unless it is the only one. */
export function randomPost(posts: readonly Post[], notId?: string, rnd = Math.random): Post | null {
  const pool = posts.length > 1 ? posts.filter((p) => p.id !== notId) : posts
  return pool.length ? pick(pool, rnd) : null
}

/** Rolls pillar, then category, then style, each from what exists, so the combination always has a post. */
export function surprise(posts: readonly Post[], notId?: string, rnd = Math.random): Post | null {
  let pool = posts.length > 1 ? posts.filter((p) => p.id !== notId) : [...posts]
  if (!pool.length) return null
  for (const key of ['pillar', 'category', 'style'] as const) {
    const choice = pick([...new Set(pool.map((p) => p[key]))], rnd)
    pool = pool.filter((p) => p[key] === choice)
  }
  return pick(pool, rnd)
}

/** Varied picks: avoids repeating a pillar or style while alternatives remain, and prefers posts not just shown. */
export function recommend(posts: readonly Post[], count = 5, seen: ReadonlySet<string> = new Set(), rnd = Math.random): Post[] {
  const pool = shuffle(posts, rnd)
  const out: Post[] = []
  const pillars = new Set<string>(), styles = new Set<string>(), used = new Set<string>()
  while (out.length < count && out.length < pool.length) {
    let best: Post | null = null, bestScore = -1
    for (const p of pool) {
      if (used.has(p.id)) continue
      const score = (pillars.has(p.pillar) ? 0 : 4) + (styles.has(p.style) ? 0 : 3) + (seen.has(p.id) ? 0 : 2) + (p.verify ? 0 : 1)
      if (score > bestScore) { best = p; bestScore = score }
      if (score === 10) break
    }
    if (!best) break
    out.push(best); used.add(best.id); pillars.add(best.pillar); styles.add(best.style)
  }
  return out
}
