import { UNSORTED } from './defaults'
import { DuplicateIndex, type DupMatch } from './duplicates'
import { contentHash, nameKey, newId } from './text'
import type { LibraryData, Origin, Post } from './types'

export interface ImportFile { name: string; content: string }
export interface Candidate {
  key: string
  file: string
  row: number
  post: Post
  status: 'new' | 'exact' | 'near'
  match: DupMatch | null
  warnings: string[]
  include: boolean
}
export interface Rejected { file: string; row: number | null; reason: string; raw: string }
export interface Analysis {
  files: string[]
  total: number
  candidates: Candidate[]
  rejected: Rejected[]
}
export interface NewNames { pillars: string[]; categories: string[]; styles: string[]; tags: string[] }

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const squash = (k: string) => k.toLowerCase().replace(/[^a-z]/g, '')

const FIELDS = {
  id: ['id', 'postid', 'uniqueid', 'uid'],
  text: ['text', 'posttext', 'fulltext', 'post', 'content', 'body', 'copy', 'caption'],
  pillar: ['pillar', 'primarypillar', 'contentpillar'],
  category: ['category', 'subcategory', 'topic'],
  style: ['style', 'writingstyle', 'contentstyle'],
  tags: ['tags', 'hashtags', 'keywords'],
  tracker: ['tracker', 'sourcetracker', 'trackername'],
  source: ['source', 'originalsource', 'sourceurl', 'url', 'author'],
  origin: ['origin', 'type', 'posttype'],
  verify: ['verify', 'verificationrequired', 'requiresverification', 'needsverification', 'verificationneeded'],
  favorite: ['favorite', 'isfavorite', 'favourite'],
  published: ['published', 'ispublished'],
  publishedAt: ['publishedat', 'publicationdate', 'datepublished', 'publisheddate'],
  importedAt: ['importedat'],
} as const

function fieldsOf(rec: Rec) {
  const flat = new Map(Object.entries(rec).map(([k, v]) => [squash(k), v]))
  return (field: keyof typeof FIELDS): unknown => {
    for (const alias of FIELDS[field]) {
      const v = flat.get(alias)
      if (v !== undefined && v !== null && v !== '') return v
    }
    return undefined
  }
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const bool = (v: unknown): boolean => v === true || v === 1 || (typeof v === 'string' && /^(true|yes|y|1|required)$/i.test(v.trim()))
const isoDate = (v: unknown): string | null => {
  if (typeof v !== 'string' && typeof v !== 'number') return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}
function originOf(v: unknown): Origin | null {
  const s = str(v).toLowerCase()
  if (/generat|\bai\b|rewrit|remix/.test(s)) return 'generated'
  if (/original|curated|found|sourced/.test(s)) return 'original'
  return null
}

/** Accepts bare JSON or JSON inside a Markdown code fence, which is how Claude often returns it. */
export function parseJson(content: string): unknown {
  const text = content.replace(/^\uFEFF/, '').trim()
  try { return JSON.parse(text) } catch (err) {
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
    if (fence) return JSON.parse(fence[1])
    throw err
  }
}

interface Row { value: unknown; origin: Origin | null }

/** Finds the post list: a bare array, or any arrays of posts inside an object (posts, original_posts, generated_posts...). */
function extract(root: unknown): { rows: Row[]; tracker: string } {
  if (Array.isArray(root)) return { rows: root.map((value) => ({ value, origin: null })), tracker: '' }
  if (!isRec(root)) return { rows: [], tracker: '' }
  const get = fieldsOf(root)
  if (typeof get('text') === 'string') return { rows: [{ value: root, origin: null }], tracker: '' }
  const tracker = str(get('tracker')) || str(get('source')) || str(root.name)
  const rows: Row[] = []
  const known = /post|item|record|entr|content|data|original|generated/i
  for (const [key, value] of Object.entries(root)) {
    if (!known.test(key)) continue
    if (Array.isArray(value)) for (const v of value) rows.push({ value: v, origin: originOf(key) })
    else if (isRec(value)) {
      const inner = extract(value)
      for (const r of inner.rows) rows.push({ value: r.value, origin: r.origin ?? originOf(key) })
    }
  }
  return { rows, tracker }
}

/** Maps incoming names onto existing ones so spelling variants do not create near-identical groups. */
class NameMatcher {
  private map = new Map<string, string>()
  constructor(names: string[], aliases: Record<string, string> = {}) {
    for (const n of names) this.map.set(nameKey(n), n)
    for (const [a, n] of Object.entries(aliases)) if (this.map.has(nameKey(n)) && !this.map.has(nameKey(a))) this.map.set(nameKey(a), n)
  }
  resolve(name: string): string {
    const key = nameKey(name)
    if (!key) return UNSORTED
    const found = this.map.get(key)
    if (found) return found
    this.map.set(key, name)
    return name
  }
}

const STYLE_ALIASES = {
  Story: 'Storytelling', Question: 'Questions', Education: 'Educational', Stat: 'Statistics',
  Contrarian: 'Contrarian Takes', Controversial: 'Controversial Opinions', Observation: 'Short Observations',
  'Personal Experience': 'Personal Experiences', 'Personal Story': 'Personal Experiences', Hook: 'Engagement Hooks',
  Engagement: 'Engagement Hooks', Advice: 'Practical Advice', Promo: 'Promotional', Promotion: 'Promotional',
}

function preview(v: unknown): string {
  const s = typeof v === 'string' ? v : JSON.stringify(v) ?? String(v)
  return s.length > 200 ? s.slice(0, 200) + '…' : s
}

const breathe = () => new Promise<void>((r) => setTimeout(r, 0))

/** Reads and checks files without touching the database. Nothing is saved until the review is confirmed. */
export async function analyzeImport(
  files: ImportFile[], library: Pick<LibraryData, 'posts' | 'pillars' | 'categories' | 'styles'>,
  now = new Date(), onProgress?: (done: number, total: number) => void,
): Promise<Analysis> {
  const rejected: Rejected[] = []
  const queue: { file: string; row: number; value: unknown; origin: Origin | null; tracker: string }[] = []
  for (const f of files) {
    let root: unknown
    try { root = parseJson(f.content) } catch (err) {
      rejected.push({ file: f.name, row: null, reason: `Not valid JSON: ${(err as Error).message}`, raw: preview(f.content) })
      continue
    }
    const { rows, tracker } = extract(root)
    if (!rows.length) rejected.push({ file: f.name, row: null, reason: 'No list of posts found in this file', raw: preview(root) })
    const fallback = tracker || f.name.replace(/\.[^.]+$/, '')
    rows.forEach((r, i) => queue.push({ file: f.name, row: i + 1, ...r, tracker: fallback }))
  }

  const index = new DuplicateIndex()
  for (let i = 0; i < library.posts.length; i++) {
    index.add({ id: library.posts[i].id, text: library.posts[i].text, where: 'library' })
    if (i % 1000 === 999) await breathe()
  }
  const usedIds = new Set(library.posts.map((p) => p.id))
  const pillars = new NameMatcher([UNSORTED, ...library.pillars.map((p) => p.name)])
  const categories = new NameMatcher([UNSORTED, ...library.categories.map((c) => c.name)])
  const styles = new NameMatcher([UNSORTED, ...library.styles.map((s) => s.name)], STYLE_ALIASES)
  const trackers = new NameMatcher([...new Set(library.posts.map((p) => p.tracker))].filter(Boolean))
  const tagNames = new NameMatcher([...new Set(library.posts.flatMap((p) => p.tags))])
  const candidates: Candidate[] = []

  for (let i = 0; i < queue.length; i++) {
    if (i % 200 === 0) { onProgress?.(i, queue.length); await breathe() }
    const { file, row, value, tracker } = queue[i]
    const reject = (reason: string) => rejected.push({ file, row, reason, raw: preview(value) })
    if (!isRec(value)) { reject('Record is not an object'); continue }
    const get = fieldsOf(value)
    const rawText = get('text')
    if (rawText === undefined) { reject('Missing post text'); continue }
    if (typeof rawText !== 'string') { reject('Post text is not a string'); continue }
    const text = rawText.replace(/\r\n?/g, '\n').trim()
    if (!text) { reject('Post text is empty'); continue }

    const warnings: string[] = []
    const named = (field: 'pillar' | 'category' | 'style', m: NameMatcher) => {
      const v = str(get(field))
      if (!v) { warnings.push(`No ${field}, filed under ${UNSORTED}`); return UNSORTED }
      return m.resolve(v)
    }
    const rawTags = get('tags')
    const tagList = Array.isArray(rawTags) ? rawTags.map(str) : str(rawTags).split(/[,;]|\s(?=#)/)
    const tags = [...new Set(tagList.map((t) => t.trim().replace(/^#/, '')).filter(Boolean).map((t) => tagNames.resolve(t)))]
    let origin = originOf(get('origin')) ?? queue[i].origin
    if (!origin) { origin = 'original'; warnings.push('No origin given, marked as original') }

    let id = str(get('id'))
    if (id && usedIds.has(id)) id = ''
    if (!id) id = newId()
    usedIds.add(id)

    const publishedAt = isoDate(get('publishedAt'))
    const published = bool(get('published'))
    // Some exports name the tracker under "source". File it as the tracker so it can be filtered on.
    const source = str(get('source'))
    const ownTracker = str(get('tracker')) || (/\btracker\b/i.test(source) ? source : '')
    const post: Post = {
      id, text, tags, origin,
      pillar: named('pillar', pillars), category: named('category', categories), style: named('style', styles),
      tracker: trackers.resolve(ownTracker || tracker), source: source === ownTracker ? '' : source,
      importedAt: isoDate(get('importedAt')) ?? now.toISOString(),
      favorite: bool(get('favorite')), published, publishedAt: published ? publishedAt ?? now.toISOString() : null,
      verify: bool(get('verify')), hash: contentHash(text),
    }
    const match = index.find(text)
    const status = match?.kind ?? 'new'
    // Exact copies start unticked because the text is already saved. Near matches are kept and flagged.
    candidates.push({ key: `${i}`, file, row, post, status, match, warnings, include: status !== 'exact' })
    index.add({ id, text, where: 'batch' })
  }
  onProgress?.(queue.length, queue.length)
  return { files: files.map((f) => f.name), total: queue.length, candidates, rejected }
}

/** Posts the user kept, with duplicate flags pointing only at posts that will really exist. */
export function selectedPosts(analysis: Analysis): Post[] {
  const kept = analysis.candidates.filter((c) => c.include)
  const ids = new Set(kept.map((c) => c.post.id))
  return kept.map(({ post, match }) =>
    match && (match.where === 'library' || ids.has(match.id)) ? { ...post, duplicateOf: match.id } : post)
}

export function newNames(posts: Post[], library: Pick<LibraryData, 'posts' | 'pillars' | 'categories' | 'styles'>): NewNames {
  const fresh = (have: string[], want: string[]) => {
    const known = new Set([UNSORTED, ...have])
    return [...new Set(want)].filter((n) => !known.has(n))
  }
  return {
    pillars: fresh(library.pillars.map((p) => p.name), posts.map((p) => p.pillar)),
    categories: fresh(library.categories.map((p) => p.name), posts.map((p) => p.category)),
    styles: fresh(library.styles.map((p) => p.name), posts.map((p) => p.style)),
    tags: fresh(library.posts.flatMap((p) => p.tags), posts.flatMap((p) => p.tags)),
  }
}
