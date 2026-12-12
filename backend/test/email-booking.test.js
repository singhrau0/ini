import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { makeApp, makeConfig, fakeMailer, fakeCal, leadBody } from './helpers.js'
import { CalcomClient, localToIso } from '../src/lib/calcom.js'
import { route } from '../src/handler.js'
import { teamAlertEmail } from '../src/lib/emails.js'

const mailCfg = { host: 'smtp.test', port: 465, user: 'u', pass: 'p', from: 'iNikola <business@inikola.com>',
  notifyTo: ['business@inikola.com'], replyTo: '', sendLeadAck: true }
const cfg = (over = {}) => makeConfig({ mail: mailCfg, calcom: { secret: 'calsecret', autoBook: true, eventTypeId: 7066799 }, ...over })

// Clock: 10 Dec 2026 11:30 IST. Slot: Mon 14 Dec 10:30 IST = 05:00Z.
const SLOT = { slot_date: '2026-12-14', slot_time: '10:30' }

test('localToIso converts IST wall time to UTC', () => {
  assert.equal(localToIso('2026-12-14', '10:30', 'Asia/Kolkata'), '2026-12-14T05:00:00.000Z')
  assert.equal(localToIso('2026-12-14', '00:15', 'Asia/Kolkata'), '2026-12-13T18:45:00.000Z')
  assert.equal(localToIso('14/12/2026', '10:30'), '')
  assert.equal(localToIso('2026-12-14', '25:99'), '')
})

test('chosen slot is booked in Cal.com, confirmed on WhatsApp + email, team alerted', async () => {
  const mailer = fakeMailer()
  const calcom = fakeCal()
  const { app, wa, store } = makeApp({ config: cfg(), mailer, calcom })
  const r = await app.submitLead(leadBody(SLOT))
  assert.equal(r.status, 200)
  assert.equal(r.body.meeting.status, 'confirmed')
  assert.match(r.body.meeting.startLocal, /Mon, 14 Dec 2026, 10:30 am IST/)

  assert.equal(calcom.booked.length, 1)
  assert.equal(new Date(calcom.booked[0].startIso).toISOString(), '2026-12-14T05:00:00.000Z')
  assert.equal(calcom.booked[0].email, 'asha@acme.in')
  assert.equal(calcom.booked[0].metadata.leadRef, r.body.ref)
  assert.match(calcom.booked[0].notes, /Phone\/WhatsApp: \+919876543210/)

  // Exactly one WhatsApp on submit: the meeting confirmation with the time.
  assert.equal(wa.sent.length, 1)
  assert.equal(wa.sent[0].templateId, '1002')
  assert.deepEqual(wa.sent[0].vars, ['Asha', 'Mon, 14 Dec 2026, 10:30 am', 'https://app.cal.com/video/bk1'])

  // Reminders 24 h and 1 h before.
  const jobs = await store.dueJobs('2027-01-01T00:00:00Z', 50)
  const reminders = jobs.filter((j) => j.kind === 'meetingReminder').map((j) => j.dueAt).sort()
  assert.deepEqual(reminders, ['2026-12-13T05:00:00.000Z', '2026-12-14T04:00:00.000Z'])
  assert.ok(!jobs.some((j) => j.kind === 'consultationFollowup'), 'no sales follow-up once booked')

  const lead = await store.getLead(r.body.ref)
  assert.equal(lead.status, 'meeting_scheduled')

  const ack = mailer.sent.find((m) => m.to === 'asha@acme.in')
  const alert = mailer.sent.find((m) => m.to === 'business@inikola.com')
  assert.ok(ack && alert, 'both emails sent')
  assert.match(ack.subject, /confirmed: Mon, 14 Dec 2026, 10:30 am IST/)
  assert.match(ack.text, /calendar invitation/)
  assert.match(ack.text, /https:\/\/app\.cal\.com\/video\/bk1/)
  assert.equal(ack.replyTo, 'business@inikola.com')
  assert.match(alert.subject, /New lead INK-.+Asha Rao, Acme.+meeting booked/)
  assert.equal(alert.replyTo, 'asha@acme.in')
  assert.match(alert.text, /booked automatically/)
})

test('Cal.com webhook for our own booking does not duplicate messages', async () => {
  const { app, wa } = makeApp({ config: cfg(), mailer: fakeMailer(), calcom: fakeCal() })
  const r = await app.submitLead(leadBody(SLOT))
  const payload = { triggerEvent: 'BOOKING_CREATED', payload: { uid: 'bk1', startTime: '2026-12-14T05:00:00Z', endTime: '2026-12-14T05:30:00Z',
    attendees: [{ name: 'Asha Rao', email: 'asha@acme.in' }], metadata: { leadRef: r.body.ref } } }
  const raw = JSON.stringify(payload)
  const sig = createHmac('sha256', 'calsecret').update(raw).digest('hex')
  const res = await route(app, { rawPath: '/v1/webhooks/calcom', requestContext: { http: { method: 'POST' } }, headers: { 'x-cal-signature-256': sig }, body: raw })
  assert.equal(res.statusCode, 200)
  assert.equal(JSON.parse(res.body).duplicate, true)
  assert.equal(wa.sent.length, 1)
})

test('taken slot: lead still captured, gets receipt + booking link, team told', async () => {
  const mailer = fakeMailer()
  const calcom = fakeCal({ taken: new Set(['2026-12-14T05:00:00.000Z']) })
  const { app, wa } = makeApp({ config: cfg(), mailer, calcom })
  const r = await app.submitLead(leadBody(SLOT))
  assert.equal(r.status, 200)
  assert.equal(r.body.meeting.status, 'unavailable')
  assert.equal(r.body.meeting.bookingUrl, 'https://cal.com/amaninikola/30min')
  assert.equal(wa.sent.length, 1)
  assert.equal(wa.sent[0].templateId, '1001') // enquiry receipt
  const ack = mailer.sent.find((m) => m.to === 'asha@acme.in')
  assert.match(ack.text, /booked by someone else/)
  assert.match(ack.text, /cal\.com\/amaninikola\/30min/)
  const alert = mailer.sent.find((m) => m.to === 'business@inikola.com')
  assert.match(alert.text, /not available, lead was sent the booking link/)
})

test('"call me" or no slot: nothing booked, generic receipt', async () => {
  const mailer = fakeMailer()
  const calcom = fakeCal()
  const { app } = makeApp({ config: cfg(), mailer, calcom })
  const r = await app.submitLead(leadBody({ ...SLOT, call_me: 'yes' }))
  assert.equal(calcom.booked.length, 0)
  assert.equal(r.body.meeting, undefined)
  assert.match(mailer.sent.find((m) => m.to === 'asha@acme.in').text, /engineer will review/)
})

test('slot in the past or too soon is not booked', async () => {
  const calcom = fakeCal()
  const { app } = makeApp({ config: cfg(), mailer: fakeMailer(), calcom })
  const r = await app.submitLead(leadBody({ slot_date: '2026-12-10', slot_time: '11:45' }))
  assert.equal(calcom.booked.length, 0)
  assert.equal(r.body.meeting.status, 'unavailable')
})

test('email failure is retried later and sent only once', async () => {
  const mailer = fakeMailer({ failTimes: 2 })
  const { app, clock } = makeApp({ config: cfg(), mailer, calcom: fakeCal() })
  const r = await app.submitLead(leadBody())
  assert.equal(r.status, 200, 'lead accepted even when SMTP is down')
  assert.equal(mailer.sent.length, 0)
  clock.advance(3 * 60e3)
  await app.processDueJobs()
  clock.advance(3 * 60e3)
  await app.processDueJobs()
  assert.equal(mailer.sent.length, 2)
  clock.advance(60 * 60e3)
  await app.processDueJobs()
  assert.equal(mailer.sent.length, 2)
})

test('email is skipped (not crashed) when SMTP is not configured', async () => {
  const { app } = makeApp({ config: cfg(), mailer: { configured: false, send: async () => { throw new Error('nope') } } })
  const r = await app.submitLead(leadBody())
  assert.equal(r.status, 200)
})

test('team alert escapes visitor input', () => {
  const e = teamAlertEmail({ lead: { id: 'INK-AAAAAA', name: '<img src=x onerror=alert(1)>', email: 'a@b.co', lastMessage: '<script>x</script>' }, timeZone: 'Asia/Kolkata', siteUrl: 'https://inikola.com' })
  assert.ok(!e.html.includes('<script>'))
  assert.ok(!e.html.includes('<img'))
})

test('CalcomClient: slots parsed to IST, near slots dropped; booking success and conflict', async () => {
  const calls = []
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts })
    if (url.includes('/v2/slots')) {
      return { ok: true, json: async () => ({ status: 'success', data: {
        '2026-12-10': [{ start: '2026-12-10T12:00:00.000+05:30' }, { start: '2026-12-10T15:00:00.000+05:30' }],
        '2026-12-11': [{ start: '2026-12-11T09:30:00.000+05:30' }],
      } }) }
    }
    const body = JSON.parse(opts.body)
    if (body.start === '2026-12-11T04:00:00.000Z') {
      return { ok: true, status: 201, json: async () => ({ status: 'success', data: { uid: 'u1', start: body.start, end: '2026-12-11T04:30:00.000Z', location: 'https://app.cal.com/video/u1', title: 'T' } }) }
    }
    return { ok: false, status: 400, json: async () => ({ status: 'error', error: { message: 'no_available_users_found_error' } }) }
  }
  const c = new CalcomClient({ eventTypeId: 7066799, fetchImpl })
  const s = await c.listSlots({ now: new Date('2026-12-10T06:00:00Z') }) // 11:30 IST
  assert.deepEqual(s.days, [{ date: '2026-12-10', times: ['15:00'] }, { date: '2026-12-11', times: ['09:30'] }])
  assert.match(calls[0].url, /eventTypeId=7066799&start=2026-12-10&end=2026-12-24&timeZone=Asia%2FKolkata/)
  assert.equal(calls[0].opts.headers['cal-api-version'], '2024-09-04')
  assert.equal(calls[0].opts.headers.authorization, undefined)

  const ok = await c.book({ startIso: '2026-12-11T04:00:00Z', name: 'A', email: 'a@b.co', metadata: { leadRef: 'INK-X', empty: '' } })
  assert.equal(ok.ok, true)
  assert.equal(ok.booking.joinUrl, 'https://app.cal.com/video/u1')
  const sentBody = JSON.parse(calls[1].opts.body)
  assert.equal(calls[1].opts.headers['cal-api-version'], '2026-02-25')
  assert.deepEqual(sentBody.attendee, { name: 'A', email: 'a@b.co', timeZone: 'Asia/Kolkata', language: 'en' })
  assert.deepEqual(sentBody.metadata, { leadRef: 'INK-X' })

  const bad = await c.book({ startIso: '2026-12-11T05:00:00Z', name: 'A', email: 'a@b.co' })
  assert.deepEqual([bad.ok, bad.reason], [false, 'unavailable'])
})

test('GET /v1/slots and health report features', async () => {
  const { app } = makeApp({ config: cfg(), mailer: fakeMailer(), calcom: fakeCal() })
  const ev = (p) => ({ rawPath: p, requestContext: { http: { method: 'GET' } }, headers: { origin: 'https://inikola.com' } })
  const s = await route(app, ev('/v1/slots'))
  assert.equal(s.statusCode, 200)
  assert.equal(s.headers['Access-Control-Allow-Origin'], 'https://inikola.com')
  assert.deepEqual(JSON.parse(s.body).days[0].times, ['10:00', '10:30'])
  const h = JSON.parse((await route(app, ev('/v1/health'))).body)
  assert.deepEqual(h.features, { whatsapp: true, whatsappProvider: 'gupshup', whatsappTestMode: false, email: true, teamAlerts: true, autoBooking: true })
})

test('approved WhatsApp template IDs are built in; env can override or switch off', async () => {
  const { loadConfig } = await import('../src/config.js')
  const keep = { ...process.env }
  try {
    process.env.WA_TPL_ENQUIRY_DETAILED = ''
    process.env.WA_TPL_MEETING_SCHEDULED = '999'
    process.env.WA_TPL_CONSULTATION_FOLLOWUP = 'off'
    const t = loadConfig().gupshup.templates
    assert.equal(t.enquiryReceivedDetailed, '1152193530922447')
    assert.equal(t.enquiryReceived, '2337772063731858')
    assert.equal(t.meetingReminder, '2039553063360361')
    assert.equal(t.meetingCancelled, '992315463636693')
    assert.equal(t.meetingScheduled, '999')
    assert.equal(t.consultationFollowup, '')
  } finally {
    process.env = keep
  }
})

test('emails read as company correspondence: branded header, signature, footer, no images', async () => {
  const { leadAckEmail } = await import('../src/lib/emails.js')
  const e = leadAckEmail({ lead: { id: 'INK-ABC123' }, first: 'Asha', topic: 'AI agents', meeting: { startTime: '2026-12-14T05:00:00Z', joinUrl: 'https://app.cal.com/video/x' },
    bookingUrl: 'https://cal.com/amaninikola/30min', timeZone: 'Asia/Kolkata', siteUrl: 'https://inikola.com' })
  assert.match(e.html, /Inikola \(OPC\) Private Limited/)
  assert.match(e.html, /Team iNikola/)
  assert.match(e.html, /Dear Asha,/)
  assert.ok(!/<img/i.test(e.html), 'no images')
  assert.match(e.text, /Date and time: Mon, 14 Dec 2026, 10:30 am IST/)
  assert.match(e.text, /Inikola \(OPC\) Private Limited/)
})

test('approved WhatsApp template IDs are built in; env can override or switch off', async () => {
  const { loadConfig } = await import('../src/config.js')
  const keep = { ...process.env }
  try {
    process.env.WA_TPL_ENQUIRY_DETAILED = ''
    process.env.WA_TPL_MEETING_SCHEDULED = '999'
    process.env.WA_TPL_CONSULTATION_FOLLOWUP = 'off'
    const t = loadConfig().gupshup.templates
    assert.equal(t.enquiryReceivedDetailed, '1152193530922447')
    assert.equal(t.enquiryReceived, '2337772063731858')
    assert.equal(t.meetingReminder, '2039553063360361')
    assert.equal(t.meetingCancelled, '992315463636693')
    assert.equal(t.meetingScheduled, '999')
    assert.equal(t.consultationFollowup, '')
  } finally {
    process.env = keep
  }
})

test('emails read as company correspondence: branded header, signature, footer, no images', async () => {
  const { leadAckEmail } = await import('../src/lib/emails.js')
  const e = leadAckEmail({ lead: { id: 'INK-ABC123' }, first: 'Asha', topic: 'AI agents', meeting: { startTime: '2026-12-14T05:00:00Z', joinUrl: 'https://app.cal.com/video/x' },
    bookingUrl: 'https://cal.com/amaninikola/30min', timeZone: 'Asia/Kolkata', siteUrl: 'https://inikola.com' })
  assert.match(e.html, /Inikola \(OPC\) Private Limited/)
  assert.match(e.html, /Team iNikola/)
  assert.match(e.html, /Dear Asha,/)
  assert.ok(!/<img/i.test(e.html), 'no images')
  assert.match(e.text, /Date and time: Mon, 14 Dec 2026, 10:30 am IST/)
  assert.match(e.text, /Inikola \(OPC\) Private Limited/)
})

test('GET /v1/health?check=email logs in without sending and masks addresses', async () => {
  const mailer = { configured: true, verify: async () => ({ ok: false, code: 535, error: '535 5.7.8 Username and Password not accepted' }) }
  const { app } = makeApp({ config: cfg(), mailer, calcom: fakeCal() })
  const r = await route(app, { rawPath: '/v1/health', queryStringParameters: { check: 'email' }, requestContext: { http: { method: 'GET' } }, headers: {} })
  const b = JSON.parse(r.body).email
  assert.equal(b.ok, false)
  assert.equal(b.code, 535)
  assert.equal(b.host, 'smtp.test')
  assert.equal(b.user, 'u')
  assert.deepEqual(b.notify, ['b***@inikola.com'])
  assert.ok(!r.body.includes('"p"'), 'no password in output')
})
