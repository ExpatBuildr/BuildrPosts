import { emptyLibrary, hueFor } from './defaults'
import { parseJson } from './importer'
import { contentHash } from './text'
import type { HistoryEvent, ImportLog, LibraryData, Named, Pillar, Post } from './types'

const VERSION = 1

export function backupJson(data: LibraryData, now = new Date()): string {
  return JSON.stringify({ app: 'buildrpost', kind: 'backup', version: VERSION, exportedAt: now.toISOString(), ...data })
}

/** Posts only, in the same shape the importer reads. */
export function postsJson(posts: Post[]): string {
  return JSON.stringify({
    posts: posts.map((p) => ({
      id: p.id, text: p.text, pillar: p.pillar, category: p.category, style: p.style, tags: p.tags,
      tracker: p.tracker, source: p.source, origin: p.origin, verification_required: p.verify,
      favorite: p.favorite, published: p.published, published_at: p.publishedAt, imported_at: p.importedAt,
    })),
  }, null, 2)
}

/** Checks a backup completely before anything is replaced. Throws a readable error if it can not be trusted. */
export function parseBackup(content: string): LibraryData {
  let raw: Record<string, unknown>
  try { raw = parseJson(content) as Record<string, unknown> } catch { throw new Error('This file is not valid JSON.') }
  if (!raw || raw.app !== 'buildrpost' || raw.kind !== 'backup' || !Array.isArray(raw.posts)) {
    throw new Error('This is not a BuildrPost backup. To add posts from a tracker, use Import instead.')
  }
  if (typeof raw.version !== 'number' || raw.version > VERSION) {
    throw new Error('This backup was made by a newer version of BuildrPost. Update the app first.')
  }
  const base = emptyLibrary()
  const s = (v: unknown, d = '') => (typeof v === 'string' ? v : d)
  const date = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null)
  const ids = new Set<string>()
  const posts = (raw.posts as Partial<Post>[]).map((p, i): Post => {
    if (!p || typeof p.id !== 'string' || typeof p.text !== 'string' || !p.text.trim() || ids.has(p.id)) {
      throw new Error(`Post ${i + 1} in this backup is damaged, so nothing was restored.`)
    }
    ids.add(p.id)
    return {
      id: p.id, text: p.text, pillar: s(p.pillar, 'Unsorted'), category: s(p.category, 'Unsorted'), style: s(p.style, 'Unsorted'),
      tags: Array.isArray(p.tags) ? p.tags.filter((t) => typeof t === 'string') : [],
      tracker: s(p.tracker), source: s(p.source), origin: p.origin === 'generated' ? 'generated' : 'original',
      importedAt: date(p.importedAt) ?? new Date().toISOString(), favorite: p.favorite === true,
      published: p.published === true, publishedAt: p.published === true ? date(p.publishedAt) ?? new Date().toISOString() : null,
      verify: p.verify === true, hash: contentHash(p.text),
      ...(Array.isArray(p.sentTo) ? { sentTo: p.sentTo.filter((n) => typeof n === 'string') } : {}),
      ...(typeof p.duplicateOf === 'string' ? { duplicateOf: p.duplicateOf } : {}),
    }
  })
  const list = <T,>(v: unknown, ok: (x: T) => boolean): T[] => (Array.isArray(v) ? (v as T[]).filter((x) => x && ok(x)) : [])
  const uniq = <T extends Named>(items: T[]) => [...new Map(items.map((x) => [x.name, x])).values()]
  const named = (x: Named) => typeof x.name === 'string' && !!x.name
  const settings = (raw.settings ?? {}) as Partial<LibraryData['settings']>
  return {
    posts,
    pillars: uniq(list<Pillar>(raw.pillars, named).map((p) => ({ name: p.name, hue: typeof p.hue === 'number' ? p.hue : hueFor(p.name) }))),
    categories: uniq(list<Named>(raw.categories, named).map((c) => ({ name: c.name }))),
    styles: uniq(list<Named>(raw.styles, named).map((c) => ({ name: c.name }))),
    history: list<HistoryEvent>(raw.history, (h) => typeof h.id === 'string' && !!date(h.publishedAt) && typeof h.text === 'string'),
    imports: list<ImportLog>(raw.imports, (x) => typeof x.id === 'string' && !!date(x.date) && Array.isArray(x.files)),
    settings: {
      hidePublished: typeof settings.hidePublished === 'boolean' ? settings.hidePublished : base.settings.hidePublished,
      theme: settings.theme === 'light' || settings.theme === 'dark' ? settings.theme : 'auto',
      lastBackupAt: date(settings.lastBackupAt),
      delivered: Array.isArray(settings.delivered) ? settings.delivered.filter((h) => typeof h === 'string') : [],
    },
  }
}
