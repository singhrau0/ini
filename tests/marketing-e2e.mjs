// End-to-end marketing journey: website → backend (in-memory) → mock Gupshup,
// mock SMTP and mock Cal.com → admin.
// No real messages, emails or bookings are created.
//
//   VITE_LEAD_ENDPOINT=http://localhost:8787/v1/leads VITE_API_BASE=http://localhost:8787 npm run build
//   node tests/marketing-e2e.mjs            (needs Google Chrome; PLAYWRIGHT_CHANNEL to override)
import { createServer } from 'node:http'
import { createServer as createTcp } from 'node:net'
import { createHmac } from 'node:crypto'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const SHOTS = process.env.E2E_SCREENSHOTS || ''

const ADMIN = 'e2e-admin-token-0123456789abcdef0123456789'
const gupshupCalls = []
const mock = createServer((req, res) => {
  let b = ''
  req.on('data', (c) => (b += c))
  req.on('end', () => {
    gupshupCalls.push({ auth: req.headers.authorization, body: Object.fromEntries(new URLSearchParams(b)) })
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ response: { id: `gs-${gupshupCalls.length}`, phone: '919305009726', details: 'Message sent successfully', status: 'success' } }))
  })
}).listen(8790)

// Minimal SMTP server (enough for nodemailer: EHLO, AUTH, MAIL, RCPT, DATA).
const mails = []
const smtp = createTcp((sock) => {
  let buf = '', inData = false, cur = { rcpt: [], data: '' }, authLogin = 0
  const say = (l) => sock.write(l + '\r\n')
  say('220 mock ESMTP')
  sock.on('data', (chunk) => {
    buf += chunk
    let i
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2)
      if (inData) {
        if (line === '.') { inData = false; mails.push(cur); cur = { rcpt: [], data: '' }; say('250 queued') } else cur.data += line + '\n'
        continue
      }
      if (authLogin) { authLogin--; say(authLogin ? '334 UGFzc3dvcmQ6' : '235 ok'); continue }
      const cmd = line.slice(0, 4).toUpperCase()
      if (cmd === 'EHLO' || cmd === 'HELO') sock.write('250-mock\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n')
      else if (line.toUpperCase().startsWith('AUTH PLAIN')) say('235 ok')
      else if (line.toUpperCase().startsWith('AUTH LOGIN')) { authLogin = 2; say('334 VXNlcm5hbWU6') }
      else if (cmd === 'MAIL') say('250 ok')
      else if (cmd === 'RCPT') { cur.rcpt.push(line.replace(/.*<(.*)>.*/, '$1')); say('250 ok') }
      else if (cmd === 'DATA') { inData = true; say('354 go') }
      else if (cmd === 'QUIT') { say('221 bye'); sock.end() }
      else if (cmd === 'RSET' || cmd === 'NOOP') say('250 ok')
      else say('250 ok')
    }
  })
}).listen(2526)

// Mock Cal.com API v2: live slots and bookings.
const calBookings = []
const cal = createServer((req, res) => {
  let b = ''
  req.on('data', (c) => (b += c))
  req.on('end', () => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    if (req.url.startsWith('/v2/slots')) {
      const day = new Date(Date.now() + 2 * 86400e3)
      const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(day)
      return res.end(JSON.stringify({ status: 'success', data: { [d]: [{ start: `${d}T11:00:00.000+05:30` }, { start: `${d}T15:30:00.000+05:30` }] } }))
    }
    const body = JSON.parse(b || '{}')
    calBookings.push({ headers: req.headers, body })
    const uid = `cal-e2e-${calBookings.length}`
    res.end(JSON.stringify({ status: 'success', data: { id: calBookings.length, uid, title: '30 min meeting', status: 'accepted',
      start: body.start, end: new Date(new Date(body.start).getTime() + 30 * 60e3).toISOString(), location: `https://app.cal.com/video/${uid}` } }))
  })
}).listen(8791)

const backend = spawn('node', ['src/dev-server.js'], {
  cwd: ROOT + 'backend',
  env: {
    ...process.env, PORT: '8787', ALLOWED_ORIGINS: 'http://localhost:4173', ADMIN_TOKEN: ADMIN,
    GUPSHUP_ENDPOINT: 'http://localhost:8790/GatewayAPI/rest', GUPSHUP_USER_ID: '2000280333', GUPSHUP_TOKEN: 'mock-token',
    GUPSHUP_WEBHOOK_TOKEN: 'hooktoken-abcdefghijklmnop', WHATSAPP_TEST_MODE: 'true', WHATSAPP_TEST_RECIPIENTS: '919305009726',
    WA_TPL_ENQUIRY_RECEIVED: '111', WA_TPL_ENQUIRY_DETAILED: '555', WA_TPL_MEETING_SCHEDULED: '222', WA_TPL_MEETING_REMINDER: '333', WA_TPL_MEETING_CANCELLED: '444',
    CALCOM_WEBHOOK_SECRET: 'calsecret',
    SMTP_HOST: '127.0.0.1', SMTP_PORT: '2526', SMTP_USER: 'business@inikola.com', SMTP_PASS: 'mock', MAIL_FROM: 'iNikola <business@inikola.com>',
    LEAD_NOTIFY_EMAIL: 'team@inikola.com', CAL_API_BASE: 'http://localhost:8791', CAL_EVENT_TYPE_ID: '7066799',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
})
const backendLog = []
backend.stdout.on('data', (d) => backendLog.push(String(d)))
backend.stderr.on('data', (d) => backendLog.push(String(d)))
const preview = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { cwd: ROOT, stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 3500))

const results = []
const check = (name, ok, extra = '') => { results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`) }

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless: true })
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))

  // 1. Land from a LinkedIn campaign on the contact page.
  await page.route('**/googletagmanager.com/**', (r) => r.fulfill({ status: 200, body: '' }))
  await page.goto('http://localhost:4173/contact?utm_source=linkedin&utm_medium=paid&utm_campaign=private-ai-dec', { waitUntil: 'networkidle' })
  await page.waitForSelector('#ink-consent', { timeout: 5000 })
  check('consent bar shown on first visit', true)
  const consentDefault = await page.evaluate(() => JSON.stringify(window.dataLayer.find((x) => x[0] === 'consent' && x[1] === 'default')?.[2]))
  check('consent mode defaults to denied', consentDefault?.includes('"analytics_storage":"denied"'), consentDefault)
  await page.click('#ink-consent button[data-c="yes"]')
  check('consent bar dismissed after accept', (await page.$('#ink-consent')) === null)

  // 2. Fill the form.
  await page.fill('#lf-name', 'Aman Test')
  await page.fill('#lf-email', 'aman.test@inikola.com')
  await page.fill('#lf-company', 'Inikola QA')
  await page.fill('#lf-role', 'Head of Engineering')
  const agreeBox = page.locator('input[name="agree"]')
  check('single "I agree" box, no separate WhatsApp/marketing boxes',
    (await agreeBox.count()) === 1 && (await page.locator('input[name="whatsapp_consent"], input[name="marketing_consent"]').count()) === 0)
  await page.fill('#lf-phone', '+91 93050 09726')
  await page.selectOption('#lf-size', { index: 3 })
  await page.fill('#lf-message', 'E2E test: we want a private copilot over internal policy documents with audit logging and SSO.')
  await page.waitForTimeout(2600) // human-speed form fill
  await page.click('form button[type="submit"]')
  await page.waitForSelector('text=Please tick "I agree"', { timeout: 5000 })
  check('form blocked until "I agree" is ticked', new URL(page.url()).pathname.startsWith('/contact'), page.url())
  await agreeBox.check()
  await page.click('form button[type="submit"]')
  await page.waitForURL(/\/thank-you\?ref=INK-/, { timeout: 10000 })
  await page.waitForSelector('text=Your reference', { timeout: 10000 })
  const ref = new URL(page.url()).searchParams.get('ref')
  const h1 = await page.textContent('h1')
  check('redirected to thank-you page with reference', /^INK-[A-Z0-9]{6}$/.test(ref) && (await page.textContent('body')).includes(ref), ref)
  check('thank-you page is personalised', h1.includes('Thank you, Aman.'), h1)
  check('thank-you page mentions email + WhatsApp confirmation', (await page.textContent('body')).includes('Confirmation by email and WhatsApp'))
  const robots = await page.getAttribute('meta[name="robots"]', 'content')
  check('thank-you page is noindex', /noindex/.test(robots || ''), robots)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/01-contact-success.png` })

  const dl = await page.evaluate(() => window.dataLayer.filter((x) => x.event).map((x) => x))
  const evNames = dl.map((x) => x.event)
  check('form_start fired', evNames.includes('form_start'))
  check('generate_lead fired exactly once', evNames.filter((e) => e === 'generate_lead').length === 1)
  check('lead_thankyou_view fired once', evNames.filter((e) => e === 'lead_thankyou_view').length === 1)
  const leak = JSON.stringify(dl).match(/aman\.test@inikola\.com|93050|Aman Test/)
  check('no personal data in dataLayer', !leak, leak?.[0] || '')

  // 3. Backend side effects.
  await new Promise((r) => setTimeout(r, 500))
  const ack = gupshupCalls.find((c) => c.body.whatsAppTemplateId === '555')
  check('WhatsApp acknowledgement sent via Gateway API (personalised template)', Boolean(ack) && ack.body.var1 === 'Aman' && ack.body.var3 === ref,
    ack ? `to=${ack.body.send_to} var1=${ack.body.var1} var2=${ack.body.var2} var3=${ack.body.var3}` : '')
  check('Gateway API auth header is bearer', ack?.auth === 'Bearer mock-token')
  check('Gateway API params', ack?.body.method === 'SendMessage' && ack?.body.isTemplate === 'true' && ack?.body.userid === '2000280333')
  const leadMail = mails.find((m) => m.rcpt.includes('aman.test@inikola.com'))
  const teamMail = mails.find((m) => m.rcpt.includes('team@inikola.com'))
  check('auto-reply email sent to the lead by the server', Boolean(leadMail) && leadMail.data.includes(ref), leadMail ? 'subject ok' : `got ${mails.length} mails`)
  check('new-lead alert email sent to the team', Boolean(teamMail) && /Reply-To: aman\.test@inikola\.com/i.test(teamMail.data))

  // 4. Booking webhook from Cal.com (signed) for this visitor.
  const start = new Date(Date.now() + 3 * 86400e3).toISOString()
  const body = JSON.stringify({ triggerEvent: 'BOOKING_CREATED', createdAt: new Date().toISOString(), payload: {
    uid: 'e2e-booking-1', title: '30 min', startTime: start, endTime: start,
    attendees: [{ name: 'Aman Test', email: 'aman.test@inikola.com' }], metadata: { videoCallUrl: 'https://meet.google.com/e2e-test-abc', leadRef: ref } } })
  const sig = createHmac('sha256', 'calsecret').update(body).digest('hex')
  const wh = await fetch('http://localhost:8787/v1/webhooks/calcom', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cal-signature-256': sig }, body })
  const whBody = await wh.json()
  check('signed Cal.com webhook accepted and linked to lead', wh.status === 200 && whBody.leadId === ref, JSON.stringify(whBody))
  const bad = await fetch('http://localhost:8787/v1/webhooks/calcom', { method: 'POST', headers: { 'x-cal-signature-256': 'forged' }, body })
  check('forged webhook rejected', bad.status === 401)
  const conf = gupshupCalls.find((c) => c.body.whatsAppTemplateId === '222')
  check('booking confirmation WhatsApp sent', Boolean(conf), conf ? `var2=${conf.body.var2} var3=${conf.body.var3}` : '')

  // 5. Inbound WhatsApp STOP (Meta v3 format).
  const inbound = { entry: [{ changes: [{ value: { contacts: [{ wa_id: '919305009726', profile: { name: 'Aman' } }],
    messages: [{ from: '919305009726', id: 'wamid.e2e1', timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: 'STOP' } }] } }] }] }
  const ib = await fetch('http://localhost:8787/v1/webhooks/gupshup/hooktoken-abcdefghijklmnop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inbound) })
  check('inbound STOP processed', (await ib.json()).results?.[0]?.action === 'opt_out')

  // 6. Admin dashboard.
  const admin = await ctx.newPage()
  admin.on('pageerror', (e) => errors.push(`admin: ${e.message}`))
  await admin.goto('http://localhost:4173/admin/index.html', { waitUntil: 'networkidle' })
  await admin.fill('#token', ADMIN)
  await admin.click('#loginForm button')
  await admin.waitForSelector(`tr[data-id="${ref}"]`, { timeout: 8000 })
  check('admin lists the lead', true)
  const cards = await admin.textContent('#cards')
  check('admin metrics show lead + meeting', /Leads\s*1/.test(cards) && /Meetings booked\s*1/.test(cards), cards.replace(/\s+/g, ' ').slice(0, 120))
  const chan = await admin.textContent('#channels')
  check('channel attributed to linkedin_ads', chan.includes('linkedin_ads'))
  await admin.click(`tr[data-id="${ref}"]`)
  await admin.waitForSelector('#drawer.open .tl')
  const tl = await admin.textContent('#drawer')
  check('timeline shows form, WhatsApp, meeting, opt-out', ['form_submitted', 'whatsapp_sent', 'meeting_scheduled', 'whatsapp_inbound_opt_out'].every((t) => tl.includes(t)))
  check('opt-out visible on lead', tl.includes('opted out'))
  if (SHOTS) await admin.screenshot({ path: `${SHOTS}/02-admin.png` })
  await admin.click('#close')
  if (SHOTS) await admin.screenshot({ path: `${SHOTS}/03-admin-overview.png`, fullPage: true })

  // 7. Booking page renders and campaign pages load without errors.
  await page.goto('http://localhost:4173/book', { waitUntil: 'domcontentloaded' })
  check('book page renders', (await page.textContent('h1'))?.length > 0)
  for (const p of ['/lp/generic/index.html', '/lp/security-focus/index.html', '/privacy']) {
    await page.goto('http://localhost:4173' + p, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(400)
  }
  const privacy = await page.textContent('body')
  check('privacy policy covers WhatsApp + STOP + subprocessors', /Reply STOP/.test(privacy) && /Gupshup/.test(privacy) && /Cal\.com/.test(privacy))

  // 8. Landing page: live slots from Cal.com, slot booked instantly.
  const lp = await ctx.newPage()
  lp.on('pageerror', (e) => errors.push(`lp: ${e.message}`))
  await lp.route('**/googletagmanager.com/**', (r) => r.fulfill({ status: 200, body: '' }))
  await lp.goto('http://localhost:4173/lp/generic/index.html?ag=agents&utm_source=google&utm_medium=cpc&utm_campaign=lp-e2e', { waitUntil: 'networkidle' })
  await lp.locator('.nav a[href="#book"]').click()
  await lp.locator('#needs button').first().click()
  await lp.locator('#f-problem').fill('We need to automate our customer support workflow with agents.')
  await lp.locator('#bkNext').click()
  for (const [id, value] of Object.entries({ name: 'Priya Lp', email: 'priya.lp@inikola.com', phone: '9305009726', company: 'LP QA' })) await lp.locator(`#f-${id}`).fill(value)
  await lp.locator('#f-role').selectOption({ index: 1 })
  await lp.locator('#f-size').selectOption({ index: 1 })
  await lp.locator('#f-industry-q').fill('Banking')
  await lp.locator('#indList .opt').first().click()
  await lp.locator('#f-agree').check()
  await lp.locator('#bkNext').click()
  await lp.locator('[data-name="start"] button').first().click()
  await lp.locator('[data-name="budget"] button').first().click()
  await lp.locator('#bkNext').click()
  const note = await lp.textContent('#slotNote')
  check('landing page shows live calendar slots', /free in our calendar/.test(note) && (await lp.locator('#days button').count()) === 1, note)
  await lp.locator('#days button').first().click()
  const times = await lp.locator('#slots button').allTextContents()
  check('only free times offered', times.join(',') === '11:00 am,3:30 pm', times.join(','))
  await lp.locator('#slots button').nth(1).click()
  await lp.waitForTimeout(2600) // human-speed fill; faster submits are treated as bots
  await lp.locator('#submitBtn').click()
  await lp.waitForURL('**/lp/thank-you/index.html?v=*', { timeout: 15000 })
  await lp.locator('#slotValue').waitFor()
  const booked = calBookings[0]
  const expectedDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() + 2 * 86400e3))
  check('Cal.com booking created for the chosen slot', booked && booked.body.start === new Date(`${expectedDate}T15:30:00+05:30`).toISOString()
    && booked.body.eventTypeId === 7066799 && booked.body.attendee.email === 'priya.lp@inikola.com' && booked.headers['cal-api-version'] === '2026-02-25', booked?.body.start)
  const tyText = await lp.textContent('body')
  check('thank-you shows the meeting as booked', /Meeting confirmed/.test(tyText) && /booked/.test(await lp.textContent('h1')) && /3:30 pm IST/.test(await lp.textContent('#slotValue')), (await lp.textContent('#slotValue')))
  check('thank-you shows reference', /Your reference: INK-[A-Z0-9]{6}/.test(tyText))
  await new Promise((r) => setTimeout(r, 400))
  const confLp = gupshupCalls.find((c) => c.body.whatsAppTemplateId === '222' && /3:30 pm/.test(c.body.var2 || ''))
  check('WhatsApp meeting confirmation with time + join link', Boolean(confLp) && confLp.body.var3 === 'https://app.cal.com/video/cal-e2e-1', confLp ? `var2=${confLp.body.var2}` : '')
  const lpMail = mails.find((m) => m.rcpt.includes('priya.lp@inikola.com'))
  check('lead email says the meeting is confirmed', Boolean(lpMail) && /meeting is confirmed/i.test(lpMail.data))
  const lpEvents = await lp.evaluate(() => window.dataLayer.map((x) => x.event).filter(Boolean))
  check('lead_confirmed tracked on LP thank-you', lpEvents.includes('lead_confirmed'))
  if (SHOTS) await lp.screenshot({ path: `${SHOTS}/04-lp-thank-you-booked.png` })

  // 9. Server unreachable: no mail app, clear message, enquiry kept for resend.
  const off = await ctx.newPage()
  off.on('pageerror', (e) => errors.push(`off: ${e.message}`))
  await off.route('**/googletagmanager.com/**', (r) => r.fulfill({ status: 200, body: '' }))
  await off.route('http://localhost:8787/v1/leads', (r) => r.abort())
  const navs = []
  off.on('framenavigated', (f) => navs.push(f.url()))
  await off.goto('http://localhost:4173/contact', { waitUntil: 'networkidle' })
  await off.fill('#lf-name', 'Offline Test')
  await off.fill('#lf-email', 'offline.test@inikola.com')
  await off.fill('#lf-company', 'Inikola QA')
  await off.fill('#lf-role', 'QA')
  await off.selectOption('#lf-size', { index: 2 })
  await off.fill('#lf-message', 'Checking what happens when the server is unreachable.')
  await off.check('input[name="agree"]')
  await off.waitForTimeout(2600)
  await off.click('form button[type="submit"]')
  await off.waitForSelector('[role="alert"]', { timeout: 15000 })
  const alertText = await off.textContent('[role="alert"]')
  check('unreachable server: inline message, no mail app', /could not send this just now/.test(alertText) && !navs.some((u) => u.startsWith('mailto:')), alertText.slice(0, 80))
  const pending = await off.evaluate(() => JSON.parse(localStorage.getItem('inikola.leads') || '[]').length)
  check('enquiry kept on device for automatic resend', pending === 1)
  await off.unroute('http://localhost:8787/v1/leads')
  await off.goto('http://localhost:4173/', { waitUntil: 'networkidle' })
  await off.waitForTimeout(4500)
  const left = await off.evaluate(() => JSON.parse(localStorage.getItem('inikola.leads') || '[]').length)
  const resentMail = mails.find((m) => m.rcpt.includes('offline.test@inikola.com'))
  check('queued enquiry resent on next visit', left === 0 && Boolean(resentMail))
  if (SHOTS) await off.screenshot({ path: `${SHOTS}/05-home.png` })

  check('no page JavaScript errors', errors.length === 0, errors.join(' | ').slice(0, 300))
} finally {
  if (process.env.E2E_DEBUG) console.log(backendLog.join('').split('\n').filter((l) => /calcom|auto_book|error|warn/i.test(l)).slice(-20).join('\n'))
  await browser.close()
  backend.kill(); preview.kill(); mock.close(); smtp.close(); cal.close()
}
console.log(results.join('\n'))
console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`)
const errs = backendLog.join('').split('\n').filter((l) => l.includes('"level":"error"'))
if (errs.length) console.log('backend errors:\n' + errs.join('\n'))
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0)
