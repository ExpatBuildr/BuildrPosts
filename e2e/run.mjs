// Drives the production build in real Chrome at phone size. Run `npm run build` first, then `npm run e2e`.
// Optional: SHOTS=<folder> saves screenshots.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { chromium } from 'playwright-core'

const BASE = '/app/'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
async function serve() {
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname
    try {
      assert(path.startsWith(BASE))
      const file = normalize(path.slice(BASE.length) || 'index.html')
      assert(!file.startsWith('..'))
      const body = readFileSync(join('dist', file))
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body)
    } catch { res.writeHead(404).end() }
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { server, url: `http://127.0.0.1:${server.address().port}${BASE}` }
}

const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const main = await serve()

async function phone(url = main.url, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true, ...options })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_CONNECTION_REFUSED|ERR_INTERNET/.test(m.text())) errors.push(m.text()) })
  await page.goto(url)
  const b = (name, exact = false) => page.getByRole('button', { name, exact })
  const tab = async (name) => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: name === 'Settings' ? 'Home' : name }).click()
    if (name === 'Settings') await page.getByRole('link', { name: 'Settings' }).click()
  }
  const h1 = (name) => page.getByRole('heading', { level: 1, name }).waitFor()
  const samples = async () => { await b('Try it with sample posts').click(); await page.getByText('36 posts ready').waitFor() }
  const shot = (name, full = false) => shots && page.waitForTimeout(350).then(() => page.screenshot({ path: join(shots, name + '.png'), fullPage: full }))
  const fits = async (where) => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${where} scrolls sideways`)
  const count = async (text) => page.locator('.count', { hasText: text }).waitFor()
  return { context, page, errors, b, tab, h1, samples, shot, fits, count }
}

const scenarios = {
  async 'home, copy, favorite, publish, restore, persistence'() {
    const t = await phone(); const { page, b } = t
    await t.shot('01-welcome')
    await t.samples(); await t.shot('02-home', true); await t.fits('home')
    await page.getByRole('link', { name: "I don't know what to post" }).click()
    await t.h1('Five ideas'); assert.equal(await page.locator('.card').count(), 5)
    await t.shot('03-ideas')
    const card = page.locator('.card').first(), id = await card.getAttribute('data-id')
    const text = await card.locator('.post-text').textContent()
    await card.getByRole('button', { name: 'Copy', exact: true }).click()
    await card.getByRole('button', { name: 'Copied' }).waitFor()
    assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'), text)
    await t.shot('04-copied')
    await b('Mark published').click(); await b('Undo', true).waitFor()
    assert.equal(await page.locator(`[data-id="${id}"]`).count(), 1, 'the card stays on screen after publishing')
    await page.locator('.card').nth(1).getByRole('button', { name: 'Favorite' }).click()
    await b('Five more').click(); assert.equal(await page.locator('.card').count(), 5)
    await page.reload(); await t.h1('Five ideas')
    await t.tab('Favorites'); await page.locator('.card').first().waitFor(); assert.equal(await page.locator('.card').count(), 1)
    await t.tab('Published'); assert.equal(await page.locator('.card').getAttribute('data-id'), id)
    await t.tab('Browse'); await t.count('35 posts, published hidden')
    await t.tab('Published'); await b('History', true).click(); await t.shot('05-history')
    await b('Restore to library').click(); await page.getByText(/^Restored/).waitFor()
    await t.tab('Browse'); await t.count('36 posts')
    return t
  },
  async 'search, filters, similar, back button, edit'() {
    const t = await phone(); const { page, b } = t
    await t.samples(); await t.tab('Browse')
    await page.getByLabel('Search posts').fill('philippines internet'); await t.count('1 post'); await t.shot('06-search')
    await page.getByLabel('Search posts').fill('')
    await b('Filters').click(); const sheet = page.getByRole('dialog')
    await sheet.getByRole('button', { name: /^Remote Work/ }).click(); await sheet.getByRole('button', { name: /^Questions/ }).click()
    await sheet.getByRole('button', { name: 'Show 1 post' }).waitFor(); await t.shot('07-filters')
    await page.goBack(); await sheet.waitFor({ state: 'detached' }); await t.h1('Browse'); await t.count('1 post')
    await b('Clear all').click(); await t.count('36 posts')
    await page.locator('.card').first().getByRole('button', { name: 'Similar' }).click()
    assert(await sheet.locator('.card').count() > 0); await t.shot('08-similar')
    await sheet.locator('.card').first().getByRole('button', { name: 'Similar' }).click()
    assert.equal(await sheet.count(), 2); await page.goBack(); await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1)
    const category = await sheet.locator('.labels button').first().textContent()
    await sheet.locator('.labels button').first().click(); await b(`Remove filter ${category}`).waitFor()
    assert.equal(await sheet.count(), 0)
    await b('Clear all').click()
    await b('New post').click(); await sheet.getByLabel('Post text').fill('My own brand new post'); await sheet.getByLabel('Tags').fill('one, #two'); await b('Add post').click()
    await t.count('37 posts')
    await page.getByLabel('Search posts').fill('brand new'); await t.count('1 post')
    await b('Edit post').click(); await t.shot('09-edit'); await sheet.getByLabel('Post text').fill('Edited words'); await b('Save changes').click(); await t.count('0 posts')
    await page.getByLabel('Search posts').fill('edited words'); await t.count('1 post')
    await b('Edit post').click(); await b('Delete post').click(); await sheet.last().getByRole('button', { name: 'Delete post' }).click()
    await b('Clear search and filters').click(); await t.count('36 posts'); await t.fits('browse')
    return t
  },
  async 'import review, duplicates, pillars'() {
    const t = await phone(main.url, { colorScheme: 'dark' }); const { page, b } = t
    await t.samples(); await t.tab('Settings'); await page.getByRole('link', { name: 'Import posts' }).click(); await t.h1('Import posts')
    await page.locator('input[type=file]').setInputFiles(['samples/sample-tracker-2.json', 'package.json'])
    await t.h1('Review import')
    for (const [name, n] of [['New', 2], ['Similar', 1], ['Same text', 1], ['Invalid', 4]]) await page.getByRole('tab', { name: new RegExp(`^${n}\\s*${name}$`) }).waitFor()
    await page.getByRole('tab', { name: 'Similar' }).click(); await t.shot('10-import', true); await t.fits('import')
    await page.getByRole('tab', { name: 'Same text' }).click(); assert.equal(await page.locator('.candidate input').isChecked(), false)
    await b('Import 3 posts').click(); await t.h1('Browse'); await t.count('39 posts')
    await t.tab('Home'); await page.getByRole('link', { name: '1 possible duplicate' }).click(); await t.h1('Possible duplicates'); await t.shot('11-duplicates')
    await b('Keep both').click(); await page.getByText('All clear').waitFor()
    await t.tab('Pillars'); await b(/^Productivity\s*1 post/).waitFor(); await t.shot('12-pillars', true); await t.fits('pillars')
    await b('New pillar').click(); await page.getByLabel('Name').fill('Travel Days'); await b('Add pillar').click(); await b(/^Travel Days\s*0 posts/).waitFor()
    await b('Edit Productivity').click(); await page.getByLabel('Name').fill('Deep Focus'); await b('Save', true).click(); await b(/^Deep Focus\s*1 post/).click(); await t.count('1 post')
    // Importing the same file again must not add or change anything by default.
    await t.tab('Settings'); await page.getByRole('link', { name: 'Import posts' }).click(); await t.h1('Import posts')
    await page.locator('input[type=file]').setInputFiles('samples/sample-tracker-2.json'); await b('Nothing selected').waitFor()
    await b('Choose other files').click(); await b('Paste JSON instead').click()
    await page.getByRole('textbox', { name: 'Tracker export' }).fill('[{"text":"Pasted in"}]'); await b('Review posts').click(); await b('Import 1 post').click(); await t.count('40 posts')
    return t
  },
  async 'learn store'() {
    const t = await phone(); const { page, b } = t, url = 'https://expatbuildr.com/learn/start/playbooks/first-customer'
    await page.getByRole('link', { name: 'Settings' }).click(); await t.h1('Settings'); await page.getByRole('link', { name: 'Import posts' }).click()
    await b('Paste JSON instead').click()
    await page.getByRole('textbox', { name: 'Tracker export' }).fill(JSON.stringify([{ text: 'Teaches one small thing', source: url }, { text: `Go and see it: ${url}`, source: url }, { text: 'About something else' }]))
    await b('Review posts').click(); await b('Import 3 posts').click(); await t.count('3 posts')
    await t.tab('Learn'); await t.h1('Learn'); await t.shot('15-learn', true); await t.fits('learn')
    await page.getByRole('link', { name: /^First Customer Playbook\s*2$/ }).click(); await t.h1('First Customer Playbook')
    await page.locator('.card').nth(1).waitFor(); assert.equal(await page.locator('.card').count(), 2); await t.shot('16-learn-product', true); await t.fits('learn product')
    await b('With link').click(); assert.match(await page.locator('.card .post-text').innerText(), /Go and see/)
    await b('No link').click(); assert.match(await page.locator('.card .post-text').innerText(), /Teaches/)
    await b('Copy link').click(); await page.getByText('Link copied').waitFor(); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), url)
    return t
  },
  async 'every discovery mode'() {
    const t = await phone(); const { page, b } = t
    await t.samples()
    const home = async (name) => { await t.tab('Home'); await page.getByRole('link', { name, exact: true }).click() }
    await home('Random post'); const seen = await page.locator('.card').getAttribute('data-id'); await b('Another one').click(); assert.notEqual(await page.locator('.card').getAttribute('data-id'), seen)
    await home('Quick post'); for (const x of await page.locator('.post-text').allTextContents()) assert(x.length <= 280)
    await home('Deep dive'); assert(await page.locator('.card').count() > 2)
    await home('Engage'); assert(await page.locator('.card').count() > 2)
    await home('Opportunity'); assert(await page.locator('.card').count() > 2)
    await home('Surprise me'); await page.locator('.rolled').waitFor(); assert.equal(await page.locator('.card').count(), 1); await t.shot('13-surprise'); await b('Surprise me again').click()
    await home('Mood'); await b('Hot Takes', true).first().click()
    assert.deepEqual([...new Set(await page.locator('.labels button:nth-child(2)').allTextContents())], ['Hot Takes']); await t.shot('14-mood'); await t.fits('mood')
    return t
  },
  async 'post to each network'() {
    const t = await phone(); const { page, b } = t
    await page.evaluate(() => { window.opened = []; navigator.clipboard.writeText = async () => {}; window.open = (u) => { window.opened.push(u); return null } })
    await t.samples(); await t.tab('Browse'); await page.getByLabel('Search posts').fill('how to read a remote job'); await t.count('1 post')
    const text = await page.locator('.post-text').textContent()
    await t.shot('18-card'); await b('Post', true).click(); const sheet = page.getByRole('dialog')
    await sheet.getByText('over the 280 character limit').waitFor()
    for (const n of ['Threads', 'X (Twitter)', 'LinkedIn', 'Facebook', 'Bluesky']) { await sheet.getByRole('button', { name: n }).click(); await sheet.getByRole('button', { name: n }).getByText('Opened').waitFor() }
    await t.shot('19-send')
    const urls = await page.evaluate(() => window.opened); assert.equal(urls.length, 5)
    assert.equal(new URL(urls[0]).searchParams.get('text'), text)
    await b('Mark as published').click(); await sheet.getByText('Marked as published').first().waitFor()
    await page.goBack(); await t.tab('Published'); await page.getByText('Opened in Threads, X (Twitter), LinkedIn, Facebook, Bluesky').waitFor(); await t.fits('published')
    return t
  },
  async 'backup, clear, restore'() {
    const t = await phone(); const { page, b } = t
    await t.samples(); await t.tab('Browse'); await page.locator('.card').first().getByRole('button', { name: 'Favorite' }).click(); await page.locator('.act[aria-pressed=true]').waitFor()
    await t.tab('Settings'); const wait = page.waitForEvent('download'); await b('Save backup').click(); const file = await (await wait).path()
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).posts.length, 36)
    await t.shot('15-settings', true); await t.fits('settings')
    await b('Clear library').click(); const sheet = page.getByRole('dialog'); await sheet.getByRole('button', { name: 'Clear library' }).click()
    assert.equal(await sheet.count(), 1, 'must not clear without typing'); await sheet.getByRole('textbox').fill('clear'); await sheet.getByRole('button', { name: 'Clear library' }).click()
    await page.getByText('Library cleared').waitFor(); await t.tab('Home'); await b('Try it with sample posts').waitFor()
    await t.tab('Settings')
    const restore = page.locator('input[type=file]')
    await restore.setInputFiles('samples/sample-tracker.json'); await page.getByText('use Import instead').waitFor()
    await restore.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(file) }); await b('Replace library').click(); await page.getByText('36 posts restored').waitFor()
    await t.tab('Favorites'); await page.locator('.card').first().waitFor(); assert.equal(await page.locator('.card').count(), 1)
    await t.tab('Settings'); await b('Clear library').click(); await sheet.getByRole('textbox').fill('CLEAR'); await sheet.getByRole('button', { name: 'Clear library' }).click(); await page.getByText('Library cleared').waitFor()
    await b('Before clearing the library').first().click(); await b('Replace library').click(); await page.getByText('36 posts restored').waitFor()
    await b('Remove 36 sample posts').click(); await b('Remove samples').click(); await page.getByText('Sample posts removed').waitFor()
    return t
  },
  async '5,000 posts, small phone and desktop'() {
    const t = await phone(main.url, { viewport: { width: 344, height: 740 } }); const { page, b } = t
    const words = 'client invoice remote island visa budget laptop founder market launch email coffee deadline habit focus travel income skill offer design'.split(' ')
    let s = 5; const r = (n) => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) % 65521 % n
    const pick = (a) => a[r(a.length)]
    const posts = Array.from({ length: 5000 }, (_, i) => ({ text: Array.from({ length: 15 + r(60) }, () => pick(words) + (r(3) ? '' : r(90))).join(' ') + ` n${i}`, pillar: pick(['Remote Work', 'Entrepreneurship', 'Geo Arbitrage']), category: 'Topic ' + r(40), style: pick(['Questions', 'Hot Takes', 'Educational']), tags: [pick(words)], origin: 'generated' }))
    await page.goto(main.url + '#/import')
    const time = async (label, run) => { const at = Date.now(); await run(); const ms = Date.now() - at; console.log(`   ${label}: ${ms} ms`); return ms }
    await time('check 5,000', async () => { await page.locator('input[type=file]').setInputFiles({ name: 'big.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ tracker: 'Big', posts })) }); await b('Import 5,000 posts').waitFor() })
    await time('save 5,000', async () => { await b('Import 5,000 posts').click(); await t.count('5,000 posts') })
    assert(await page.locator('.card').count() < 100)
    const search = await time('search', async () => { await page.getByLabel('Search posts').fill('n4321'); await t.count('1 post') })
    assert(search < 1500)
    await time('similar', async () => { await b('Similar').click(); await page.getByRole('dialog').locator('.card').first().waitFor() })
    await page.goBack(); await t.fits('browse at 344px')
    await time('cold start', async () => { await page.reload(); await page.locator('.card').first().waitFor() })
    await t.tab('Home'); await t.fits('home at 344px'); await t.shot('16-small')
    await page.setViewportSize({ width: 1280, height: 800 }); await t.shot('17-desktop'); await t.fits('desktop')
    return t
  },
}

const results = await Promise.all(Object.entries(scenarios).map(async ([name, run]) => {
  try {
    const t = await run()
    assert.deepEqual(t.errors, [], 'browser errors')
    return [name, null]
  } catch (e) { return [name, e] }
}))
for (const [name, e] of results) console.log(e ? `FAIL ${name}\n${e.stack.split('\n').slice(0, 14).join('\n')}` : `ok   ${name}`)
await browser.close()
main.server.close()
process.exitCode = results.some(([, e]) => e) ? 1 : 0
