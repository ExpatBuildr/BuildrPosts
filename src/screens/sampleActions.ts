import { analyzeImport, selectedPosts } from '../lib/importer'
import { commitImport, library } from '../store'

export const SAMPLE_TRACKER = 'BuildrPost samples'

export async function loadSample() {
  const { default: sample } = await import('../../samples/sample-tracker.json')
  const a = await analyzeImport([{ name: 'sample-tracker.json', content: JSON.stringify(sample) }], library())
  const posts = selectedPosts(a)
  await commitImport(posts, { files: a.files, skipped: a.total - posts.length, flagged: posts.filter((p) => p.duplicateOf).length, invalid: a.rejected.length })
}
