// Partial baseline only: no login, account creation, or production data access.
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'

const require = createRequire(join(tmpdir(), 'nk-hub-browser-tools', 'package.json'))
const { chromium } = require('playwright')
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const results = []
try {
  for (const width of [390, 768, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' })
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      return url.origin === 'http://127.0.0.1:3107' ? route.continue() : route.abort()
    })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.name))
    await page.goto('http://127.0.0.1:3107/login', { waitUntil: 'networkidle' })
    await page.getByRole('heading', { name: 'NK Udada', exact: true }).waitFor()
    await page.screenshot({ path: `artifacts/2027-upgrade/baseline/login-${width}.png`, fullPage: true })
    results.push({ path: '/login', width, role: 'anonymous', errors,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      evidence: 'Local production build; isolated browser; external browser requests blocked; no login attempted.' })
    await context.close()
  }
} finally {
  await browser.close()
}
writeFileSync('artifacts/2027-upgrade/baseline/public-screenshots.json', JSON.stringify(results, null, 2) + '\n')
console.log(JSON.stringify(results, null, 2))
