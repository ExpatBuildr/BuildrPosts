// Opens each network's composer from the installed debug build to check the hand-off. It never publishes.
// It can only tell that the right app came forward, so look at the screenshots to confirm the text is there.
// Usage: ADB=<path to adb> node e2e/compose.mjs   Optional: SHOTS=<folder>
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const APP = 'com.expatbuildr.buildrpost', PORT = 9334
const TEXT = 'BuildrPost hand-off test. Please ignore.'
const EXPECT = { threads: 'com.instagram.barcelona', x: 'com.twitter.android', linkedin: 'com.linkedin.android', facebook: 'com.facebook.katana', bluesky: 'xyz.blueskyweb.app' }
setTimeout(() => { console.error('Gave up after 70 seconds'); process.exit(1) }, 70_000).unref()
const adb = (...a) => execFileSync(process.env.ADB ?? 'adb', a, { maxBuffer: 5e7, timeout: 15000 })
const sh = (c) => adb('shell', c).toString().trim()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
if (/\(current\).*deviceLocked=1/.test(sh('dumpsys trust | grep deviceLocked'))) { console.log('The phone is locked. Unlock it, then run this again.'); process.exit(2) }

sh(`am start -W -n ${APP}/.MainActivity`); await wait(3000)
adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${sh(`pidof ${APP}`)}`)
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`, { timeout: 8000 })
const page = browser.contexts()[0].pages()[0]
console.log('library:', await page.locator('.screen-head p').first().textContent())
let failed = 0
for (const [network, pkg] of Object.entries(EXPECT)) {
  sh(`am start -W -n ${APP}/.MainActivity`); await wait(700)
  const result = await page.evaluate(([n, text]) => window.Capacitor.Plugins.Compose.open({ network: n, text, web: '' }).then((r) => r, (e) => ({ error: e.message })), [network, TEXT])
  await wait(5000)
  const focus = sh('dumpsys window | grep mCurrentFocus').replace(/.*u0 |}$/g, '')
  const ok = result.app === true && focus.includes(pkg)
  if (!ok) failed++
  if (ok && process.env.SHOTS) { mkdirSync(process.env.SHOTS, { recursive: true }); writeFileSync(join(process.env.SHOTS, network + '.png'), adb('exec-out', 'screencap', '-p')) }
  console.log(ok ? 'ok  ' : 'FAIL', network, JSON.stringify(result), focus)
}
sh(`am start -W -n ${APP}/.MainActivity`)
await browser.close()
process.exit(failed ? 1 : 0)
