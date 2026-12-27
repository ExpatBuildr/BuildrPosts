export type Origin = 'original' | 'generated'

export interface Post {
  id: string
  text: string
  pillar: string
  category: string
  style: string
  tags: string[]
  /** Which research tracker supplied the post. */
  tracker: string
  /** Where the post originally came from: a handle, publication or URL. */
  source: string
  origin: Origin
  importedAt: string
  favorite: boolean
  published: boolean
  publishedAt: string | null
  verify: boolean
  hash: string
  /** Set when the post was flagged as a possible duplicate and still needs review. */
  duplicateOf?: string
  /** Networks this post was opened in. Whether it was then published there is not knowable. */
  sentTo?: string[]
}

export interface Pillar { name: string; hue: number }
export interface Named { name: string }

export interface HistoryEvent {
  id: string
  postId: string
  text: string
  pillar: string
  publishedAt: string
  restoredAt: string | null
}

export interface ImportLog {
  id: string
  date: string
  files: string[]
  added: number
  skipped: number
  flagged: number
  invalid: number
}

export interface Settings {
  hidePublished: boolean
  theme: 'auto' | 'light' | 'dark'
  lastBackupAt: string | null
  /** Content hashes of built-in posts already offered, so deleted ones do not return. */
  delivered: string[]
}

export interface LibraryData {
  posts: Post[]
  pillars: Pillar[]
  categories: Named[]
  styles: Named[]
  history: HistoryEvent[]
  imports: ImportLog[]
  settings: Settings
}

export interface Snapshot { id: string; date: string; reason: string; count: number; data: LibraryData }
export type SnapshotInfo = Omit<Snapshot, 'data'>
