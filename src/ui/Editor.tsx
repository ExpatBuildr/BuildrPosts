import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { UNSORTED } from '../lib/defaults'
import type { Post } from '../lib/types'
import { deletePost, savePost, useStore, type PostDraft } from '../store'
import { Toggle } from './bits'
import { closeSheet, confirmSheet, SheetHead } from './overlay'
import { attempt, notify } from './toast'

const localDay = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function Editor({ post }: { post?: Post }) {
  const s = useStore()
  const [d, setD] = useState<PostDraft>(() => post ?? {
    text: '', pillar: s.pillars[0]?.name ?? UNSORTED, category: UNSORTED, style: s.styles[0]?.name ?? UNSORTED,
    tags: [], source: '', origin: 'original', verify: false, publishedAt: null,
  })
  const [tags, setTags] = useState(d.tags.join(', '))
  const [busy, setBusy] = useState(false)
  const put = (patch: Partial<PostDraft>) => setD((old) => ({ ...old, ...patch }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const { text, pillar, category, style, source, origin, verify, publishedAt } = d
    const clean = [...new Set(tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean))]
    const ok = await attempt(() => savePost({ text, pillar, category: category.trim() || UNSORTED, style, source: source.trim(), origin, verify, publishedAt, tags: clean }, post?.id))
    setBusy(false)
    if (ok) { closeSheet(); notify(post ? 'Changes saved' : 'Post added') }
  }
  const remove = async () => {
    if (!post || !(await confirmSheet({ title: 'Delete this post?', body: <p>It will be removed from your library. This can't be undone.</p>, action: 'Delete post', danger: true }))) return
    if (await attempt(() => deletePost(post.id))) { closeSheet(); notify('Post deleted') }
  }
  const options = (names: string[], now: string) => [...new Set([...names, now, UNSORTED])].map((n) => <option key={n}>{n}</option>)

  return (
    <form onSubmit={save}>
      <SheetHead title={post ? 'Edit post' : 'New post'} />
      <div className="sheet-body stack">
        <label className="field">Post text
          <textarea rows={8} required value={d.text} onChange={(e) => put({ text: e.target.value })} />
          <small>{d.text.length.toLocaleString()} characters</small></label>
        <div className="pair">
          <label className="field">Pillar<select value={d.pillar} onChange={(e) => put({ pillar: e.target.value })}>{options(s.pillars.map((p) => p.name), d.pillar)}</select></label>
          <label className="field">Style<select value={d.style} onChange={(e) => put({ style: e.target.value })}>{options(s.styles.map((p) => p.name), d.style)}</select></label>
        </div>
        <label className="field">Category
          <input list="cats" value={d.category} onChange={(e) => put({ category: e.target.value })} onFocus={(e) => e.target.select()} />
          <datalist id="cats">{s.categories.map((c) => <option key={c.name} value={c.name} />)}</datalist></label>
        <label className="field">Tags, separated by commas<input value={tags} onChange={(e) => setTags(e.target.value)} /></label>
        <label className="field">Original source<input value={d.source} placeholder="Handle, publication or link" onChange={(e) => put({ source: e.target.value })} /></label>
        <label className="field">Origin<select value={d.origin} onChange={(e) => put({ origin: e.target.value as Post['origin'] })}><option value="original">Original</option><option value="generated">Generated</option></select></label>
        {post?.published && <label className="field">Published on
          <input type="date" required value={d.publishedAt ? localDay(d.publishedAt) : ''} onChange={(e) => e.target.value && put({ publishedAt: new Date(`${e.target.value}T12:00:00`).toISOString() })} /></label>}
        <Toggle label="Needs a fact check" checked={d.verify} onChange={(verify) => put({ verify })} />
        {post && <button type="button" className="btn quiet-danger" onClick={remove}><Trash2 aria-hidden />Delete post</button>}
      </div>
      <footer className="sheet-foot"><button type="button" className="btn" onClick={closeSheet}>Cancel</button><button className="btn primary" disabled={busy}>{post ? 'Save changes' : 'Add post'}</button></footer>
    </form>
  )
}
