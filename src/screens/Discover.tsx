import { useMemo, useState } from 'react'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { isDeep, isEngaging, isOpportunity, isQuick, randomPost, recommend, surprise } from '../lib/discovery'
import { shuffle } from '../lib/text'
import type { Post } from '../lib/types'
import { saveSettings, useStore } from '../store'
import { Chip, Empty, Toggle } from '../ui/bits'
import { Feed } from '../ui/Feed'
import { attempt } from '../ui/toast'

const MODES: Record<string, { title: string; about: string; again: string; match?: (p: Post) => boolean }> = {
  random: { title: 'Random post', about: 'Anything from your library.', again: 'Another one' },
  surprise: { title: 'Surprise me', about: 'A random pillar, category and style.', again: 'Surprise me again' },
  idk: { title: 'Five ideas for today', about: 'Different pillars, different styles.', again: 'Five more' },
  mood: { title: 'Mood', about: 'Pick the kind of post you feel like sharing.', again: 'Shuffle' },
  quick: { title: 'Quick post', about: 'Short and ready to publish.', again: 'Shuffle', match: isQuick },
  deep: { title: 'Deep dive', about: 'Longer posts that teach something.', again: 'Shuffle', match: isDeep },
  engage: { title: 'Engagement', about: 'Questions and conversation starters.', again: 'Shuffle', match: isEngaging },
  opportunity: { title: 'Opportunity', about: 'Remote work, business and income.', again: 'Shuffle', match: isOpportunity },
}
export const isMode = (m: string) => m in MODES

export function Discover({ mode }: { mode: string }) {
  const m = MODES[mode]
  const { posts, settings, styles } = useStore()
  const [mood, setMood] = useState('')
  const pool = useMemo(() => {
    const open = settings.hidePublished ? posts.filter((p) => !p.published) : posts
    if (mode === 'mood') return open.filter((p) => p.style === mood)
    return m.match ? open.filter(m.match) : open
  }, [posts, settings.hidePublished, mode, mood, m])

  const draw = (from: Post[], previous: string[], seen: Set<string>): string[] => {
    if (mode === 'random') return [randomPost(from, previous[0])].flatMap((p) => p?.id ?? [])
    if (mode === 'surprise') return [surprise(from, previous[0])].flatMap((p) => p?.id ?? [])
    if (mode === 'idk') return recommend(from, 5, seen).map((p) => p.id)
    return shuffle(from).map((p) => p.id)
  }
  // The draw is held as ids: marking a post favorite or published must not swap what is on screen.
  const [pick, setPick] = useState(() => ({ ids: draw(pool, [], new Set()), seen: new Set<string>(), round: 0 }))
  const again = (from = pool) => {
    setPick((old) => {
      const seen = new Set([...old.seen, ...old.ids])
      return { ids: draw(from, old.ids, seen), seen: seen.size >= from.length ? new Set() : seen, round: old.round + 1 }
    })
    window.scrollTo({ top: 0 })
  }
  const byId = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts])
  const shown = pick.ids.flatMap((id) => byId.get(id) ?? [])
  const openPosts = (hide: boolean) => (hide ? posts.filter((p) => !p.published) : posts)

  const chooseMood = (style: string) => { setMood(style); again(openPosts(settings.hidePublished).filter((p) => p.style === style)) }
  const setHide = async (hide: boolean) => {
    if (!(await attempt(() => saveSettings({ hidePublished: hide })))) return
    again(openPosts(hide).filter((p) => (mode === 'mood' ? p.style === mood : m.match ? m.match(p) : true)))
  }
  const first = shown[0]

  return (
    <>
      <header className="screen-head"><a className="back" href="#/home"><ArrowLeft aria-hidden />Home</a><h1>{m.title}</h1><p>{m.about}</p></header>
      {mode === 'mood' && <div className="wrap">{styles.map((x) => <Chip key={x.name} on={mood === x.name} onClick={() => chooseMood(x.name)}>{x.name}</Chip>)}</div>}
      {mode === 'surprise' && first && <p className="rolled" key={pick.round}>{first.pillar}<i>+</i>{first.category}<i>+</i>{first.style}</p>}
      {shown.length ? <Feed key={pick.round} posts={shown} />
        : mode === 'mood' && !mood ? null
        : <Empty title="Nothing here yet"><p>{settings.hidePublished && posts.some((p) => p.published) ? 'No unpublished posts fit. Include published posts, or import more.' : 'No posts fit this one yet. Import more to fill it up.'}</p><a className="btn primary" href="#/import">Import posts</a></Empty>}
      <Toggle label="Hide published posts" checked={settings.hidePublished} onChange={setHide} />
      {shown.length > 0 && <div className="float"><button className="btn primary big" onClick={() => again()}><RefreshCw aria-hidden />{m.again}</button></div>}
    </>
  )
}
