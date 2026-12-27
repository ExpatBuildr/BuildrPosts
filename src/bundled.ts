import { analyzeImport, selectedPosts, type ImportFile } from './lib/importer'
import type { Post } from './lib/types'
import { commitImport, library, relabel } from './store'

// Every JSON file in the private jsons/ folder is built into the app. Git ignores that folder.
const FILES = import.meta.glob<unknown>('../jsons/*.json', { import: 'default' })
/** Change this when built-in posts get new tags, tracker names or sources, so phones that already have them catch up once. */
const LABELS = 'labels:2026-12-27-learn'
export const hasBundled = Object.keys(FILES).length > 0

export const readBundled = (): Promise<ImportFile[]> => Promise.all(Object.entries(FILES).map(async ([path, load]) =>
  ({ name: path.split('/').pop()!, content: JSON.stringify(await load()) })))

/**
 * Adds posts that shipped with the app and returns how many were new. Each post is offered once,
 * so one you deleted stays deleted after an update. `again` offers them all, for an emptied library.
 */
export async function addBundled(files: ImportFile[], again = false): Promise<number> {
  const a = await analyzeImport(files, library())
  if (!library().settings.delivered.includes(LABELS)) {
    const labels = new Map<string, Pick<Post, 'tracker' | 'tags' | 'source'>>()
    for (const { post } of a.candidates) if (!labels.has(post.hash)) labels.set(post.hash, post)
    await relabel(labels, LABELS)
  }
  const seen = new Set(again ? [] : library().settings.delivered)
  const hashes = a.candidates.map((c) => c.post.hash)
  if (hashes.every((h) => seen.has(h))) return 0
  const wanted = a.candidates.filter((c) => c.status !== 'exact' && !seen.has(c.post.hash))
  const posts = selectedPosts({ ...a, candidates: wanted.map((c) => ({ ...c, include: true })) })
  const delivered = [...new Set([...library().settings.delivered, ...hashes])]
  await commitImport(posts, { files: a.files, skipped: a.candidates.length - posts.length, flagged: posts.filter((p) => p.duplicateOf).length, invalid: a.rejected.length }, delivered)
  return posts.length
}
