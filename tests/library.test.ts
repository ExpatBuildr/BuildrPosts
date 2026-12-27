import { describe, expect, it } from 'vitest'
import one from '../samples/sample-tracker.json'
import { backupJson, parseBackup, postsJson } from '../src/lib/backup'
import { emptyLibrary } from '../src/lib/defaults'
import { isDeep, isEngaging, isOpportunity, isQuick, recommend, surprise } from '../src/lib/discovery'
import { filterPosts, NO_FILTERS } from '../src/lib/filter'
import { analyzeImport, selectedPosts } from '../src/lib/importer'
import { lengthOn, NETWORKS } from '../src/lib/networks'
import { similarPosts } from '../src/lib/similar'
import { bulk, post } from './make'

const samples = async () => selectedPosts(await analyzeImport([{ name: 's', content: JSON.stringify(one) }], emptyLibrary()))

describe('filters', () => {
  const list = [
    post({ id: 'a', text: 'Remote jobs in Manila', favorite: true, tracker: 'One', importedAt: new Date('2026-02-02T09:00:00').toISOString() }),
    post({ id: 'b', text: 'Manila coffee', pillar: 'Philippines Living', published: true, publishedAt: '2026-01-05T00:00:00Z', origin: 'original' }),
    post({ id: 'c', text: 'Pricing', style: 'Hot Takes', tags: ['manila'] }),
  ]
  const ids = (f: object, hide = false) => filterPosts(list, { ...NO_FILTERS, ...f }, hide).map((p) => p.id)
  it('searches text and labels, all words required', () => {
    expect(ids({ q: 'MANILA' })).toEqual(['a', 'b', 'c'])
    expect(ids({ q: 'manila jobs' })).toEqual(['a'])
  })
  it('combines filters', () => {
    expect(ids({ pillars: ['Remote Work', 'Philippines Living'], origin: 'generated' })).toEqual(['a', 'c'])
    expect(ids({ q: 'manila', styles: ['Hot Takes'] })).toEqual(['c'])
    expect(ids({ trackers: ['One'], favorite: 'yes', from: '2026-02-02', to: '2026-02-02' })).toEqual(['a'])
    expect(ids({ trackers: ['One'], from: '2026-02-03' })).toEqual([])
  })
  it('hides published posts unless they are asked for', () => {
    expect(ids({}, true)).toEqual(['a', 'c'])
    expect(ids({ published: 'yes' }, true)).toEqual(['b'])
  })
})

describe('discovery', () => {
  it('gives five picks from different pillars and styles', async () => {
    const posts = await samples()
    for (let i = 0; i < 50; i++) {
      const r = recommend(posts)
      expect(new Set(r.map((p) => p.pillar)).size).toBe(5)
      expect(new Set(r.map((p) => p.style)).size).toBe(5)
    }
  })
  it('handles tiny libraries', () => {
    expect(recommend([])).toEqual([])
    expect(surprise([])).toBeNull()
    const p = post()
    expect(recommend([p])).toEqual([p])
    expect(surprise([p], p.id)).toBe(p)
  })
  it('has sample posts for every mode', async () => {
    const posts = await samples()
    for (const mode of [isQuick, isDeep, isEngaging, isOpportunity]) expect(posts.filter(mode).length).toBeGreaterThan(2)
  })
})

describe('similar posts', () => {
  it('ranks related posts first', async () => {
    const posts = await samples()
    const target = posts.find((p) => p.text.startsWith('Working online from the Philippines'))!
    const found = similarPosts(target, posts)
    expect(found[0].pillar).toBe('Philippines Living')
    expect(found).not.toContain(target)
  })
  it('stays fast at 10,000 posts', () => {
    const posts = bulk(10_000).map((text) => post({ text }))
    const t = performance.now()
    similarPosts(posts[0], posts)
    const cold = performance.now() - t
    console.log(`similar: ${Math.round(cold)} ms; search: ${(() => { const s = performance.now(); filterPosts(posts, { ...NO_FILTERS, q: 'visa budget' }, true); return Math.round(performance.now() - s) })()} ms`)
    expect(cold).toBeLessThan(5000)
  })
})

describe('network lengths', () => {
  it('counts the way each network does', () => {
    expect(lengthOn('x', 'hi — “ok”')).toBe(9)
    expect(lengthOn('x', 'see https://example.com/a/very/long/path/that/goes/on')).toBe(27)
    expect(lengthOn('x', '👨‍👩‍👧')).toBe(2)
    expect(lengthOn('bluesky', '👨‍👩‍👧 hi')).toBe(4)
  })
  it('keeps line breaks and symbols in web links', () => {
    const text = 'A & B?\n#50% “off”'
    for (const n of NETWORKS.filter((x) => x.id !== 'facebook')) expect(new URL(n.web(text)).searchParams.get('text')).toBe(text)
  })
})

describe('backup', () => {
  it('round-trips everything', () => {
    const d = emptyLibrary()
    d.posts = [post({ favorite: true, published: true, publishedAt: '2026-01-05T00:00:00.000Z', duplicateOf: 'zz', sentTo: ['x'] }), post({ verify: true, tags: ['x'] })]
    d.categories = [{ name: 'Tools' }]
    d.history = [{ id: 'h', postId: d.posts[0].id, text: 't', pillar: 'Remote Work', publishedAt: '2026-01-05T00:00:00.000Z', restoredAt: null }]
    expect(parseBackup(backupJson(d))).toEqual(d)
  })
  it('refuses files it can not trust', () => {
    expect(() => parseBackup('nope')).toThrow('not valid JSON')
    expect(() => parseBackup('null')).toThrow('not a BuildrPost backup')
    expect(() => parseBackup(JSON.stringify(one))).toThrow('use Import')
    const d = emptyLibrary(); d.posts = [post({ id: 'same' }), post({ id: 'same' })]
    expect(() => parseBackup(backupJson(d))).toThrow('damaged')
  })
  it('exports posts the importer can read back with status intact', async () => {
    const p = post({ favorite: true, published: true, publishedAt: '2026-01-05T00:00:00.000Z', source: '@me', tags: ['a b'] })
    const a = await analyzeImport([{ name: 'e', content: postsJson([p]) }], emptyLibrary())
    expect(a.candidates[0].post).toEqual(p)
  })
})
