import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const origin = process.env.TEST_ORIGIN || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless: true })
try {
 for (const variant of ['generic', 'security-focus', 'thank-you']) {
  for (const suffix of ['', '/']) {
   const page = await browser.newPage()
   const errors = []
   page.on('pageerror', error => errors.push(error.message))
   if (!process.env.TEST_ORIGIN) {
    // Reproduce CloudFront's S3 REST-origin fallback, which Vite preview
    // otherwise hides by automatically serving directory index documents.
    const shell = await readFile('dist/index.html', 'utf8')
    await page.route(`${origin}/lp/${variant}${suffix}?*`, route => route.fulfill({ contentType: 'text/html', body: shell }))
   }
   await page.goto(`${origin}/lp/${variant}${suffix}?ag=agents&utm_campaign=routing-check#top`)
   await page.waitForURL(`**/lp/${variant}/index.html?ag=agents&utm_campaign=routing-check#top`)
   if (variant === 'thank-you') {
    await page.locator('#scheduleLink').waitFor()
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow')
    assert.deepEqual(errors, [])
    console.log(`PASS ${origin}/lp/${variant}${suffix}: receipt fallback routing`)
    await page.close()
    continue
   }
   await page.locator('#headline').waitFor()
   assert.match(await page.locator('#headline').innerText(), /agent/i)
   await page.locator('.nav a[href="#book"]').click()
   await page.locator('#bkOverlay').waitFor({ state: 'visible' })
   assert.equal(await page.locator('#h-uc').inputValue(), 'routing-check')
   assert.deepEqual(errors, [])
   console.log(`PASS ${origin}/lp/${variant}${suffix}: correct page, attribution, booking modal`)
   await page.close()
  }
 }
} finally { await browser.close() }
