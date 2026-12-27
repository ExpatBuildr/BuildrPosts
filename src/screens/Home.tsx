import { useMemo } from 'react'
import { ArrowRight, BookOpen, Dices, Import, MessagesSquare, Settings, Shuffle, Smile, TrendingUp, Zap } from 'lucide-react'
import type { Post } from '../lib/types'
import { useStore } from '../store'
import { hueStyle, PillarIcon } from '../ui/bits'
import { plural } from '../ui/device'
import { MiniCard } from '../ui/PostCard'
import character from '../assets/character.webp'
import { attempt, notify } from '../ui/toast'
import { browseOnly } from './browseState'
import { loadSample } from './sampleActions'

export function Home() {
  const s = useStore()
  const available = useMemo(() => s.posts.filter((p) => !p.published), [s.posts])
  const favorites = useMemo(() => s.posts.filter((p) => p.favorite).slice(0, 10), [s.posts])
  const published = useMemo(() => s.posts.filter((p) => p.published).sort((a, b) => b.publishedAt!.localeCompare(a.publishedAt!)).slice(0, 10), [s.posts])
  const flagged = s.posts.filter((p) => p.duplicateOf).length

  const gear = <a className="icon-btn" href="#/settings" aria-label="Settings"><Settings /></a>

  if (!s.posts.length) return (
    <section className="welcome">
      {gear}
      <img src={character} alt="ExpatBuildr character with a backpack and laptop" width={128} height={220} />
      <h1>Never wonder what to post again.</h1>
      <p>Import the JSON files from your research trackers. Every post lands here, sorted and ready to copy.</p>
      <a className="btn primary big" href="#/import"><Import aria-hidden />Import posts</a>
      <button className="btn big" onClick={async () => { if (await attempt(loadSample)) notify('Sample posts added. Remove them any time in Settings.') }}>Try it with sample posts</button>
    </section>
  )

  return (
    <>
      <header className="screen-head split"><div><h1>BuildrPost <small>by ExpatBuildr</small></h1><p>{plural(available.length, 'post')} ready to publish</p></div>{gear}</header>
      <a className="hero with-guy" href="#/discover/idk">
        <img src={character} alt="" width={265} height={456} />
        <strong>I don't know what to post</strong>
        <span>Get five different ideas <ArrowRight aria-hidden /></span>
      </a>
      <div className="duo">
        <a className="big-tile" href="#/discover/random"><Shuffle aria-hidden />Random post</a>
        <a className="big-tile" href="#/discover/quick"><Zap aria-hidden />Quick post</a>
      </div>
      <nav className="modes" aria-label="Discover">
        <a href="#/discover/mood"><Smile aria-hidden />Mood</a>
        <a href="#/discover/deep"><BookOpen aria-hidden />Deep dive</a>
        <a href="#/discover/engage"><MessagesSquare aria-hidden />Engage</a>
        <a href="#/discover/opportunity"><TrendingUp aria-hidden />Opportunity</a>
        <a href="#/discover/surprise"><Dices aria-hidden />Surprise me</a>
      </nav>
      {flagged > 0 && <a className="notice" href="#/duplicates">{plural(flagged, 'possible duplicate')} to review <ArrowRight aria-hidden /></a>}
      <section><h2>Browse by pillar</h2>
        <div className="rail">{s.pillars.map((p) => (
          <button key={p.name} className="pillar-pill" style={hueStyle(p.name, s.pillars)} onClick={() => browseOnly({ pillars: [p.name] })}><PillarIcon name={p.name} />{p.name}</button>))}</div>
      </section>
      <section><h2>Browse by style</h2>
        <div className="wrap">{s.styles.map((x) => <button key={x.name} className="chip" onClick={() => browseOnly({ styles: [x.name] })}>{x.name}</button>)}</div>
      </section>
      <Row title="Recently added" posts={s.posts.slice(0, 10)} onAll={() => browseOnly({})} />
      <Row title="Favorites" posts={favorites} href="#/favorites" empty="Tap the heart on a post to keep it here." />
      <Row title="Recently published" posts={published} href="#/published" empty="Posts you mark as published show up here." />
    </>
  )
}

function Row({ title, posts, href, onAll, empty }: { title: string; posts: Post[]; href?: string; onAll?: () => void; empty?: string }) {
  return (
    <section>
      <div className="row-head"><h2>{title}</h2>{posts.length > 0 && (href ? <a href={href}>See all</a> : <button onClick={onAll}>See all</button>)}</div>
      {posts.length ? <div className="rail">{posts.map((p) => <MiniCard key={p.id} post={p} />)}</div> : <p className="muted">{empty}</p>}
    </section>
  )
}
