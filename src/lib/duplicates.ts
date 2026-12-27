import { hashNormalized, normalizeText } from './text'

export interface DupEntry { id: string; text: string; where: 'library' | 'batch' }
export interface DupMatch extends DupEntry { kind: 'exact' | 'near'; score: number }

function bigrams(normalized: string): Set<string> {
  const w = normalized.split(' ')
  const out = new Set<string>()
  for (let i = 0; i < w.length - 1; i++) out.add(w[i] + ' ' + w[i + 1])
  return out
}

/**
 * Exact matches come from a hash of the normalized text. Near matches share word pairs:
 * an inverted index finds candidates, so cost follows real overlap instead of library size.
 */
export class DuplicateIndex {
  private entries: DupEntry[] = []
  private sizes: number[] = []
  private byHash = new Map<string, number[]>()
  private byGram = new Map<string, number[]>()

  add(entry: DupEntry) {
    const i = this.entries.push(entry) - 1
    const norm = normalizeText(entry.text)
    push(this.byHash, hashNormalized(norm), i)
    const grams = bigrams(norm)
    this.sizes.push(grams.size)
    for (const g of grams) push(this.byGram, g, i)
  }

  find(text: string): DupMatch | null {
    const norm = normalizeText(text)
    for (const i of this.byHash.get(hashNormalized(norm)) ?? []) {
      if (normalizeText(this.entries[i].text) === norm) return { ...this.entries[i], kind: 'exact', score: 1 }
    }
    const grams = bigrams(norm)
    if (grams.size < 3) return null
    const shared = new Map<number, number>()
    for (const g of grams) for (const i of this.byGram.get(g) ?? []) shared.set(i, (shared.get(i) ?? 0) + 1)
    let best = -1, bestScore = 0
    for (const [i, n] of shared) {
      const size = this.sizes[i]
      const jaccard = n / (grams.size + size - n)
      const smaller = Math.min(grams.size, size)
      // One post wholly inside another (an added intro or closing line) also counts.
      const contained = smaller >= 7 ? n / smaller : 0
      const score = jaccard >= 0.5 ? jaccard : contained >= 0.8 ? contained * 0.9 : 0
      if (score > bestScore) { best = i; bestScore = score }
    }
    return best < 0 ? null : { ...this.entries[best], kind: 'near', score: Math.min(bestScore, 0.99) }
  }
}

function push(map: Map<string, number[]>, key: string, value: number) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}
