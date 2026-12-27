import { useEffect, useRef, useState } from 'react'
import type { Post } from '../lib/types'
import { PostCard } from './PostCard'

const PAGE = 15

/** Renders cards as you scroll, so a library of thousands opens as fast as a small one. Remount (key) to reset. */
export function Feed({ posts }: { posts: Post[] }) {
  const [count, setCount] = useState(PAGE)
  const end = useRef<HTMLDivElement>(null)
  const more = count < posts.length
  useEffect(() => {
    if (!more || !end.current) return
    const io = new IntersectionObserver((hits) => { if (hits.some((h) => h.isIntersecting)) setCount((c) => c + PAGE) }, { rootMargin: '1200px' })
    io.observe(end.current)
    return () => io.disconnect()
  }, [more, count])
  return (
    <div className="stack feed">
      {posts.slice(0, count).map((p) => <PostCard key={p.id} post={p} />)}
      {more && <div ref={end} className="more">Loading more…</div>}
    </div>
  )
}
