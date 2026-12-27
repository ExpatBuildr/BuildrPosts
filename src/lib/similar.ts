import { UNSORTED } from './defaults'
import { normalizeText } from './text'
import type { Post } from './types'

const STOP = new Set(('a an and are as at be been but by can cant could did do does dont for from get got had has have he her his how i if ' +
  'im in into is it its ive just like make me more most my no not now of on one only or our out people she so some than that the their them ' +
  'then there they this those to too up us was we were what when which who why will with would you your youre').split(' '))

const cache = new WeakMap<Post, Set<string>>()
function terms(p: Post): Set<string> {
  let t = cache.get(p)
  if (!t) {
    t = new Set(normalizeText(p.text).split(' ').filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => (w.length > 4 ? w.replace(/(ing|ers?|ed|s)$/, '') : w)))
    cache.set(p, t)
  }
  return t
}

/** Ranks by shared rare words, shared tags, then matching category, pillar and style. */
export function similarPosts(target: Post, posts: readonly Post[], limit = 20): Post[] {
  const mine = terms(target)
  const df = new Map<string, number>()
  for (const p of posts) for (const w of terms(p)) if (mine.has(w)) df.set(w, (df.get(w) ?? 0) + 1)
  const idf = (w: string) => Math.log(1 + posts.length / (df.get(w) ?? 1))
  let total = 0
  for (const w of mine) total += idf(w)
  const tags = new Set(target.tags)
  const scored: { p: Post; s: number }[] = []
  for (const p of posts) {
    if (p.id === target.id) continue
    const theirs = terms(p)
    let words = 0
    for (const w of mine) if (theirs.has(w)) words += idf(w)
    let shared = 0
    for (const t of p.tags) if (tags.has(t)) shared++
    const s = 0.5 * (total ? words / total : 0) + 0.25 * (shared ? shared / (tags.size + p.tags.length - shared) : 0) +
      (p.category === target.category && p.category !== UNSORTED ? 0.15 : 0) +
      (p.pillar === target.pillar && p.pillar !== UNSORTED ? 0.07 : 0) + (p.style === target.style && p.style !== UNSORTED ? 0.03 : 0)
    if (s >= 0.1) scored.push({ p, s })
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.p)
}
