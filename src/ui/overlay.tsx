import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { X } from 'lucide-react'

/* Sheets live on the browser history stack, so Android's back gesture closes the top one. */
interface Layer { key: number; node: ReactNode; onGone?: () => void }
let layers: Layer[] = []
let nextKey = 1
let afterClose: (() => void) | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

window.addEventListener('popstate', (e) => {
  const depth = (e.state as { depth?: number } | null)?.depth ?? 0
  if (depth < layers.length) {
    const gone = layers.slice(depth).reverse()
    layers = layers.slice(0, depth)
    emit()
    gone.forEach((l) => l.onGone?.())
  }
  const run = afterClose
  afterClose = null
  run?.()
})

export function openSheet(node: ReactNode, onGone?: () => void) {
  layers = [...layers, { key: nextKey++, node, onGone }]
  history.pushState({ depth: layers.length }, '')
  emit()
}
export const hasSheets = () => layers.length > 0
export const closeSheet = () => { if (layers.length) history.back() }

/** Navigates to a screen, closing any open sheets first. */
export function go(path: string) {
  const move = () => { location.hash = path }
  if (!layers.length) return move()
  afterClose = move
  history.go(-layers.length)
}

export function Overlays() {
  const list = useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => layers)
  useEffect(() => {
    document.body.classList.toggle('locked', list.length > 0)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeSheet() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [list.length])
  return <>{list.map((l, i) => <Layer key={l.key} top={i === list.length - 1}>{l.node}</Layer>)}</>
}

function Layer({ children, top }: { children: ReactNode; top: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    ref.current?.focus()
    return () => before?.focus?.({ preventScroll: true })
  }, [])
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return
    const items = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,textarea,a[href]')]
    if (!items.length) return
    const edge = e.shiftKey ? items[0] : items[items.length - 1]
    if (document.activeElement === edge || document.activeElement === ref.current && e.shiftKey) {
      e.preventDefault()
      ;(e.shiftKey ? items[items.length - 1] : items[0]).focus()
    }
  }
  return (
    <div className="scrim" inert={!top} onClick={(e) => { if (e.target === e.currentTarget) closeSheet() }}>
      <div className="sheet" role="dialog" aria-modal="true" tabIndex={-1} ref={ref} onKeyDown={trap}>{children}</div>
    </div>
  )
}

export function SheetHead({ title }: { title: string }) {
  return (
    <header className="sheet-head">
      <h2>{title}</h2>
      <button className="icon-btn" aria-label="Close" onClick={closeSheet}><X /></button>
    </header>
  )
}

interface ConfirmOptions { title: string; body: ReactNode; action: string; danger?: boolean; typeToConfirm?: string }
export function confirmSheet(o: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    let ok = false
    openSheet(<Confirm {...o} onYes={() => { ok = true; closeSheet() }} />, () => resolve(ok))
  })
}
function Confirm({ title, body, action, danger, typeToConfirm, onYes }: ConfirmOptions & { onYes: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (typeToConfirm && input.current?.value.trim().toUpperCase() !== typeToConfirm) {
      input.current?.setCustomValidity(`Type ${typeToConfirm} to continue`)
      input.current?.reportValidity()
      return
    }
    onYes()
  }
  return (
    <form onSubmit={submit}>
      <SheetHead title={title} />
      <div className="sheet-body prose">{body}
        {typeToConfirm && <label className="field">Type {typeToConfirm} to continue
          <input ref={input} autoComplete="off" autoCapitalize="characters" onInput={(e) => e.currentTarget.setCustomValidity('')} /></label>}
      </div>
      <footer className="sheet-foot">
        <button type="button" className="btn" onClick={closeSheet}>Cancel</button>
        <button className={`btn ${danger ? 'danger' : 'primary'}`}>{action}</button>
      </footer>
    </form>
  )
}
