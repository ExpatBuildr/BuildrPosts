import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { applyChanges, getSnapshot, listSnapshots, loadLibrary } from '../src/lib/db'
import { emptyLibrary } from '../src/lib/defaults'
import { addBundled } from '../src/bundled'
import * as store from '../src/store'
import { post } from './make'

const log = { files: ['f'], skipped: 0, flagged: 0, invalid: 0 }
beforeEach(async () => { await store.load(); await store.replaceAll(emptyLibrary(), 'reset') })

describe('built-in posts', () => {
  const file = (texts: string[]) => [{ name: 'lib.json', content: JSON.stringify(texts.map((text) => ({ text, pillar: 'Remote Work', category: 'C', style: 'Educational', origin: 'generated' }))) }]
  const one = 'Send three tailored applications before lunch today.', two = 'A quiet inbox is a design choice, not luck.'
  it('adds each post once, keeps deleted ones deleted, and picks up new ones', async () => {
    expect(await addBundled(file([one]))).toBe(1)
    expect(await addBundled(file([one]))).toBe(0)
    await store.deletePost(store.getState().posts[0].id)
    await store.load()
    expect(await addBundled(file([one, two]))).toBe(1)
    expect((await loadLibrary()).posts.map((p) => p.text)).toEqual([two])
    expect(await addBundled(file([one, two]), true)).toBe(1)
  })
  it('updates labels on posts already in the library once, and keeps the rest', async () => {
    const files = [{ name: 'lib.json', content: JSON.stringify([{ text: one, pillar: 'Remote Work', category: 'C', style: 'Educational', tags: ['viral', 'jobs'], tracker: 'New name', source: 'https://example.com/a' }]) }]
    await store.commitImport([post({ id: 'old', text: one, tracker: 'Old name', tags: ['jobs', 'mine'], favorite: true }), post({ id: 'other', text: two, tracker: 'Mine' })], log)
    await addBundled(files)
    const saved = async (id: string) => (await loadLibrary()).posts.find((p) => p.id === id)
    expect(await saved('old')).toMatchObject({ tracker: 'New name', tags: ['viral', 'jobs', 'mine'], source: 'https://example.com/a', favorite: true })
    expect(await saved('other')).toMatchObject({ tracker: 'Mine' })
    const { text, pillar, category, style, source, origin, verify, publishedAt } = (await saved('old'))!
    await store.savePost({ text, pillar, category, style, source, origin, verify, publishedAt, tags: ['jobs'] }, 'old')
    await addBundled(files)
    expect((await saved('old'))!.tags).toEqual(['jobs'])
  })
  it('does not double posts that were already imported by hand', async () => {
    await store.commitImport([post({ id: 'mine', text: one, favorite: true })], log)
    expect(await addBundled(file([one]))).toBe(0)
    expect(store.getState().posts).toMatchObject([{ id: 'mine', favorite: true }])
  })
})

describe('store', () => {
  it('saves changes to disk', async () => {
    await store.commitImport([post({ id: 'a', category: 'New Cat', pillar: 'New Pillar' })], log)
    await store.toggleFavorite('a')
    const d = await loadLibrary()
    expect(d.posts[0]).toMatchObject({ id: 'a', favorite: true })
    expect(d.categories).toEqual([{ name: 'New Cat' }])
    expect(d.pillars.some((p) => p.name === 'New Pillar')).toBe(true)
  })
  it('never overwrites: a colliding import saves nothing', async () => {
    await store.commitImport([post({ id: 'a', text: 'mine' })], log)
    await expect(applyChanges({ addPosts: [post({ id: 'b' }), post({ id: 'a', text: 'theirs' })] })).rejects.toThrow()
    const d = await loadLibrary()
    expect(d.posts.map((p) => p.text)).toEqual(['mine'])
  })
  it('keeps publication history through restore, and forgets an undone tap', async () => {
    await store.commitImport([post({ id: 'a' })], log)
    await store.publish('a'); await store.unpublish('a', true)
    expect(store.getState().history).toHaveLength(0)
    await store.publish('a'); await store.unpublish('a'); await store.publish('a')
    const d = await loadLibrary()
    expect(d.history).toHaveLength(2)
    expect(d.history.filter((h) => h.restoredAt)).toHaveLength(1)
    expect(d.posts[0].published).toBe(true)
  })
  it('renames and deletes groups without losing posts', async () => {
    await store.commitImport([post({ id: 'a' })], log)
    await expect(store.saveName('pillar', 'remote  works', 'Entrepreneurship')).rejects.toThrow('already exists')
    await store.saveName('pillar', 'Distributed Work', 'Remote Work')
    expect((await loadLibrary()).posts[0].pillar).toBe('Distributed Work')
    await store.deleteName('pillar', 'Distributed Work')
    expect((await loadLibrary()).posts[0].pillar).toBe('Unsorted')
  })
  it('clears duplicate flags when the other post is deleted', async () => {
    await store.commitImport([post({ id: 'a' }), post({ id: 'b', duplicateOf: 'a' })], log)
    await store.deletePost('a')
    expect((await loadLibrary()).posts.map((p) => [p.id, p.duplicateOf])).toEqual([['b', undefined]])
  })
  it('keeps restore points before replacing, at most three', async () => {
    for (const id of ['a', 'b', 'c', 'd']) {
      await store.commitImport([post({ id })], log)
      await store.replaceAll(emptyLibrary(), `drop ${id}`)
    }
    const snaps = await listSnapshots()
    expect(snaps.map((s) => s.reason)).toEqual(['drop d', 'drop c', 'drop b'])
    expect((await getSnapshot(snaps[0].id))!.data.posts[0].id).toBe('d')
  })
})
