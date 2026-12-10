// End-to-end marketing journey: website → backend (in-memory) → mock Gupshup → admin.
// No real messages are sent and no real enquiries are created.
//
//   VITE_LEAD_ENDPOINT=http://localhost:8787/v1/leads VITE_API_BASE=http://localhost:8787 npm run build
//   node tests/marketing-e2e.mjs            (needs Google Chrome; PLAYWRIGHT_CHANNEL to override)
import { createServer } from 'node:http'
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

const backend = spawn('node', ['src/dev-server.js'], {
  cwd: ROOT + 'backend',
  env: {
    ...process.env, PORT: '8787', ALLOWED_ORIGINS: 'http://localhost:4173', ADMIN_TOKEN: ADMIN,
    GUPSHUP_ENDPOINT: 'http://localhost:8790/GatewayAPI/rest', GUPSHUP_USER_ID: '2000280333', GUPSHUP_TOKEN: 'mock-token',
    GUPSHUP_WEBHOOK_TOKEN: 'hooktoken-abcdefghijklmnop', WHATSAPP_TEST_MODE: 'true', WHATSAPP_TEST_RECIPIENTS: '919305009726',
    WA_TPL_ENQUIRY_RECEIVED: '111', WA_TPL_MEETING_SCHEDULED: '222', WA_TPL_MEETING_REMINDER: '333', WA_TPL_MEETING_CANCELLED: '444',
    CALCOM_WEBHOOK_SECRET: 'calsecret',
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
  const waBox = page.locator('input[name="whatsapp_consent"]')
  check('WhatsApp consent disabled until phone entered', await waBox.isDisabled())
  await page.fill('#lf-phone', '+91 93050 09726')
  await page.selectOption('#lf-size', { index: 3 })
  await page.fill('#lf-message', 'E2E test: we want a private copilot over internal policy documents with audit logging and SSO.')
  await page.waitForTimeout(2600) // human-speed form fill
  check('WhatsApp consent enabled after phone', await waBox.isEnabled())
  await waBox.check()
  await page.click('form button[type="submit"]')
  await page.waitForURL(/\/thank-you\?ref=INK-/, { timeout: 10000 })
  await page.waitForSelector('text=Your reference', { timeout: 10000 })
  const ref = new URL(page.url()).searchParams.get('ref')
  const h1 = await page.textContent('h1')
  check('redirected to thank-you page with reference', /^INK-[A-Z0-9]{6}$/.test(ref) && (await page.textContent('body')).includes(ref), ref)
  check('thank-you page is personalised', h1.includes('Thank you, Aman.'), h1)
  check('thank-you page mentions WhatsApp confirmation', (await page.textContent('body')).includes('A WhatsApp confirmation is on its way'))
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
  const ack = gupshupCalls.find((c) => c.body.whatsAppTemplateId === '111')
  check('WhatsApp acknowledgement sent via Gateway API', Boolean(ack), ack ? `to=${ack.body.send_to} var1=${ack.body.var1} var2=${ack.body.var2}` : '')
  check('Gateway API auth header is bearer', ack?.auth === 'Bearer mock-token')
  check('Gateway API params', ack?.body.method === 'SendMessage' && ack?.body.isTemplate === 'true' && ack?.body.userid === '2000280333')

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
  check('no page JavaScript errors', errors.length === 0, errors.join(' | ').slice(0, 300))
} finally {
  await browser.close()
  backend.kill(); preview.kill(); mock.close()
}
console.log(results.join('\n'))
console.log(`\n${results.filter((r) => r.startsWith('PASS')).length}/${results.length} passed`)
const errs = backendLog.join('').split('\n').filter((l) => l.includes('"level":"error"'))
if (errs.length) console.log('backend errors:\n' + errs.join('\n'))
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0)
