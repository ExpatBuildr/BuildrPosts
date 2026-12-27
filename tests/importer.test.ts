import { describe, expect, it } from 'vitest'
import one from '../samples/sample-tracker.json'
import two from '../samples/sample-tracker-2.json'
import { emptyLibrary } from '../src/lib/defaults'
import { analyzeImport, newNames, selectedPosts } from '../src/lib/importer'
import { contentHash } from '../src/lib/text'
import { bulk, post } from './make'

const file = (v: unknown, name = 'x.json') => ({ name, content: typeof v === 'string' ? v : JSON.stringify(v) })

describe('import', () => {
  it('reads the sample library cleanly', async () => {
    const a = await analyzeImport([file(one)], emptyLibrary())
    expect(a.rejected).toEqual([])
    expect(a.candidates.map((c) => [c.status, c.warnings]).filter(([s, w]) => s !== 'new' || w!.length)).toEqual([])
    expect(newNames(selectedPosts(a), emptyLibrary()).pillars).toEqual([])
    expect(newNames(selectedPosts(a), emptyLibrary()).styles).toEqual([])
  })
  it('sorts a second tracker into new, near, exact and invalid', async () => {
    const lib = emptyLibrary()
    lib.posts = selectedPosts(await analyzeImport([file(one)], lib))
    lib.categories = newNames(lib.posts, lib).categories.map((name) => ({ name }))
    const before = structuredClone(lib)
    const a = await analyzeImport([file(two)], lib)
    expect(a.candidates.map((c) => c.status)).toEqual(['exact', 'near', 'new', 'new'])
    expect(a.candidates.map((c) => c.include)).toEqual([false, true, true, true])
    expect(a.rejected.map((r) => r.reason)).toEqual(['Post text is empty', 'Missing post text', 'Record is not an object'])
    const [exact, near, clash, fresh] = a.candidates.map((c) => c.post)
    expect(exact).toMatchObject({ origin: 'original', style: 'Short Observations', tags: ['async', 'teams'] })
    expect(near).toMatchObject({ pillar: 'Making Money Online', category: 'First Income', style: 'Hot Takes' })
    expect(clash.id).not.toBe('sample-001')
    expect(fresh).toMatchObject({ verify: true, tracker: 'Second Tracker', origin: 'generated' })
    const posts = selectedPosts(a)
    expect(posts.map((p) => !!p.duplicateOf)).toEqual([true, false, false])
    expect(newNames(posts, lib)).toEqual({ pillars: ['Productivity'], categories: ['Tools', 'Email Habits'], styles: [], tags: ['testing'] })
    expect(lib).toEqual(before)
  })
  it('finds duplicates across files in one import, and drops flags to unselected posts', async () => {
    const a = await analyzeImport([file([{ text: 'Hello there world' }], 'a.json'), file([{ text: 'hello, THERE world!! 🎉' }], 'b.json')], emptyLibrary())
    expect(a.candidates[1]).toMatchObject({ status: 'exact', match: { where: 'batch' } })
    a.candidates[0].include = false
    a.candidates[1].include = true
    expect(selectedPosts(a)[0].duplicateOf).toBeUndefined()
  })
  it('accepts code fences, reports broken files, and still reads the good ones', async () => {
    const a = await analyzeImport([file('Here you go:\n```json\n[{"text":"Fenced"}]\n```'), file('{oops', 'bad.json'), file({ hello: 1 }, 'none.json')], emptyLibrary())
    expect(a.candidates.map((c) => c.post.text)).toEqual(['Fenced'])
    expect(a.rejected.map((r) => r.file)).toEqual(['bad.json', 'none.json'])
  })
  it('uses a tracker named under source, but leaves real sources alone', async () => {
    const a = await analyzeImport([file([{ text: 'One', source: 'Crypto Posts Tracker' }, { text: 'Two', source: '@someone' }], 'lib.json')], emptyLibrary())
    expect(a.candidates.map((c) => [c.post.tracker, c.post.source])).toEqual([['Crypto Posts Tracker', ''], ['lib', '@someone']])
  })
  it('keeps emoji, line breaks and non-Latin text exactly', async () => {
    const text = 'Line one 🇵🇭\n\nライン two — “quoted”'
    expect((await analyzeImport([file([{ text }])], emptyLibrary())).candidates[0].post.text).toBe(text)
    expect(contentHash('🎉')).not.toBe(contentHash('🔥'))
  })
  it('checks 2,000 posts against 10,000 quickly with no false matches', async () => {
    const lib = emptyLibrary()
    lib.posts = bulk(10_000).map((text) => post({ text }))
    const t = performance.now()
    const a = await analyzeImport([file(bulk(2000, 7).map((text) => ({ text })))], lib)
    console.log(`import check: ${Math.round(performance.now() - t)} ms`)
    expect(a.candidates.every((c) => c.status === 'new')).toBe(true)
    expect(performance.now() - t).toBeLessThan(15_000)
  }, 20_000)
})
