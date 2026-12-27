import { App } from '@capacitor/app'
import { Clipboard } from '@capacitor/clipboard'
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import type { Network } from '../lib/networks'
import { hasSheets } from './overlay'

/** True inside the Android app, false when running in a desktop browser for development and tests. */
export const isNative = Capacitor.isNativePlatform()

/** Android's file picker greys out .json files that other apps saved without a JSON type, so the app shows every file. */
export const JSON_FILES = isNative ? undefined : '.json,.txt,application/json,text/plain'

/** Copies text exactly. Falls back to a hidden field where the async clipboard is unavailable or refused. */
export async function copyText(text: string): Promise<boolean> {
  if (isNative) try { await Clipboard.write({ string: text }); return true } catch { /* try the web clipboard */ }
  try { await navigator.clipboard.writeText(text); return true } catch { /* use the fallback */ }
  const area = document.createElement('textarea')
  area.value = text
  area.readOnly = true
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
  ;(document.querySelector('.sheet') ?? document.body).append(area)
  area.focus()
  area.select()
  area.setSelectionRange(0, text.length)
  let ok = false
  try { ok = document.execCommand('copy') } catch { /* reported by the caller */ }
  area.remove()
  return ok
}

const Compose = registerPlugin<{ open(o: { network: string; text: string; web: string }): Promise<{ app: boolean }> }>('Compose')
/** Opens the network's app on a new post holding this text, or its website if the app is missing. */
export async function openNetwork(n: Network, text: string) {
  if (isNative) await Compose.open({ network: n.id, text, web: n.web(text) })
  else window.open(n.web(text), '_blank', 'noopener')
}

/** Saves a file where the user can reach it and returns where it went. On Android it also offers the share sheet. */
export async function saveFile(name: string, content: string): Promise<string> {
  if (isNative) {
    const path = `BuildrPost/${name}`
    const { uri } = await Filesystem.writeFile({ path, data: content, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true })
    // The file is already saved, so closing the share sheet is not a failure.
    void Share.share({ title: name, files: [uri], dialogTitle: 'Keep a copy somewhere else' }).catch(() => {})
    return `Documents/${path}`
  }
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return `Downloads/${name}`
}

/** Android's back button: close a sheet, leave a sub-screen, return to Home, then leave the app. */
export function startNative() {
  if (!isNative) return
  void App.addListener('backButton', () => {
    const screen = location.hash.replace(/^#\/?/, '').split('/')[0] || 'home'
    if (hasSheets() || ['discover', 'import', 'duplicates'].includes(screen)) history.back()
    else if (screen !== 'home') location.hash = '/home'
    else void App.minimizeApp()
  })
}
/** The splash is part of index.html so it paints at once. It stays long enough to read; a tap skips it. */
export function hideSplash() {
  const splash = document.getElementById('splash')
  if (!splash) return
  const leave = () => { splash.classList.add('gone'); setTimeout(() => splash.remove(), 350) }
  splash.addEventListener('pointerdown', leave, { once: true })
  setTimeout(leave, Math.max(0, 1900 - performance.now()))
}
export function setBars(dark: boolean) {
  if (isNative) void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
}

export const stamp = () => {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}
export const showDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`

