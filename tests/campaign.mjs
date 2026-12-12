// Run with Playwright installed: node tests/campaign.mjs
// Dev server: VITE_LEAD_ENDPOINT=http://localhost:3000/__test-leads npm run dev
// Production preview: npm run build && npm run preview
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" })
try {
 for (const variant of ['generic', 'security-focus']) {
  for (const mobile of [false, true]) {
   const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
   const errors = []; page.on('pageerror', e => errors.push(e.message))
   await page.route('https://www.googletagmanager.com/**', r => r.fulfill({ body: '' }))
   let payload, rejectLead = !mobile
   await page.route('http://localhost:3000/__test-leads', async r => {
    payload = r.request().postDataJSON()
    await r.fulfill({ json: { ok: !rejectLead }, headers: { 'Access-Control-Allow-Origin': '*' } })
   })
   await page.goto(`http://127.0.0.1:3000/lp/${variant}/?ag=agents&utm_campaign=qa&utm_content=header&gclid=test-click`)
   assert.match(await page.locator('#headline').innerText(), /agent/i)
   assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex')
   if (mobile) {
    await page.locator('#menuToggle').click()
    await page.locator('#mobileMenu a[href="#book"]').click()
   } else await page.locator('.nav a[href="#book"]').click()
   await page.locator('#bkNext').click()
   assert.equal(await page.locator('#bkStepLabel').innerText(), 'STEP 1 OF 4')
   await page.locator('#f-problem').fill('We need to automate our customer support workflow.')
   await page.locator('#bkNext').click()
   for (const [id,value] of Object.entries({name:'Test Person',email:'qa@example.com',phone:'9999999999',company:'Test Company'})) await page.locator(`#f-${id}`).fill(value)
   await page.locator('#f-role').selectOption({ index: 1 })
   await page.locator('#f-size').selectOption({ index: 1 })
   await page.locator('#f-industry-q').fill('Banking')
   await page.locator('#indList .opt').first().click()
   await page.locator('#bkNext').click()
   assert.equal(await page.locator('#f-agree').isVisible(), true, '"I agree" is required before step 3')
   assert.equal(await page.locator('.agree-field').getAttribute('data-invalid'), 'true')
   await page.locator('#f-agree').check()
   await page.locator('#bkNext').click()
   await page.locator('[data-name="start"] button').first().click()
   await page.locator('[data-name="budget"] button').first().click()
   await page.locator('#bkNext').click()
   if (mobile) await page.locator('#f-callme').check()
   else {
    await page.locator('#days button').last().click()
    await page.locator('#slots button:not([disabled])').first().click()
   }
   const beforeSubmit = await page.evaluate(() => window.dataLayer)
   assert(beforeSubmit.some(e => e.event === 'cta_click' && e.placement === 'header'))
   assert.equal(await page.locator('#f-agree').isChecked(), true)
   await page.locator('#submitBtn').click()
   if (!mobile) {
    await page.locator('#deliveryStatus').filter({ hasText: 'could not send this just now' }).waitFor()
    assert.equal(await page.evaluate(() => window.dataLayer.filter(e => e.event === 'generate_lead').length), 0)
    rejectLead = false
    await page.locator('#submitBtn').click()
   }
   await page.waitForURL('**/lp/thank-you/index.html?v=*')
   await page.locator('#greet').filter({ hasText: 'Thank you, Test.' }).waitFor()
   assert.equal(payload.source, `lp-${variant}`)
   assert.equal(payload.utm_content, 'header')
   assert.equal(payload.gclid, 'test-click')
   assert.match(payload.message, /customer support/)
   const events = await page.evaluate(() => window.dataLayer)
   assert.equal(events.filter(e => e.event === 'lead_confirmed').length, 1)
   assert.equal(events.find(e => e.event === 'lead_confirmed').landing_variant, variant)
   if (!mobile) assert.match(await page.locator('#slotValue').innerText(), /IST/)
   else assert.match(await page.locator('#slotValue').innerText(), /find a time/)
   assert(!JSON.stringify(events).includes('qa@example.com'))
   await page.locator('[data-ty=brochure]').evaluate(a => a.addEventListener('click', e => e.preventDefault()))
   await page.locator('[data-ty=brochure]').click()
   assert.equal(await page.evaluate(() => window.dataLayer.filter(e => e.event === 'thankyou_click').length), 1)
   await page.reload()
   await page.locator('#greet').waitFor()
   assert.equal(await page.evaluate(() => window.dataLayer.filter(e => e.event === 'lead_confirmed').length), 0)
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
   await page.screenshot({ path: `/tmp/lp-${variant}-${mobile ? 'mobile' : 'desktop'}.png` })
   assert.deepEqual(errors, [])
   console.log(`PASS ${variant} ${mobile ? 'mobile' : 'desktop'}: validation, submission, attribution, tracking, layout`)
   // Built output must serve the actual landing page on a direct load/reload.
   await page.goto(`http://127.0.0.1:4173/lp/${variant}/?ag=chatbot`)
   await page.reload()
   assert.match(await page.locator('#headline').innerText(), /chatbot/i)
   assert.equal(await page.locator('script[src*="gtm.js"]').count(), 1)
   assert.deepEqual(errors, [])
   await page.close()
  }
 }
 const direct = await browser.newPage()
 await direct.route('https://www.googletagmanager.com/**', r => r.fulfill({ body: '' }))
 await direct.goto('http://127.0.0.1:4173/lp/thank-you/index.html')
 await direct.locator('h1').filter({ hasText: 'Let’s find a time' }).waitFor()
 assert.equal(await direct.evaluate(() => window.dataLayer.filter(e => e.event === 'lead_confirmed').length), 0)
 await direct.close()
 const sitemap = await readFile('dist/sitemap.xml', 'utf8')
 assert(!sitemap.includes('/lp/'))
 const home = await readFile('dist/index.html', 'utf8')
 assert(!home.includes('/lp/generic') && !home.includes('/lp/security-focus'))
 console.log('PASS production direct loads, tracking headers, sitemap and public navigation isolation')
} finally { await browser.close() }
