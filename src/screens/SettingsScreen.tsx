import { useEffect, useState } from 'react'
import { ArrowLeft, ChevronRight, Download, FileUp, RotateCcw, Trash2 } from 'lucide-react'
import { backupJson, parseBackup, postsJson } from '../lib/backup'
import { getSnapshot, listSnapshots } from '../lib/db'
import { emptyLibrary } from '../lib/defaults'
import type { LibraryData, SnapshotInfo } from '../lib/types'
import { deleteByTracker, library, replaceAll, saveSettings, useStore } from '../store'
import { Chip, Toggle } from '../ui/bits'
import { JSON_FILES, plural, saveFile, showDate, stamp } from '../ui/device'
import { confirmSheet } from '../ui/overlay'
import { attempt, notify } from '../ui/toast'
import { loadSample, SAMPLE_TRACKER } from './sampleActions'

export function SettingsScreen() {
  const s = useStore()
  const [snaps, setSnaps] = useState<SnapshotInfo[]>([])
  const refresh = () => void listSnapshots().then(setSnaps, () => {})
  useEffect(() => { refresh() }, [])
  const flagged = s.posts.filter((p) => p.duplicateOf).length
  const samples = s.posts.filter((p) => p.tracker === SAMPLE_TRACKER).length

  const backup = () => attempt(async () => {
    const lastBackupAt = new Date().toISOString()
    const data = library()
    const where = await saveFile(`buildrpost-backup-${stamp()}.json`, backupJson({ ...data, settings: { ...data.settings, lastBackupAt } }))
    await saveSettings({ lastBackupAt })
    notify(`Saved to ${where}`)
  })
  const swapIn = async (next: LibraryData, from: string, reason: string) => {
    const ok = await confirmSheet({
      title: 'Replace your library?', danger: true, action: 'Replace library',
      body: <><p>{from} has {plural(next.posts.length, 'post')}. It will replace the {plural(s.posts.length, 'post')} you have now.</p>{s.posts.length > 0 && <p>Your current library is kept on this device as a restore point.</p>}</>,
    })
    if (ok && await attempt(() => replaceAll(next, reason))) { refresh(); notify(`${plural(next.posts.length, 'post')} restored`) }
  }
  const restoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target, file = input.files?.[0]
    if (!file) return
    await attempt(async () => swapIn(parseBackup(await file.text()), 'This backup', 'Before restoring a backup'))
    input.value = ''
  }
  const restoreSnap = (info: SnapshotInfo) => attempt(async () => {
    const snap = await getSnapshot(info.id)
    if (!snap) throw new Error('That restore point is gone.')
    await swapIn(snap.data, 'This restore point', 'Before using a restore point')
  })
  const clear = async () => {
    const ok = await confirmSheet({
      title: 'Clear everything?', danger: true, action: 'Clear library', typeToConfirm: 'CLEAR',
      body: <p>This removes all {plural(s.posts.length, 'post')}, your publishing history and custom pillars. One restore point stays on this device. Save a backup first if you want a copy elsewhere.</p>,
    })
    if (ok && await attempt(() => replaceAll({ ...emptyLibrary(), settings: s.settings }, 'Before clearing the library'))) { refresh(); notify('Library cleared') }
  }
  const removeSamples = async () => {
    const ok = await confirmSheet({ title: 'Remove sample posts?', body: <p>This deletes the {plural(samples, 'sample post')}. Your own posts stay.</p>, action: 'Remove samples', danger: true })
    if (ok && await attempt(() => deleteByTracker(SAMPLE_TRACKER))) notify('Sample posts removed')
  }

  return (
    <>
      <header className="screen-head"><a className="back" href="#/home"><ArrowLeft aria-hidden />Home</a><h1>Settings</h1></header>
      <section><h2>Library</h2><ul className="list">
        <li><a className="list-main" href="#/import">Import posts<ChevronRight aria-hidden /></a></li>
        <li><a className="list-main" href="#/duplicates">Possible duplicates<span>{flagged}</span></a></li>
      </ul>
        <Toggle label="Hide published posts" hint="In Browse and Discover" checked={s.settings.hidePublished} onChange={(hidePublished) => void attempt(() => saveSettings({ hidePublished }))} /></section>
      <section><h2>Backup</h2>
        <p className="muted">Your posts live only on this device. {s.settings.lastBackupAt ? `Last backup ${showDate(s.settings.lastBackupAt)}.` : "You haven't made a backup yet."}</p>
        <div className="wrap">
          <button className="btn primary" onClick={backup}><Download aria-hidden />Save backup</button>
          <label className="btn"><FileUp aria-hidden />Restore backup<input type="file" className="sr" accept={JSON_FILES} onChange={restoreFile} /></label>
          <button className="btn" disabled={!s.posts.length} onClick={() => attempt(async () => notify(`Saved to ${await saveFile(`buildrpost-posts-${stamp()}.json`, postsJson(s.posts))}`))}><Download aria-hidden />Export posts only</button>
        </div>
        {snaps.length > 0 && <><h3>Restore points on this device</h3><ul className="list">{snaps.map((x) => (
          <li key={x.id}><button className="list-main" onClick={() => void restoreSnap(x)}><div>{x.reason}<small>{showDate(x.date)} · {plural(x.count, 'post')}</small></div><RotateCcw aria-hidden /></button></li>))}</ul></>}
      </section>
      <section><h2>Appearance</h2><div className="wrap">{([['auto', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([v, l]) => <Chip key={v} on={s.settings.theme === v} onClick={() => void attempt(() => saveSettings({ theme: v }))}>{l}</Chip>)}</div></section>
      <section><h2>Sample posts</h2>{samples
        ? <button className="btn" onClick={removeSamples}>Remove {plural(samples, 'sample post')}</button>
        : <button className="btn" onClick={async () => { if (await attempt(loadSample)) notify('Sample posts added') }}>Add sample posts</button>}</section>
      <section><h2>Start over</h2><button className="btn quiet-danger" disabled={!s.posts.length} onClick={clear}><Trash2 aria-hidden />Clear library</button></section>
    </>
  )
}
