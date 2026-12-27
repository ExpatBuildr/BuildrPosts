import { ArrowLeft } from 'lucide-react'
import type { Post } from '../lib/types'
import { deletePost, keepBoth, useStore } from '../store'
import { Empty } from '../ui/bits'
import { plural, showDate } from '../ui/device'
import { confirmSheet } from '../ui/overlay'
import { attempt, notify } from '../ui/toast'

export function Duplicates() {
  const { posts } = useStore()
  const byId = new Map(posts.map((p) => [p.id, p]))
  const flagged = posts.filter((p) => p.duplicateOf)
  const remove = async (p: Post, which: string) => {
    const ok = await confirmSheet({ title: `Delete the ${which} post?`, body: <><blockquote>{p.text}</blockquote><p>This can't be undone.</p></>, action: 'Delete post', danger: true })
    if (ok && await attempt(() => deletePost(p.id))) notify('Post deleted')
  }
  return (
    <>
      <header className="screen-head"><a className="back" href="#/settings"><ArrowLeft aria-hidden />Settings</a><h1>Possible duplicates</h1>{flagged.length > 0 && <p>{plural(flagged.length, 'pair')} to review</p>}</header>
      {flagged.length ? <div className="stack">{flagged.slice(0, 30).map((p) => {
        const other = byId.get(p.duplicateOf!)
        return (
          <article className="card" key={p.id}>
            {other && <div className="versus"><h3>Already had, {showDate(other.importedAt)}</h3><p className="post-text">{other.text}</p><button className="btn quiet-danger" onClick={() => remove(other, 'older')}>Delete this one</button></div>}
            <div className="versus"><h3>Flagged, {showDate(p.importedAt)}</h3><p className="post-text">{p.text}</p><button className="btn quiet-danger" onClick={() => remove(p, 'flagged')}>Delete this one</button></div>
            <button className="btn primary" onClick={() => attempt(() => keepBoth(p.id))}>Keep both</button>
          </article>)
      })}</div> : <Empty title="All clear"><p>No posts are waiting for a duplicate check.</p></Empty>}
    </>
  )
}
