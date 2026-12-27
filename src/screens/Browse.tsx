import { useDeferredValue, useMemo } from 'react'
import { Plus, Search, SlidersHorizontal, X } from 'lucide-react'
import { activeCount, countBy, filterPosts, NO_FILTERS, type Filters, type Sort, type Tri } from '../lib/filter'
import { saveSettings, useStore } from '../store'
import { Chip, Empty, Toggle } from '../ui/bits'
import { plural } from '../ui/device'
import { Editor } from '../ui/Editor'
import { Feed } from '../ui/Feed'
import { closeSheet, openSheet, SheetHead } from '../ui/overlay'
import { attempt } from '../ui/toast'
import { setFilters, useFilters } from './browseState'

type ListKey = 'pillars' | 'categories' | 'styles' | 'trackers' | 'tags'
const LISTS: ListKey[] = ['pillars', 'categories', 'styles', 'trackers', 'tags']
const flip = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

export function Browse() {
  const { posts, settings } = useStore()
  const f = useFilters()
  const live = useDeferredValue(f)
  const found = useMemo(() => filterPosts(posts, live, settings.hidePublished), [posts, live, settings.hidePublished])
  const n = activeCount(f)
  const single: [string, Partial<Filters>][] = []
  if (f.favorite !== 'any') single.push([f.favorite === 'yes' ? 'Favorites' : 'Not favorites', { favorite: 'any' }])
  if (f.published !== 'any') single.push([f.published === 'yes' ? 'Published' : 'Not published', { published: 'any' }])
  if (f.verify !== 'any') single.push([f.verify === 'yes' ? 'Needs fact check' : 'No fact check needed', { verify: 'any' }])
  if (f.origin !== 'any') single.push([f.origin === 'original' ? 'Original' : 'Generated', { origin: 'any' }])
  if (f.from) single.push([`From ${f.from}`, { from: '' }])
  if (f.to) single.push([`To ${f.to}`, { to: '' }])

  return (
    <>
      <header className="screen-head split"><h1>Browse</h1>
        <button className="btn" onClick={() => openSheet(<Editor />)}><Plus aria-hidden />New post</button></header>
      <div className="searchbar">
        <label className="search"><Search aria-hidden />
          <input type="search" enterKeyHint="search" placeholder="Search posts" aria-label="Search posts" value={f.q} onChange={(e) => setFilters({ q: e.target.value })} /></label>
        <button className="btn" aria-label={n ? `Filters, ${n} on` : 'Filters'} onClick={() => openSheet(<FilterSheet />)}><SlidersHorizontal aria-hidden />{n > 0 && <b className="badge">{n}</b>}</button>
      </div>
      {n > 0 && <div className="wrap active-filters">
        {LISTS.flatMap((k) => f[k].map((v) => <button key={k + v} className="chip on" aria-label={`Remove filter ${v}`} onClick={() => setFilters({ [k]: flip(f[k], v) })}>{k === 'tags' && '#'}{v}<X aria-hidden /></button>))}
        {single.map(([label, off]) => <button key={label} className="chip on" aria-label={`Remove filter ${label}`} onClick={() => setFilters(off)}>{label}<X aria-hidden /></button>)}
        <button className="link" onClick={() => setFilters({ ...NO_FILTERS, q: f.q, sort: f.sort })}>Clear all</button>
      </div>}
      <p className="count" role="status">{plural(found.length, 'post')}{settings.hidePublished && f.published === 'any' && posts.some((p) => p.published) && ', published hidden'}</p>
      {found.length ? <Feed key={JSON.stringify(live)} posts={found} /> : posts.length
        ? <Empty title="No posts match"><p>Try fewer filters or a different word.</p><button className="btn primary" onClick={() => setFilters(NO_FILTERS)}>Clear search and filters</button></Empty>
        : <Empty title="Your library is empty"><a className="btn primary" href="#/import">Import posts</a></Empty>}
    </>
  )
}

function FilterSheet() {
  const { posts, settings } = useStore()
  const f = useFilters()
  const counts = useMemo(() => ({ pillars: countBy(posts, 'pillar'), categories: countBy(posts, 'category'), styles: countBy(posts, 'style'), trackers: countBy(posts, 'tracker') }), [posts])
  const total = useMemo(() => filterPosts(posts, f, settings.hidePublished).length, [posts, f, settings.hidePublished])
  const group = (title: string, key: keyof typeof counts) => counts[key].size > 0 && (
    <fieldset><legend>{title}</legend><div className="wrap">
      {[...counts[key]].sort((a, b) => b[1] - a[1]).map(([name, n]) => <Chip key={name} on={f[key].includes(name)} onClick={() => setFilters({ [key]: flip(f[key], name) })}>{name || 'Unknown'} <small>{n}</small></Chip>)}
    </div></fieldset>)
  const three = <K extends 'favorite' | 'published' | 'verify'>(title: string, key: K, yes: string, no: string) => (
    <fieldset><legend>{title}</legend><div className="wrap">
      {([['any', 'Any'], ['yes', yes], ['no', no]] as [Tri, string][]).map(([v, l]) => <Chip key={v} on={f[key] === v} onClick={() => setFilters({ [key]: v })}>{l}</Chip>)}
    </div></fieldset>)
  return (
    <>
      <SheetHead title="Filters" />
      <div className="sheet-body stack">
        <fieldset><legend>Sort by</legend><div className="wrap">
          {([['newest', 'Newest'], ['oldest', 'Oldest'], ['shortest', 'Shortest'], ['longest', 'Longest']] as [Sort, string][]).map(([v, l]) => <Chip key={v} on={f.sort === v} onClick={() => setFilters({ sort: v })}>{l}</Chip>)}</div></fieldset>
        <Toggle label="Hide published posts" hint="Applies to Browse and Discover" checked={settings.hidePublished} onChange={(hidePublished) => void attempt(() => saveSettings({ hidePublished }))} />
        {group('Pillar', 'pillars')}{group('Style', 'styles')}{group('Category', 'categories')}{group('Source tracker', 'trackers')}
        {three('Favorite', 'favorite', 'Favorites', 'Not favorites')}
        {three('Published', 'published', 'Published', 'Not published')}
        <fieldset><legend>Origin</legend><div className="wrap">
          {(['any', 'original', 'generated'] as const).map((v) => <Chip key={v} on={f.origin === v} onClick={() => setFilters({ origin: v })}>{v[0].toUpperCase() + v.slice(1)}</Chip>)}</div></fieldset>
        {three('Fact check', 'verify', 'Needed', 'Not needed')}
        <fieldset><legend>Date imported</legend><div className="pair">
          <label className="field">From<input type="date" value={f.from} max={f.to || undefined} onChange={(e) => setFilters({ from: e.target.value })} /></label>
          <label className="field">To<input type="date" value={f.to} min={f.from || undefined} onChange={(e) => setFilters({ to: e.target.value })} /></label></div></fieldset>
      </div>
      <footer className="sheet-foot"><button className="btn" onClick={() => setFilters({ ...NO_FILTERS, q: f.q })}>Clear</button><button className="btn primary" onClick={closeSheet}>Show {plural(total, 'post')}</button></footer>
    </>
  )
}
