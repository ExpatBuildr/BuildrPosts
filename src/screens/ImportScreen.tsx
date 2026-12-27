import { useMemo, useState } from 'react'
import { ArrowLeft, ClipboardPaste, Copy, FileUp } from 'lucide-react'
import { analyzeImport, newNames, selectedPosts, type Analysis, type Candidate, type ImportFile } from '../lib/importer'
import { commitImport, library, useStore } from '../store'
import { Chip } from '../ui/bits'
import { copyText, isNative, JSON_FILES, plural, showDate } from '../ui/device'
import { closeSheet, openSheet, SheetHead } from '../ui/overlay'
import { attempt, notify } from '../ui/toast'
import { browseOnly } from './browseState'
import { addBundled, hasBundled, readBundled } from '../bundled'
import FORMAT from '../../docs/TRACKER_PROMPT.md?raw'

type Tab = Candidate['status'] | 'invalid'

export function ImportScreen() {
  const { imports } = useStore()
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [progress, setProgress] = useState<string | null>(null)

  const analyze = async (files: ImportFile[]) => {
    setProgress('Reading files…')
    await attempt(async () => {
      setAnalysis(await analyzeImport(files, library(), new Date(), (n, total) => setProgress(`Checking ${n.toLocaleString()} of ${total.toLocaleString()}`)))
      window.scrollTo({ top: 0 })
    })
    setProgress(null)
  }
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const files = [...(input.files ?? [])]
    if (!files.length) return
    await attempt(async () => analyze(await Promise.all(files.map(async (f) => ({ name: f.name, content: await f.text() })))))
    input.value = ''
  }

  if (analysis) return <Review analysis={analysis} onDone={() => setAnalysis(null)} />
  return (
    <>
      <header className="screen-head"><a className="back" href="#/settings"><ArrowLeft aria-hidden />Settings</a><h1>Import posts</h1><p>Nothing is saved until you've reviewed it.</p></header>
      <label className={`drop ${progress ? 'busy' : ''}`}>
        <FileUp aria-hidden /><strong>{progress ?? 'Choose JSON files'}</strong><span>Pick as many tracker exports as you like</span>
        <input type="file" multiple accept={JSON_FILES} onChange={pick} disabled={!!progress} />
      </label>
      <button className="btn big" disabled={!!progress} onClick={() => openSheet(<Paste onText={(content) => void analyze([{ name: 'Pasted text', content }])} />)}><ClipboardPaste aria-hidden />Paste JSON instead</button>
      {hasBundled && isNative && <section><h2>Posts built into the app</h2>
        <p className="muted">New ones are added when you open an updated app. This brings back any you've since deleted.</p>
        <button className="btn" onClick={() => attempt(async () => { const n = await addBundled(await readBundled(), true); notify(n ? `${plural(n, 'post')} added` : 'You already have all of them') })}>Add missing posts</button></section>}
      <section><h2>Get the right format from Claude</h2>
        <p className="muted">Add these instructions to each research tracker, and its exports will import cleanly.</p>
        <button className="btn" onClick={async () => notify((await copyText(FORMAT)) ? 'Instructions copied' : 'Copy was blocked')}><Copy aria-hidden />Copy instructions for Claude</button></section>
      {imports.length > 0 && <section><h2>Past imports</h2><ul className="list">{imports.slice(0, 20).map((i) => (
        <li key={i.id}><div className="list-main"><div>{i.files.join(', ')}<small>{showDate(i.date)}{i.skipped > 0 && ` · ${i.skipped} skipped`}{i.invalid > 0 && ` · ${i.invalid} invalid`}</small></div><span>+{i.added}</span></div></li>))}</ul></section>}
    </>
  )
}

function Paste({ onText }: { onText: (t: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form onSubmit={(e) => { e.preventDefault(); closeSheet(); onText(text) }}>
      <SheetHead title="Paste JSON" />
      <div className="sheet-body"><label className="field">Tracker export<textarea className="code" rows={10} required value={text} onChange={(e) => setText(e.target.value)} /></label></div>
      <footer className="sheet-foot"><button type="button" className="btn" onClick={closeSheet}>Cancel</button><button className="btn primary">Review posts</button></footer>
    </form>
  )
}

const TABS: { id: Tab; label: string; about: string }[] = [
  { id: 'new', label: 'New', about: 'Not in your library yet.' },
  { id: 'near', label: 'Similar', about: 'Close to a post you have. They import with a flag, so you can compare them later.' },
  { id: 'exact', label: 'Same text', about: 'The words match a post you have, so these are off. Your existing post stays as it is.' },
  { id: 'invalid', label: 'Invalid', about: "These can't be imported. Fix them in the tracker and import again." },
]

function Review({ analysis, onDone }: { analysis: Analysis; onDone: () => void }) {
  const s = useStore()
  const [items, setItems] = useState(analysis.candidates)
  const count = (t: Tab) => (t === 'invalid' ? analysis.rejected.length : items.filter((c) => c.status === t).length)
  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => count(t.id))?.id ?? 'new')
  const [limit, setLimit] = useState(40)
  const [busy, setBusy] = useState(false)
  const chosen = useMemo(() => selectedPosts({ ...analysis, candidates: items }), [analysis, items])
  const fresh = useMemo(() => newNames(chosen, s), [chosen, s])
  const list = tab === 'invalid' ? [] : items.filter((c) => c.status === tab)
  const setAll = (include: boolean) => setItems((old) => old.map((c) => (c.status === tab ? { ...c, include } : c)))

  const save = async () => {
    setBusy(true)
    const ok = await attempt(() => commitImport(chosen, {
      files: analysis.files, skipped: items.length - chosen.length, flagged: chosen.filter((p) => p.duplicateOf).length, invalid: analysis.rejected.length,
    }))
    setBusy(false)
    if (!ok) return
    browseOnly({})
    notify(`${plural(chosen.length, 'post')} imported`)
  }

  return (
    <>
      <header className="screen-head"><button className="back" onClick={onDone}><ArrowLeft aria-hidden />Choose other files</button><h1>Review import</h1>
        <p>{plural(analysis.total, 'record')} in {plural(analysis.files.length, 'file')}</p></header>
      <div className="stats" role="tablist">{TABS.map((t) => (
        <button key={t.id} role="tab" aria-selected={tab === t.id} disabled={!count(t.id)} onClick={() => { setTab(t.id); setLimit(40) }}><strong>{count(t.id).toLocaleString()}</strong>{t.label}</button>))}</div>
      {(['pillars', 'categories', 'styles', 'tags'] as const).some((k) => fresh[k].length) && <details className="fresh"><summary>Will also create {(['pillars', 'categories', 'styles', 'tags'] as const).filter((k) => fresh[k].length).map((k) => {
        const n = fresh[k].length
        return `${n} ${n > 1 ? k : { pillars: 'pillar', categories: 'category', styles: 'style', tags: 'tag' }[k]}`
      }).join(', ')}</summary>
        {(['pillars', 'categories', 'styles', 'tags'] as const).map((k) => fresh[k].length > 0 && <p key={k}><b>{k[0].toUpperCase() + k.slice(1)}:</b> {fresh[k].join(', ')}</p>)}</details>}
      <div className="row-head"><p className="muted">{TABS.find((t) => t.id === tab)!.about}</p></div>
      {list.length > 0 && <div className="wrap"><Chip on={list.every((c) => c.include)} onClick={() => setAll(true)}>Select all</Chip><Chip on={list.every((c) => !c.include)} onClick={() => setAll(false)}>Select none</Chip></div>}
      <div className="stack review">
        {list.slice(0, limit).map((c) => (
          <label className="candidate" key={c.key}>
            <input type="checkbox" checked={c.include} onChange={(e) => setItems((old) => old.map((x) => (x.key === c.key ? { ...x, include: e.target.checked } : x)))} />
            <div><p className="post-text">{c.post.text}</p>
              <small>{c.post.pillar} · {c.post.category} · {c.post.style} · {c.post.origin}{c.post.verify && ' · needs fact check'}</small>
              {c.match && <blockquote><b>{c.match.kind === 'exact' ? 'Same as' : `${Math.round(c.match.score * 100)}% like`} {c.match.where === 'library' ? 'a post in your library' : 'another post in this import'}</b>{c.match.text}</blockquote>}
              {c.warnings.map((w) => <small className="warn" key={w}>{w}</small>)}</div>
          </label>))}
        {tab === 'invalid' && analysis.rejected.slice(0, limit).map((r, i) => (
          <div className="candidate" key={i}><div><strong>{r.reason}</strong><small>{r.file}{r.row !== null && `, record ${r.row}`}</small><code>{r.raw}</code></div></div>))}
        {(tab === 'invalid' ? analysis.rejected.length : list.length) > limit && <button className="btn" onClick={() => setLimit(limit + 100)}>Show more</button>}
      </div>
      <div className="float"><button className="btn primary big" disabled={busy || !chosen.length} onClick={save}>{busy ? 'Importing…' : chosen.length ? `Import ${plural(chosen.length, 'post')}` : 'Nothing selected'}</button></div>
    </>
  )
}
