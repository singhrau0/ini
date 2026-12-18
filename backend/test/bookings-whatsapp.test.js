import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { verifyCalcom, normalizeCalcom, verifyCalendly, normalizeCalendly } from '../src/lib/booking-providers.js'
import { parseWhatsappWebhook } from '../src/lib/whatsapp-webhook.js'
import { route } from '../src/handler.js'
import { makeApp, leadBody } from './helpers.js'

const calBody = (trigger, over = {}) => ({
  triggerEvent: trigger, createdAt: new Date().toISOString(),
  payload: {
    uid: 'bk1', title: '30 min', startTime: '2026-12-12T09:00:00.000Z', endTime: '2026-12-12T09:30:00.000Z',
    attendees: [{ name: 'Asha Rao', email: 'asha@acme.in' }],
    responses: { attendeePhoneNumber: { value: '+919876543210' } },
    metadata: { videoCallUrl: 'https://meet.google.com/abc-defg-hij' }, ...over,
  },
})

const sign = (secret, raw) => createHmac('sha256', secret).update(raw).digest('hex')
const httpEvent = (path, body, headers = {}, method = 'POST') => ({
  rawPath: path, body: typeof body === 'string' ? body : JSON.stringify(body), headers,
  requestContext: { http: { method, sourceIp: '10.0.0.1' } },
})

test('Cal.com signature verification', () => {
  const raw = JSON.stringify(calBody('BOOKING_CREATED'))
  assert.ok(verifyCalcom(raw, { 'X-Cal-Signature-256': sign('calsecret', raw) }, 'calsecret'))
  assert.ok(!verifyCalcom(raw, { 'x-cal-signature-256': sign('wrong', raw) }, 'calsecret'))
  assert.ok(!verifyCalcom(raw, { 'x-cal-signature-256': 'no-secret-provided' }, 'calsecret'))
  assert.ok(!verifyCalcom(raw, {}, ''))
})

test('Calendly signature verification incl. replay window', () => {
  const raw = '{"event":"invitee.created"}'
  const t = Math.floor(Date.now() / 1000)
  const h = `t=${t},v1=${sign('k', `${t}.${raw}`)}`
  assert.ok(verifyCalendly(raw, { 'Calendly-Webhook-Signature': h }, 'k'))
  assert.ok(!verifyCalendly(raw, { 'calendly-webhook-signature': h }, 'other'))
  const old = t - 3600
  assert.ok(!verifyCalendly(raw, { 'calendly-webhook-signature': `t=${old},v1=${sign('k', `${old}.${raw}`)}` }, 'k'))
})

test('Calendly normalisation, reschedule pair', () => {
  const created = normalizeCalendly({ event: 'invitee.created', created_at: 'x', payload: {
    uri: 'inv2', email: 'A@B.com', name: 'A', old_invitee: 'inv1', tracking: { utm_source: 'linkedin' },
    scheduled_event: { start_time: '2026-12-12T09:00:00Z', location: { join_url: 'https://zoom.us/j/1' } } } })
  assert.equal(created.action, 'rescheduled')
  assert.equal(created.previousUid, 'inv1')
  assert.equal(created.invitee.email, 'a@b.com')
  assert.equal(created.joinUrl, 'https://zoom.us/j/1')
  const canceled = normalizeCalendly({ event: 'invitee.canceled', payload: { uri: 'inv1', rescheduled: true } })
  assert.equal(canceled.action, 'ignored')
})

test('booking → lead linked, confirmation sent, reminders scheduled; reschedule and cancel behave', async () => {
  const { app, store, wa, clock } = makeApp()
  const sub = await app.submitLead(leadBody(), { ip: '1.2.3.4' })
  wa.sent.length = 0

  const created = await app.handleBooking(normalizeCalcom(calBody('BOOKING_CREATED')))
  assert.equal(created.leadId, sub.body.ref, 'matched by email')
  assert.equal(wa.sent.length, 1)
  assert.equal(wa.sent[0].templateId, '1002')
  assert.match(wa.sent[0].vars[1], /12 Dec 2026/)
  assert.equal(wa.sent[0].vars[2], 'https://meet.google.com/abc-defg-hij')
  let lead = await store.getLead(sub.body.ref)
  assert.equal(lead.status, 'meeting_scheduled')
  const reminders = [...store.jobs.values()].filter((j) => j.kind === 'meetingReminder')
  assert.equal(reminders.length, 2)

  // Duplicate delivery of the same webhook does nothing.
  const dup = await app.handleBooking(normalizeCalcom(calBody('BOOKING_CREATED')))
  assert.equal(dup.duplicate, true)

  // Reschedule: new uid, old reminders become stale.
  const body = calBody('BOOKING_RESCHEDULED', { uid: 'bk2', rescheduleUid: 'bk1', startTime: '2026-12-13T10:00:00.000Z' })
  await app.handleBooking(normalizeCalcom(body))
  assert.equal((await store.getMeeting('bk1')).status, 'rescheduled')
  clock.advance(2 * 86400e3 + 3 * 3600e3 - 3600e3) // to 2026-12-12 08:00Z: both old reminders due
  const results = await app.processDueJobs()
  assert.ok(results.some((r) => r.skipped === 'stale_reminder'))
  assert.equal(wa.sent.filter((s) => s.templateId === '1003').length, 0)

  // Cancel the new booking → cancellation message with rebooking link.
  await app.handleBooking(normalizeCalcom(calBody('BOOKING_CANCELLED', { uid: 'bk2', startTime: '2026-12-13T10:00:00.000Z' })))
  const cancel = wa.sent.find((s) => s.templateId === '1004')
  assert.ok(cancel)
  assert.equal(cancel.vars[2], 'https://cal.com/amaninikola/30min')
  lead = await store.getLead(sub.body.ref)
  assert.equal(lead.meeting.status, 'cancelled')
})

test('direct Cal.com booking with a WhatsApp number gets the WhatsApp confirmation', async () => {
  const { app, store, wa } = makeApp()
  const r = await app.handleBooking(normalizeCalcom(calBody('BOOKING_CREATED', { uid: 'direct1', attendees: [{ name: 'New Person', email: 'new@co.com' }] })))
  const lead = await store.getLead(r.leadId)
  assert.ok(lead.sources.includes('booking-calcom'))
  assert.equal(lead.consent.whatsapp.granted, true)
  assert.equal(wa.sent.length, 1)
  assert.equal(wa.sent[0].vars[0], 'New')
})

test('direct booking without a phone, or after STOP, gets no WhatsApp', async () => {
  const { app, store, wa } = makeApp()
  await app.handleBooking(normalizeCalcom(calBody('BOOKING_CREATED', { uid: 'nophone', attendees: [{ name: 'No Phone', email: 'np@co.com' }], responses: {} })))
  assert.equal(wa.sent.length, 0)
  const r = await app.handleBooking(normalizeCalcom(calBody('BOOKING_CREATED', { uid: 'stop1', attendees: [{ name: 'Stopper', email: 'stop@co.com' }] })))
  const lead = await store.getLead(r.leadId)
  lead.whatsappOptOut = true
  await store.putLead(lead)
  const before = wa.sent.length
  await app.handleBooking(normalizeCalcom(calBody('BOOKING_CREATED', { uid: 'stop2', startTime: '2026-12-13T09:00:00.000Z', attendees: [{ name: 'Stopper', email: 'stop@co.com' }] })))
  assert.equal(wa.sent.length, before)
})

test('HTTP: Cal.com webhook rejects bad signatures, accepts good ones', async () => {
  const { app } = makeApp()
  const raw = JSON.stringify(calBody('BOOKING_CREATED'))
  assert.equal((await route(app, httpEvent('/v1/webhooks/calcom', raw, { 'x-cal-signature-256': 'nope' }))).statusCode, 401)
  const ok = await route(app, httpEvent('/v1/webhooks/calcom', raw, { 'x-cal-signature-256': sign('calsecret', raw) }))
  assert.equal(ok.statusCode, 200)
})

test('WhatsApp webhook: Meta v3 inbound, STOP opt-out, status tracking; token required', async () => {
  const { app, store, wa } = makeApp()
  const sub = await app.submitLead(leadBody(), { ip: '7.7.7.7' })
  const token = 'w'.repeat(24)

  const bad = await route(app, httpEvent('/v1/webhooks/gupshup/' + 'x'.repeat(24), {}))
  assert.equal(bad.statusCode, 404)

  const status = { entry: [{ changes: [{ value: { statuses: [{ id: 'gs-1', status: 'delivered', timestamp: '1765350000', recipient_id: '919876543210' }] } }] }] }
  await route(app, httpEvent(`/v1/webhooks/gupshup/${token}`, status))
  const msgs = [...store.messages.values()]
  assert.equal(msgs[0].status, 'delivered')

  const inbound = (text, id) => ({ entry: [{ changes: [{ value: {
    contacts: [{ wa_id: '919876543210', profile: { name: 'Asha' } }],
    messages: [{ from: '919876543210', id, timestamp: '1765350100', type: 'text', text: { body: text } }] } }] }] })
  await route(app, httpEvent(`/v1/webhooks/gupshup/${token}`, inbound('Hi, is this Inikola?', 'm1')))
  await route(app, httpEvent(`/v1/webhooks/gupshup/${token}`, inbound('STOP', 'm2')))
  await route(app, httpEvent(`/v1/webhooks/gupshup/${token}`, inbound('STOP', 'm2'))) // retry → deduped

  const lead = await store.getLead(sub.body.ref)
  assert.equal(lead.whatsappOptOut, true)
  const acts = await store.listActivities(sub.body.ref)
  assert.equal(acts.filter((a) => a.type === 'whatsapp_inbound_opt_out').length, 1)
  assert.ok(acts.some((a) => a.type === 'whatsapp_inbound' && a.text.includes('Inikola')))

  // Opted out → booking confirmation suppressed.
  wa.sent.length = 0
  await app.handleBooking(normalizeCalcom(calBody('BOOKING_CREATED')))
  assert.equal(wa.sent.length, 0)
})

test('Gupshup v2 payloads parse', () => {
  const e = parseWhatsappWebhook({ type: 'message', timestamp: 1765350000000, payload: { id: 'x', source: '919876543210', type: 'text', payload: { text: 'hello' }, sender: { name: 'A' } } })
  assert.equal(e[0].kind, 'message')
  assert.equal(e[0].text, 'hello')
  const s = parseWhatsappWebhook({ type: 'message-event', payload: { id: 'p', gsId: 'g', type: 'read' } })
  assert.equal(s[0].status, 'read')
})

test('admin API: auth, list, detail, update, metrics, csv injection guard', async () => {
  const { app } = makeApp()
  await app.submitLead(leadBody({ name: '=HYPERLINK("x")' }), { ip: '8.8.8.8' })
  const auth = { authorization: `Bearer ${'a'.repeat(40)}`, origin: 'https://inikola.com' }

  assert.equal((await route(app, httpEvent('/v1/admin/leads', '', { authorization: 'Bearer nope' }, 'GET'))).statusCode, 401)
  const list = JSON.parse((await route(app, httpEvent('/v1/admin/leads', '', auth, 'GET'))).body)
  assert.equal(list.items.length, 1)
  const id = list.items[0].id

  const patched = await route(app, httpEvent(`/v1/admin/leads/${id}`, { status: 'qualified', note: 'Good fit', owner: 'Aman' }, auth, 'PATCH'))
  assert.equal(JSON.parse(patched.body).lead.status, 'qualified')
  const detail = JSON.parse((await route(app, httpEvent(`/v1/admin/leads/${id}`, '', auth, 'GET'))).body)
  assert.ok(detail.activities.some((a) => a.type === 'note'))

  await route(app, httpEvent('/v1/admin/spend', { month: '2026-12', channel: 'google_ads', amount: 5000 }, auth, 'PUT'))
  const metrics = JSON.parse((await route(app, httpEvent('/v1/admin/metrics', '', auth, 'GET'))).body)
  assert.equal(metrics.totals.leads, 1)
  assert.equal(metrics.byChannel.google_ads.spend, 5000)
  assert.equal(metrics.byChannel.google_ads.costPerLead, 5000)

  const csv = (await route(app, httpEvent('/v1/admin/export.csv', '', auth, 'GET'))).body
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`), 'formula neutralised')

  const badSpend = await route(app, httpEvent('/v1/admin/spend', { month: 'Dec', channel: 'g', amount: 1 }, auth, 'PUT'))
  assert.equal(badSpend.statusCode, 400)
})

test('HTTP: CORS only for allowed origins; lead endpoint', async () => {
  const { app } = makeApp()
  const pre = await route(app, httpEvent('/v1/leads', '', { origin: 'https://inikola.com' }, 'OPTIONS'))
  assert.equal(pre.headers['Access-Control-Allow-Origin'], 'https://inikola.com')
  const evil = await route(app, httpEvent('/v1/leads', '', { origin: 'https://evil.example' }, 'OPTIONS'))
  assert.equal(evil.headers['Access-Control-Allow-Origin'], undefined)
  const r = await route(app, httpEvent('/v1/leads', leadBody(), { origin: 'https://inikola.com' }))
  assert.equal(r.statusCode, 200)
  assert.equal((await route(app, httpEvent('/v1/leads', '{bad', {}))).statusCode, 400)
})
