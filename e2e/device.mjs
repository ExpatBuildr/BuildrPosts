// Checks the installed debug build on a connected Android phone or emulator. It never
// changes the library: it copies a post, moves around, and removes the one backup file it makes. Usage: ADB=<path to adb> node e2e/device.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

setTimeout(() => { console.error('Gave up after 70 seconds'); process.exit(1) }, 70_000).unref()
const APP = 'com.expatbuildr.buildrpost', PORT = 9333
const adb = (...args) => execFileSync(process.env.ADB ?? 'adb', args, { maxBuffer: 5e7, timeout: 20000 })
const sh = (cmd) => adb('shell', cmd).toString().trim()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const front = () => sh('dumpsys window | grep mCurrentFocus')
const shot = (name) => { if (process.env.SHOTS) { mkdirSync(process.env.SHOTS, { recursive: true }); if (front().includes(APP)) writeFileSync(join(process.env.SHOTS, name + '.png'), adb('exec-out', 'screencap', '-p')) } }

async function open() {
  sh(`am start -W -n ${APP}/.MainActivity`)
  let pid = ''
  for (let i = 0; i < 20 && !pid; i++) { pid = sh(`pidof ${APP} || true`); await wait(250) }
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`)
  for (let i = 0; ; i++) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`, { timeout: 5000 })
      const page = browser.contexts()[0].pages()[0]
      page.setDefaultTimeout(8000)
      await page.locator('h1').first().waitFor()
      return { browser, page }
    } catch (e) { if (i > 6) throw e; await wait(400) }
  }
}
const back = async () => { assert(front().includes(APP)); sh('input keyevent KEYCODE_BACK'); await wait(500) }

// Android refuses clipboard access behind a screensaver or lock screen.
sh('input keyevent KEYCODE_WAKEUP'); await wait(800)
if (/\(current\).*deviceLocked=1/.test(sh('dumpsys trust | grep deviceLocked'))) { console.log('The phone is locked. Unlock it, then run this again.'); process.exit(2) }

let { browser, page } = await open()
assert(front().includes(APP), `BuildrPost is not in front: ${front()}`)
const h1 = (name) => page.getByRole('heading', { level: 1, name }).waitFor()
const tab = async (name) => {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: name === 'Settings' ? 'Home' : name }).click()
  if (name === 'Settings') await page.getByRole('link', { name: 'Settings' }).click()
}
const b = (name, exact = false) => page.getByRole('button', { name, exact })
const ok = (what) => console.log('ok  ', what)

assert.equal(await page.evaluate(() => window.Capacitor.isNativePlatform()), true)
await page.getByText(/posts? ready to publish/).waitFor(); await page.locator('#splash').waitFor({ state: 'detached' }); await wait(400); shot('home')
const ready = await page.getByText(/posts? ready to publish/).textContent(); ok(`opens with ${ready}`)
const top = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('main')).paddingTop))
assert(top > 30, `content clears the status bar (${top}px)`); ok('content clears the system bars')

await page.getByRole('link', { name: "I don't know what to post" }).click(); await h1('Five ideas')
const card = page.locator('.card').first(), text = await card.locator('.post-text').textContent()
await card.getByRole('button', { name: 'Copy', exact: true }).click(); await b('Copied').waitFor(); await wait(300); shot('copied')
const clip = await page.evaluate(() => window.Capacitor.Plugins.Clipboard.read())
assert.equal(clip.value, text); ok('copies the full post to the Android clipboard')

await tab('Browse'); await b('Filters').click(); await page.getByRole('dialog').waitFor()
await back(); assert.equal(await page.getByRole('dialog').count(), 0); await h1('Browse')
await back(); await h1('BuildrPost'); await back(); assert(!front().includes(APP)); ok('back closes sheets, returns Home, then leaves the app')
await browser.close(); sh(`am force-stop ${APP}`)
;({ browser, page } = await open())
await page.getByText(ready, { exact: true }).waitFor(); await page.locator('#splash').waitFor({ state: 'detached' }); ok('library survives a force stop')

await tab('Settings'); await b('Save backup').click(); await page.getByText(/Saved to Documents\/BuildrPost\/buildrpost-backup-/).waitFor(); await wait(1500)
const file = sh('ls -t /sdcard/Documents/BuildrPost/ | head -1')
assert.equal(JSON.parse(sh(`cat /sdcard/Documents/BuildrPost/${file}`)).posts.length > 0, true); ok('writes a complete backup to Documents')
if (/chooser|resolver|intentresolver/i.test(front())) { ok('offers the share sheet'); sh('input keyevent KEYCODE_BACK'); await wait(600) }
await tab('Settings'); await page.getByRole('link', { name: 'Import posts' }).click(); await h1('Import posts')
await page.locator('label.drop').click({ force: true }); await wait(1500); console.log('     file picker:', front().replace(/.*u0 /, ''))
if (!front().includes(APP)) { sh('input keyevent KEYCODE_BACK'); await wait(600); ok('opens the Android file picker') }
await browser.close()
sh(`rm "/sdcard/Documents/BuildrPost/${file}"`)
