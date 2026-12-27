import { memo, useEffect, useRef, useState } from 'react'
import { Check, CircleCheck, Copy, Heart, Pencil, Send, ShieldAlert, Sparkles } from 'lucide-react'
import type { Post } from '../lib/types'
import { similarPosts } from '../lib/similar'
import { publish, toggleFavorite, unpublish, useStore } from '../store'
import { browseOnly } from '../screens/browseState'
import { copyText, showDate } from './device'
import { hueStyle, PillarIcon } from './bits'
import { attempt, notify } from './toast'
import { openSheet, SheetHead } from './overlay'
import { Editor } from './Editor'
import { SendSheet } from './SendSheet'
import { networkName } from '../lib/networks'

export async function markPublished(id: string) {
  if (await attempt(() => publish(id))) notify('Marked as published', { label: 'Undo', run: () => void attempt(() => unpublish(id, true)) })
}

export const PostCard = memo(function PostCard({ post }: { post: Post }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    if (!(await copyText(post.text))) return notify('Copy was blocked. Press and hold the text to copy it.', undefined, { bad: true })
    navigator.vibrate?.(12)
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 2200)
    notify(post.verify ? 'Copied. Check the facts before posting.' : 'Copied to clipboard',
      post.published ? undefined : { label: 'Mark published', run: () => void markPublished(post.id) })
  }
  const togglePublished = async () => {
    if (!post.published) return markPublished(post.id)
    if (await attempt(() => unpublish(post.id))) notify('Back in your library')
  }

  return (
    <article className="card" style={hueStyle(post.pillar)} data-id={post.id}>
      <header className="card-head">
        <button className="pillar-label" onClick={() => browseOnly({ pillars: [post.pillar] })}><PillarIcon name={post.pillar} />{post.pillar}</button>
        <button className="icon-btn" aria-label="Edit post" onClick={() => openSheet(<Editor post={post} />)}><Pencil /></button>
      </header>
      <p className="post-text">{post.text}</p>
      {post.verify && <p className="verify"><ShieldAlert aria-hidden />Check the facts before you publish</p>}
      <div className="labels">
        <button onClick={() => browseOnly({ categories: [post.category] })} aria-label={`Category: ${post.category}`}>{post.category}</button>
        <button onClick={() => browseOnly({ styles: [post.style] })} aria-label={`Style: ${post.style}`}>{post.style}</button>
        {post.tags.map((t) => <button key={t} className="tag" onClick={() => browseOnly({ tags: [t] })}>#{t}</button>)}
      </div>
      <p className="source">
        {post.origin === 'generated' ? 'Generated' : 'Original'}
        {post.source && <> · {/^https?:\/\//i.test(post.source) ? <a href={post.source} target="_blank" rel="noreferrer">{post.source.replace(/^https?:\/\/(www\.)?/i, '')}</a> : post.source}</>}
        {post.tracker && <> · {post.tracker}</>}
        {post.sentTo?.length ? <> · Opened in {post.sentTo.map(networkName).join(', ')}</> : null}
        {post.published && post.publishedAt && <strong> · Published {showDate(post.publishedAt)}</strong>}
      </p>
      <div className="main-actions">
        <button className={`btn primary copy ${copied ? 'done' : ''}`} onClick={copy}>{copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? 'Copied' : 'Copy'}</button>
        <button className="btn send" onClick={() => openSheet(<SendSheet id={post.id} />)}><Send aria-hidden />Post</button>
      </div>
      <div className="actions">
        <button className="act" aria-pressed={post.favorite} onClick={() => attempt(() => toggleFavorite(post.id))}><Heart aria-hidden />Favorite</button>
        <button className="act" aria-pressed={post.published} onClick={togglePublished}><CircleCheck aria-hidden />Published</button>
        <button className="act" onClick={() => openSheet(<Similar post={post} />)}><Sparkles aria-hidden />Similar</button>
      </div>
    </article>
  )
})

function Similar({ post }: { post: Post }) {
  const { posts } = useStore()
  // Rank once on open, so tapping a heart does not reshuffle the list.
  const [ids] = useState(() => similarPosts(post, posts).map((p) => p.id))
  const live = new Map(posts.map((p) => [p.id, p]))
  const found = ids.flatMap((id) => live.get(id) ?? [])
  return (
    <>
      <SheetHead title="Similar posts" />
      <div className="sheet-body stack">
        <blockquote>{post.text.slice(0, 140)}{post.text.length > 140 && '…'}</blockquote>
        {found.length ? found.map((p) => <PostCard key={p.id} post={p} />) : <p className="muted">Nothing close to this one yet. More will show up as your library grows.</p>}
      </div>
    </>
  )
}

/** Opens one post in full. Reads live data so its toggles stay current. */
export function PostSheet({ id }: { id: string }) {
  const post = useStore().posts.find((p) => p.id === id)
  return <><SheetHead title="Post" /><div className="sheet-body">{post ? <PostCard post={post} /> : <p className="muted">This post was deleted.</p>}</div></>
}

export function MiniCard({ post }: { post: Post }) {
  return (
    <button className="mini" style={hueStyle(post.pillar)} onClick={() => openSheet(<PostSheet id={post.id} />)}>
      <span className="pillar-label"><PillarIcon name={post.pillar} />{post.pillar}</span>
      <span className="mini-text">{post.text}</span>
      <span className="muted">{post.style}</span>
    </button>
  )
}
