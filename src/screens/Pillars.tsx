import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { UNSORTED } from '../lib/defaults'
import { countBy } from '../lib/filter'
import { deleteName, saveName, useStore } from '../store'
import { hueStyle, PillarIcon } from '../ui/bits'
import { plural } from '../ui/device'
import { closeSheet, confirmSheet, openSheet, SheetHead } from '../ui/overlay'
import { attempt, notify } from '../ui/toast'
import { browseOnly } from './browseState'

type Kind = 'pillar' | 'category'

export function Pillars() {
  const { posts, pillars, categories } = useStore()
  const byPillar = useMemo(() => countBy(posts, 'pillar'), [posts])
  const byCategory = useMemo(() => countBy(posts, 'category'), [posts])
  const names = byPillar.has(UNSORTED) ? [...pillars.map((p) => p.name), UNSORTED] : pillars.map((p) => p.name)
  const cats = byCategory.has(UNSORTED) ? [...categories.map((c) => c.name), UNSORTED] : categories.map((c) => c.name)
  const edit = (kind: Kind, name?: string) => openSheet(<NameSheet kind={kind} name={name} />)
  return (
    <>
      <header className="screen-head split"><h1>Pillars</h1><button className="btn" onClick={() => edit('pillar')}><Plus aria-hidden />New pillar</button></header>
      <div className="pillar-grid">{names.map((name) => (
        <div className="pillar-tile" key={name} style={hueStyle(name, pillars)}>
          <button className="tile-main" onClick={() => browseOnly({ pillars: [name] })}><PillarIcon name={name} /><strong>{name}</strong><span>{plural(byPillar.get(name) ?? 0, 'post')}</span></button>
          {name !== UNSORTED && <button className="icon-btn" aria-label={`Edit ${name}`} onClick={() => edit('pillar', name)}><Pencil /></button>}
        </div>))}</div>
      <section><div className="row-head"><h2>Categories</h2><button className="btn" onClick={() => edit('category')}><Plus aria-hidden />New category</button></div>
        {cats.length ? <ul className="list">{cats.map((name) => (
          <li key={name}><button className="list-main" onClick={() => browseOnly({ categories: [name] })}>{name}<span>{byCategory.get(name) ?? 0}</span></button>
            {name !== UNSORTED && <button className="icon-btn" aria-label={`Edit ${name}`} onClick={() => edit('category', name)}><Pencil /></button>}</li>))}</ul>
          : <p className="muted">Categories are created for you when you import posts.</p>}
      </section>
    </>
  )
}

function NameSheet({ kind, name }: { kind: Kind; name?: string }) {
  const [value, setValue] = useState(name ?? '')
  const count = useStore().posts.filter((p) => p[kind] === name).length
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await attempt(() => saveName(kind, value, name))) { closeSheet(); notify(name ? 'Renamed' : `${value.trim()} added`) }
  }
  const remove = async () => {
    const ok = await confirmSheet({ title: `Delete “${name}”?`, danger: true, action: `Delete ${kind}`,
      body: <p>{count ? `Its ${plural(count, 'post')} will move to ${UNSORTED}. No posts are deleted.` : 'It has no posts.'}</p> })
    if (ok && await attempt(() => deleteName(kind, name!))) { closeSheet(); notify(`${name} deleted`) }
  }
  return (
    <form onSubmit={save}>
      <SheetHead title={name ? `Edit ${kind}` : `New ${kind}`} />
      <div className="sheet-body stack"><label className="field">Name<input required maxLength={60} value={value} onChange={(e) => setValue(e.target.value)} /></label>
        {name && <button type="button" className="btn quiet-danger" onClick={remove}><Trash2 aria-hidden />Delete {kind}</button>}</div>
      <footer className="sheet-foot"><button type="button" className="btn" onClick={closeSheet}>Cancel</button><button className="btn primary">{name ? 'Save' : `Add ${kind}`}</button></footer>
    </form>
  )
}
