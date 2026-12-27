import { useState } from 'react'
import { Check, CircleCheck, ShieldAlert } from 'lucide-react'
import { lengthOn, NETWORKS, type Network } from '../lib/networks'
import { markSent, useStore } from '../store'
import { copyText, openNetwork } from './device'
import { NetworkIcon } from './NetworkIcon'
import { SheetHead } from './overlay'
import { markPublished } from './PostCard'
import { attempt, notify } from './toast'

export function SendSheet({ id }: { id: string }) {
  const post = useStore().posts.find((p) => p.id === id)
  const [busy, setBusy] = useState(false)
  if (!post) return <SheetHead title="Post deleted" />

  const send = async (n: Network) => {
    setBusy(true)
    // Copied first, so the text is there to paste if an app drops what it was handed.
    await copyText(post.text)
    const opened = await attempt(() => openNetwork(n, post.text))
    setBusy(false)
    if (!opened) return
    // Bluesky loses the text when it has to start from scratch, and takes it the second time.
    notify(n.id === 'bluesky' ? 'Bluesky opened. If you only saw your feed, tap Bluesky again.' : `${n.name} opened`)
    await attempt(() => markSent(post.id, n.id))
  }

  return (
    <>
      <SheetHead title="Post to" />
      <div className="sheet-body stack">
        {post.verify && <p className="verify"><ShieldAlert aria-hidden />Check the facts before you publish</p>}
        <blockquote className="clamp">{post.text}</blockquote>
        <div className="networks">{NETWORKS.map((n) => {
          const over = lengthOn(n.id, post.text) - n.limit
          const sent = post.sentTo?.includes(n.id)
          return (
            <button key={n.id} disabled={busy} onClick={() => void send(n)}>
              <NetworkIcon id={n.id} /><span>{n.name}
                {over > 0 ? <small className="warn">{over.toLocaleString()} over the {n.limit.toLocaleString()} character limit</small> : null}</span>
              {sent && <em><Check aria-hidden />Opened</em>}
            </button>)
        })}</div>
      </div>
      <footer className="sheet-foot one">
        {post.published ? <p className="muted"><CircleCheck aria-hidden /> Marked as published</p>
          : <button className="btn primary" onClick={() => void markPublished(post.id)}><CircleCheck aria-hidden />Mark as published</button>}
      </footer>
    </>
  )
}
