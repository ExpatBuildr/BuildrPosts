import { useSyncExternalStore } from 'react'

interface Toast { key: number; text: string; action?: { label: string; run: () => void }; bad?: boolean }
let toast: Toast | null = null
let timer = 0
let n = 0
const listeners = new Set<() => void>()
const set = (t: Toast | null) => { toast = t; listeners.forEach((fn) => fn()) }

export function notify(text: string, action?: Toast['action'], opts: { bad?: boolean; sticky?: boolean } = {}) {
  clearTimeout(timer)
  set({ key: ++n, text, action, bad: opts.bad })
  if (!opts.sticky) timer = window.setTimeout(() => set(null), action || opts.bad ? 6000 : 2600)
}
/** Runs an action and tells the user if it failed, so a storage error is never silent. */
export async function attempt(run: () => Promise<unknown>): Promise<boolean> {
  try { await run(); return true } catch (err) {
    const e = err as Error
    notify(e.name === 'QuotaExceededError' ? 'Your phone is out of storage, so that was not saved.' : e.message || 'That did not work. Try again.', undefined, { bad: true })
    return false
  }
}
export function Toaster() {
  const t = useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => toast)
  return (
    <div className="toaster" role="status" aria-live="polite">
      {t && <div className={`toast ${t.bad ? 'bad' : ''}`} key={t.key}>
        <span>{t.text}</span>
        {t.action && <button onClick={() => { set(null); t.action!.run() }}>{t.action.label}</button>}
      </div>}
    </div>
  )
}
