import { contentHash } from '../src/lib/text'
import type { Post } from '../src/lib/types'
let n = 0
export function post(p: Partial<Post> = {}): Post {
  n++
  const text = p.text ?? `Post number ${n}`
  return { id: `p${n}`, text, pillar: 'Remote Work', category: 'Tools', style: 'Educational', tags: [], tracker: 'T', source: '', origin: 'generated',
    importedAt: '2026-01-01T00:00:00.000Z', favorite: false, published: false, publishedAt: null, verify: false, hash: contentHash(text), ...p }
}
const W = 'client invoice remote island visa budget laptop founder market launch email coffee deadline habit focus travel income skill offer design code team hire write ship learn plan price trust growth quiet simple brave early honest weekly local global steady'.split(' ')
/** Deterministic, varied text so timing and duplicate checks are repeatable. */
export function bulk(count: number, seed = 1): string[] {
  let s = seed
  const r = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32)
  return Array.from({ length: count }, (_, i) => Array.from({ length: 20 + Math.floor(r() * 60) }, () => W[Math.floor(r() * W.length)] + (r() < .3 ? Math.floor(r() * 50) : '')).join(' ') + ` item${i}x${seed}`)
}
