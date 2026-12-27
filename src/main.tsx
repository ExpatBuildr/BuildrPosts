import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/figtree'
import './styles.css'
import { App } from './App'
import { startNative } from './ui/device'

startNative()
createRoot(document.getElementById('root')!).render(<App />)
