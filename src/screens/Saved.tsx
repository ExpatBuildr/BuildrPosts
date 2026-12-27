import { useMemo, useState } from 'react'
import { Copy, Undo2 } from 'lucide-react'
import { unpublish, useStore } from '../store'
import { Chip, Empty } from '../ui/bits'
import { copyText, plural, showDate } from '../ui/device'
import { Feed } from '../ui/Feed'
import { attempt, notify } from '../ui/toast'

export function Favorites() {
  const { posts } = useStore()
  const list = useMemo(() => posts.filter((p) => p.favorite), [posts])
  return (
    <>
      <header className="screen-head"><h1>Favorites</h1>{list.length > 0 && <p>{plural(list.length, 'post')}</p>}</header>
      {list.length ? <Feed posts={list} /> : <Empty title="No favorites yet"><p>Tap the heart on any post to keep it here.</p><a className="btn primary" href="#/browse">Browse posts</a></Empty>}
    </>
  )
}

export function Published() {
  const { posts, history } = useStore()
  const [view, setView] = useState<'posts' | 'history'>('posts')
  const [limit, setLimit] = useState(50)
  const list = useMemo(() => posts.filter((p) => p.published).sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!)), [posts])
  const live = useMemo(() => new Set(list.map((p) => p.id)), [list])
  return (
    <>
      <header className="screen-head"><h1>Published</h1>{list.length > 0 && <p>{plural(list.length, 'post')}</p>}</header>
      <div className="wrap"><Chip on={view === 'posts'} onClick={() => setView('posts')}>Posts</Chip><Chip on={view === 'history'} onClick={() => setView('history')}>History</Chip></div>
      {view === 'posts'
        ? list.length ? <Feed posts={list} /> : <Empty title="Nothing published yet"><p>After you copy a post, tap “Mark published” and it moves here.</p><a className="btn primary" href="#/discover/idk">Find something to post</a></Empty>
        : history.length ? <><ol className="timeline">{history.slice(0, limit).map((h) => (
          <li key={h.id}><time dateTime={h.publishedAt}>{showDate(h.publishedAt)}</time><p>{h.text}</p>
            <div className="wrap">
              <button className="btn" onClick={async () => notify((await copyText(h.text)) ? 'Copied to clipboard' : 'Copy was blocked')}><Copy aria-hidden />Copy</button>
              {!h.restoredAt && live.has(h.postId) && <button className="btn" onClick={async () => { if (await attempt(() => unpublish(h.postId))) notify('Back in your library') }}><Undo2 aria-hidden />Restore to library</button>}
              {h.restoredAt && <span className="muted">Restored {showDate(h.restoredAt)}</span>}
            </div></li>))}</ol>
          {history.length > limit && <button className="btn" onClick={() => setLimit(limit + 50)}>Show older</button>}</>
        : <Empty title="No history yet"><p>Every post you publish is logged here with its date.</p></Empty>}
    </>
  )
}
