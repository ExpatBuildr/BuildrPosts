import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { emptyLibrary } from './defaults'
import type { HistoryEvent, ImportLog, LibraryData, Named, Pillar, Post, Settings, Snapshot, SnapshotInfo } from './types'

interface Schema extends DBSchema {
  posts: { key: string; value: Post }
  pillars: { key: string; value: Pillar }
  categories: { key: string; value: Named }
  styles: { key: string; value: Named }
  history: { key: string; value: HistoryEvent }
  imports: { key: string; value: ImportLog }
  settings: { key: string; value: Settings }
  snapshots: { key: string; value: Snapshot }
}
const LIBRARY = ['posts', 'pillars', 'categories', 'styles', 'history', 'imports', 'settings'] as const
const KEEP_SNAPSHOTS = 3

let opening: Promise<IDBPDatabase<Schema>> | null = null
function db() {
  return (opening ??= openDB<Schema>('buildrpost', 1, {
    upgrade(d, _old, _new, tx) {
      d.createObjectStore('posts', { keyPath: 'id' })
      for (const s of ['pillars', 'categories', 'styles'] as const) d.createObjectStore(s, { keyPath: 'name' })
      for (const s of ['history', 'imports', 'snapshots'] as const) d.createObjectStore(s, { keyPath: 'id' })
      d.createObjectStore('settings')
      const start = emptyLibrary()
      for (const p of start.pillars) void tx.objectStore('pillars').put(p)
      for (const s of start.styles) void tx.objectStore('styles').put(s)
      void tx.objectStore('settings').put(start.settings, 'app')
    },
  }))
}

export async function loadLibrary(): Promise<LibraryData> {
  const tx = (await db()).transaction(LIBRARY)
  const [posts, pillars, categories, styles, history, imports, settings] = await Promise.all([
    tx.objectStore('posts').getAll(), tx.objectStore('pillars').getAll(), tx.objectStore('categories').getAll(),
    tx.objectStore('styles').getAll(), tx.objectStore('history').getAll(), tx.objectStore('imports').getAll(),
    tx.objectStore('settings').get('app'),
  ])
  return { posts, pillars, categories, styles, history, imports, settings: { ...emptyLibrary().settings, ...settings } }
}

export interface Changes {
  /** Inserted with add(): the whole transaction fails if any id exists, so an import can never overwrite a post. */
  addPosts?: Post[]
  putPosts?: Post[]
  deletePosts?: string[]
  putPillars?: Pillar[]
  deletePillars?: string[]
  putCategories?: Named[]
  deleteCategories?: string[]
  putStyles?: Named[]
  putHistory?: HistoryEvent[]
  deleteHistory?: string[]
  putImports?: ImportLog[]
  settings?: Settings
}

/** Applies every change in one transaction: all of it is saved or none of it is. */
export async function applyChanges(c: Changes): Promise<void> {
  const tx = (await db()).transaction(LIBRARY, 'readwrite')
  const ops: Promise<unknown>[] = []
  c.addPosts?.forEach((p) => ops.push(tx.objectStore('posts').add(p)))
  c.putPosts?.forEach((p) => ops.push(tx.objectStore('posts').put(p)))
  c.deletePosts?.forEach((id) => ops.push(tx.objectStore('posts').delete(id)))
  c.putPillars?.forEach((p) => ops.push(tx.objectStore('pillars').put(p)))
  c.deletePillars?.forEach((n) => ops.push(tx.objectStore('pillars').delete(n)))
  c.putCategories?.forEach((p) => ops.push(tx.objectStore('categories').put(p)))
  c.deleteCategories?.forEach((n) => ops.push(tx.objectStore('categories').delete(n)))
  c.putStyles?.forEach((p) => ops.push(tx.objectStore('styles').put(p)))
  c.putHistory?.forEach((h) => ops.push(tx.objectStore('history').put(h)))
  c.deleteHistory?.forEach((id) => ops.push(tx.objectStore('history').delete(id)))
  c.putImports?.forEach((x) => ops.push(tx.objectStore('imports').put(x)))
  if (c.settings) ops.push(tx.objectStore('settings').put(c.settings, 'app'))
  await Promise.all([...ops, tx.done])
}

/** Swaps the whole library, saving the current one as a restore point in the same transaction. */
export async function replaceLibrary(current: LibraryData, next: LibraryData, snapshot: SnapshotInfo): Promise<void> {
  const tx = (await db()).transaction([...LIBRARY, 'snapshots'] as const, 'readwrite')
  const ops: Promise<unknown>[] = []
  if (current.posts.length) {
    ops.push(tx.objectStore('snapshots').put({ ...snapshot, data: current }))
    const keys = (await tx.objectStore('snapshots').getAllKeys()).filter((k) => k !== snapshot.id).sort()
    for (const k of keys.slice(0, Math.max(0, keys.length + 1 - KEEP_SNAPSHOTS))) ops.push(tx.objectStore('snapshots').delete(k))
  }
  for (const s of LIBRARY) ops.push(tx.objectStore(s).clear())
  for (const p of next.posts) ops.push(tx.objectStore('posts').add(p))
  for (const p of next.pillars) ops.push(tx.objectStore('pillars').put(p))
  for (const p of next.categories) ops.push(tx.objectStore('categories').put(p))
  for (const p of next.styles) ops.push(tx.objectStore('styles').put(p))
  for (const p of next.history) ops.push(tx.objectStore('history').put(p))
  for (const p of next.imports) ops.push(tx.objectStore('imports').put(p))
  ops.push(tx.objectStore('settings').put(next.settings, 'app'))
  await Promise.all([...ops, tx.done])
}

export async function listSnapshots(): Promise<SnapshotInfo[]> {
  const all = await (await db()).getAll('snapshots')
  return all.map(({ data: _data, ...info }) => info).sort((a, b) => b.date.localeCompare(a.date))
}
export async function getSnapshot(id: string) { return (await db()).get('snapshots', id) }
