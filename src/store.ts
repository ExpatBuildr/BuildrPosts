import { useSyncExternalStore } from 'react'
import * as db from './lib/db'
import { DEFAULT_PILLARS, DEFAULT_STYLES, UNSORTED, emptyLibrary, hueFor } from './lib/defaults'
import { newNames } from './lib/importer'
import { contentHash, nameKey, newId } from './lib/text'
import type { HistoryEvent, ImportLog, LibraryData, Post, Settings } from './lib/types'

export interface State extends LibraryData { status: 'loading' | 'ready' | 'error'; error: string }

let state: State = { ...emptyLibrary(), status: 'loading', error: '' }
const listeners = new Set<() => void>()
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('buildrpost')

export const getState = () => state
export function useStore(): State {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, getState)
}
function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach((fn) => fn())
}

const byNewest = (a: Post, b: Post) =>
  a.importedAt !== b.importedAt ? (a.importedAt < b.importedAt ? 1 : -1) : a.id < b.id ? -1 : 1
/** Built-in names keep their given order, custom ones follow alphabetically. */
function ordered<T extends { name: string }>(items: T[], defaults: string[]): T[] {
  const rank = (n: string) => { const i = defaults.indexOf(n); return i < 0 ? defaults.length : i }
  return [...items].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name))
}
function arrange(d: LibraryData): LibraryData {
  return {
    ...d,
    posts: [...d.posts].sort(byNewest),
    pillars: ordered(d.pillars, DEFAULT_PILLARS.map((p) => p.name)),
    categories: ordered(d.categories, []),
    styles: ordered(d.styles, DEFAULT_STYLES),
    history: [...d.history].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
    imports: [...d.imports].sort((a, b) => b.date.localeCompare(a.date)),
  }
}

export async function load() {
  try { set({ ...arrange(await db.loadLibrary()), status: 'ready' }) } catch (err) {
    set({ status: 'error', error: (err as Error).message })
  }
}
// Keeps a second open window (browser tab plus installed app) in step.
if (channel) channel.onmessage = () => void load()

async function commit(changes: db.Changes, patch: Partial<LibraryData>) {
  await db.applyChanges(changes)
  set(arrange({ ...library(), ...patch }))
  channel?.postMessage('changed')
}
export function library(): LibraryData {
  const { posts, pillars, categories, styles, history, imports, settings } = state
  return { posts, pillars, categories, styles, history, imports, settings }
}

const swap = (next: Post) => state.posts.map((p) => (p.id === next.id ? next : p))
const current = (id: string) => {
  const p = state.posts.find((x) => x.id === id)
  if (!p) throw new Error('That post no longer exists.')
  return p
}
const eventFor = (p: Post): HistoryEvent =>
  ({ id: newId(), postId: p.id, text: p.text, pillar: p.pillar, publishedAt: p.publishedAt!, restoredAt: null })
const openEvent = (postId: string) => state.history.find((h) => h.postId === postId && !h.restoredAt)

export async function toggleFavorite(id: string) {
  const p = current(id)
  const next = { ...p, favorite: !p.favorite }
  await commit({ putPosts: [next] }, { posts: swap(next) })
}

export async function markSent(id: string, network: string) {
  const p = current(id)
  if (p.sentTo?.includes(network)) return
  const next = { ...p, sentTo: [...(p.sentTo ?? []), network] }
  await commit({ putPosts: [next] }, { posts: swap(next) })
}

export async function publish(id: string) {
  const p = current(id)
  if (p.published) return
  const next = { ...p, published: true, publishedAt: new Date().toISOString() }
  const event = eventFor(next)
  await commit({ putPosts: [next], putHistory: [event] }, { posts: swap(next), history: [event, ...state.history] })
}

/** Puts a post back in the available library. The history entry stays, unless this undoes a mis-tap. */
export async function unpublish(id: string, forget = false) {
  const p = current(id)
  const next = { ...p, published: false, publishedAt: null }
  const event = openEvent(id)
  if (!event) return commit({ putPosts: [next] }, { posts: swap(next) })
  if (forget) {
    return commit({ putPosts: [next], deleteHistory: [event.id] }, { posts: swap(next), history: state.history.filter((h) => h !== event) })
  }
  const closed = { ...event, restoredAt: new Date().toISOString() }
  await commit({ putPosts: [next], putHistory: [closed] }, { posts: swap(next), history: state.history.map((h) => (h === event ? closed : h)) })
}

export type PostDraft = Pick<Post, 'text' | 'pillar' | 'category' | 'style' | 'tags' | 'source' | 'origin' | 'verify' | 'publishedAt'>

/** Creates a post, or updates one when an id is given. */
export async function savePost(draft: PostDraft, id?: string) {
  const text = draft.text.trim()
  if (!text) throw new Error('Write something first.')
  const old = id ? current(id) : null
  const next: Post = old
    ? { ...old, ...draft, text, hash: contentHash(text), publishedAt: old.published ? draft.publishedAt ?? old.publishedAt : null }
    : { ...draft, text, id: newId(), tracker: 'Added by hand', importedAt: new Date().toISOString(), favorite: false, published: false, publishedAt: null, hash: contentHash(text) }
  const event = old?.published ? openEvent(old.id) : undefined
  const moved = event && { ...event, publishedAt: next.publishedAt! }
  const names = missingNames([next])
  await commit(
    { putPosts: [next], putHistory: moved ? [moved] : [], ...names.changes },
    { posts: old ? swap(next) : [next, ...state.posts], history: moved ? state.history.map((h) => (h === event ? moved : h)) : state.history, ...names.patch },
  )
}

export async function deletePost(id: string) {
  const flagged = state.posts.filter((p) => p.duplicateOf === id).map(clearFlag)
  const cleared = new Map(flagged.map((p) => [p.id, p]))
  await commit({ deletePosts: [id], putPosts: flagged }, { posts: state.posts.filter((p) => p.id !== id).map((p) => cleared.get(p.id) ?? p) })
}
/** Gives posts already in the library a new tracker name, any missing tags and a source if they have none. Keyed by content hash. */
export async function relabel(labels: Map<string, Pick<Post, 'tracker' | 'tags' | 'source'>>, doneKey: string) {
  const changed = new Map<string, Post>()
  for (const p of state.posts) {
    const l = labels.get(p.hash)
    if (!l) continue
    const tags = [...l.tags.filter((t) => !p.tags.includes(t)), ...p.tags]
    const source = p.source || l.source
    if (tags.length > p.tags.length || l.tracker !== p.tracker || source !== p.source) changed.set(p.id, { ...p, tags, source, tracker: l.tracker })
  }
  if (changed.size) await commit({ putPosts: [...changed.values()] }, { posts: state.posts.map((p) => changed.get(p.id) ?? p) })
  await saveSettings({ delivered: [...state.settings.delivered, doneKey] })
}

export async function deleteByTracker(tracker: string) {
  const gone = new Set(state.posts.filter((p) => p.tracker === tracker).map((p) => p.id))
  const history = state.history.filter((h) => gone.has(h.postId)).map((h) => h.id)
  await commit({ deletePosts: [...gone], deleteHistory: history },
    { posts: state.posts.filter((p) => !gone.has(p.id)), history: state.history.filter((h) => !gone.has(h.postId)) })
}

function clearFlag(p: Post): Post { const { duplicateOf: _drop, ...rest } = p; return rest }
export async function keepBoth(id: string) {
  const next = clearFlag(current(id))
  await commit({ putPosts: [next] }, { posts: swap(next) })
}

function missingNames(posts: Post[]) {
  const n = newNames(posts, state)
  const pillars = n.pillars.map((name) => ({ name, hue: hueFor(name) }))
  const categories = n.categories.map((name) => ({ name }))
  const styles = n.styles.map((name) => ({ name }))
  return {
    changes: { putPillars: pillars, putCategories: categories, putStyles: styles } satisfies db.Changes,
    patch: { pillars: [...state.pillars, ...pillars], categories: [...state.categories, ...categories], styles: [...state.styles, ...styles] },
  }
}

export async function commitImport(posts: Post[], log: Omit<ImportLog, 'id' | 'date' | 'added'>, delivered?: string[]) {
  const names = missingNames(posts)
  const events = posts.filter((p) => p.published).map(eventFor)
  const entry: ImportLog = { ...log, id: newId(), date: new Date().toISOString(), added: posts.length }
  const settings = delivered ? { ...state.settings, delivered } : state.settings
  await commit({ addPosts: posts, putHistory: events, putImports: posts.length ? [entry] : [], settings, ...names.changes },
    { posts: [...posts, ...state.posts], history: [...events, ...state.history], imports: posts.length ? [entry, ...state.imports] : state.imports, settings, ...names.patch })
}

type Kind = 'pillar' | 'category'
export async function saveName(kind: Kind, name: string, old?: string) {
  const clean = name.trim().replace(/\s+/g, ' ')
  if (!nameKey(clean)) throw new Error('Enter a name.')
  const list = kind === 'pillar' ? state.pillars : state.categories
  if (clean === old) return
  if ([UNSORTED, ...list.map((x) => x.name)].some((n) => n !== old && nameKey(n) === nameKey(clean))) throw new Error(`“${clean}” already exists.`)
  const posts = old ? state.posts.filter((p) => p[kind] === old).map((p) => ({ ...p, [kind]: clean })) : []
  const changed = new Map(posts.map((p) => [p.id, p]))
  const nextPosts = state.posts.map((p) => changed.get(p.id) ?? p)
  const gone = old ? [old] : []
  if (kind === 'pillar') {
    const item = { name: clean, hue: state.pillars.find((p) => p.name === old)?.hue ?? hueFor(clean) }
    await commit({ putPosts: posts, deletePillars: gone, putPillars: [item] }, { posts: nextPosts, pillars: [...state.pillars.filter((p) => p.name !== old), item] })
  } else {
    await commit({ putPosts: posts, deleteCategories: gone, putCategories: [{ name: clean }] },
      { posts: nextPosts, categories: [...state.categories.filter((p) => p.name !== old), { name: clean }] })
  }
}
/** Removes the group only. Its posts move to Unsorted. */
export async function deleteName(kind: Kind, name: string) {
  const posts = state.posts.filter((p) => p[kind] === name).map((p) => ({ ...p, [kind]: UNSORTED }))
  const changed = new Map(posts.map((p) => [p.id, p]))
  const nextPosts = state.posts.map((p) => changed.get(p.id) ?? p)
  if (kind === 'pillar') await commit({ putPosts: posts, deletePillars: [name] }, { posts: nextPosts, pillars: state.pillars.filter((p) => p.name !== name) })
  else await commit({ putPosts: posts, deleteCategories: [name] }, { posts: nextPosts, categories: state.categories.filter((p) => p.name !== name) })
}

export async function saveSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch }
  await commit({ settings }, { settings })
}

export async function replaceAll(next: LibraryData, reason: string) {
  const date = new Date().toISOString()
  await db.replaceLibrary(library(), next, { id: `${date}-${newId()}`, date, reason, count: state.posts.length })
  set(arrange(next))
  channel?.postMessage('changed')
}
