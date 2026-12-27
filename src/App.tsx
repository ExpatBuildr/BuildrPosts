import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react'
import { CircleCheck, Compass, GraduationCap, Heart, House, Layers } from 'lucide-react'
import { addBundled, hasBundled, readBundled } from './bundled'
import { getState, load, useStore } from './store'
import { Overlays } from './ui/overlay'
import { attempt, notify, Toaster } from './ui/toast'
import { hideSplash, isNative, plural, setBars } from './ui/device'
import { Home } from './screens/Home'
import { Browse } from './screens/Browse'
import { Discover, isMode } from './screens/Discover'
import { Learn } from './screens/Learn'
import { Pillars } from './screens/Pillars'
import { Favorites, Published } from './screens/Saved'
import { Duplicates } from './screens/Duplicates'
import { ImportScreen } from './screens/ImportScreen'
import { SettingsScreen } from './screens/SettingsScreen'

const TABS = [
  ['home', 'Home', House], ['browse', 'Browse', Compass], ['learn', 'Learn', GraduationCap], ['pillars', 'Pillars', Layers],
  ['favorites', 'Favorites', Heart], ['published', 'Published', CircleCheck],
] as const
async function start() {
  await load()
  hideSplash()
  if (!isNative || !hasBundled || getState().status !== 'ready') return
  await attempt(async () => {
    const added = await addBundled(await readBundled())
    if (added) notify(`${plural(added, 'new post')} added to your library`)
  })
}

const PARENT: Record<string, string> = { discover: 'home', settings: 'home', import: 'home', duplicates: 'home' }

const useRoute = () => useSyncExternalStore((fn) => { window.addEventListener('hashchange', fn); return () => window.removeEventListener('hashchange', fn) }, () => location.hash.replace(/^#\/?/, '') || 'home')

function Screen({ route }: { route: string }) {
  const [name, arg = ''] = route.split('/')
  switch (name) {
    case 'browse': return <Browse />
    case 'learn': return <Learn slug={arg} />
    case 'pillars': return <Pillars />
    case 'favorites': return <Favorites />
    case 'published': return <Published />
    case 'settings': return <SettingsScreen />
    case 'import': return <ImportScreen />
    case 'duplicates': return <Duplicates />
    case 'discover': return isMode(arg) ? <Discover mode={arg} /> : <Home />
    default: return <Home />
  }
}

export function App() {
  const s = useStore()
  const route = useRoute()
  const name = route.split('/')[0]
  const tab = PARENT[name] ?? name
  useEffect(() => { void start() }, [])
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [route])
  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const on = s.settings.theme === 'dark' || (s.settings.theme === 'auto' && dark.matches)
      document.documentElement.dataset.theme = on ? 'dark' : 'light'
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', on ? '#081a1f' : '#eaf1f2')
      setBars(on)
    }
    apply()
    dark.addEventListener('change', apply)
    return () => dark.removeEventListener('change', apply)
  }, [s.settings.theme])

  return (
    <>
      <main key={route}>
        {s.status === 'ready' ? <Screen route={route} />
          : s.status === 'error' ? <div className="empty"><h2>Your library didn't open</h2><p>{s.error}</p><button className="btn primary" onClick={() => location.reload()}>Try again</button></div>
          : <p className="sr" role="status">Opening your library</p>}
      </main>
      <nav className="tabs" aria-label="Main">{TABS.map(([id, label, Icon]) => <a key={id} href={`#/${id}`} aria-current={tab === id ? 'page' : undefined}><span><Icon aria-hidden /></span>{label}</a>)}</nav>
      <Overlays />
      <Toaster />
    </>
  )
}
