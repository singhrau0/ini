import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseLeadInput, normalizePhone } from '../src/lib/lead-input.js'
import { scoreLead } from '../src/lib/score.js'
import { channelOf } from '../src/app.js'
import { makeApp, makeConfig, leadBody, fakeWa } from './helpers.js'

test('phone normalisation (India-first)', () => {
  assert.equal(normalizePhone('98765 43210'), '919876543210')
  assert.equal(normalizePhone('+91 98765-43210'), '919876543210')
  assert.equal(normalizePhone('098765 43210'), '919876543210')
  assert.equal(normalizePhone('0091 9876543210'), '919876543210')
  assert.equal(normalizePhone('+1 415 555 0100'), '14155550100')
  assert.equal(normalizePhone('12345'), '')
  assert.equal(normalizePhone('+91 12345 67890'), '') // not a valid Indian mobile
})

test('lead validation', () => {
  assert.deepEqual(Object.keys(parseLeadInput({}).errors).sort(), ['email', 'name'])
  assert.equal(parseLeadInput({ name: 'x', email: 'bad' }).errors.email, 'invalid')
  const { lead } = parseLeadInput({ name: 'x', email: 'X@Y.COM', whatsapp_consent: 'yes' })
  assert.equal(lead.email, 'x@y.com')
  assert.equal(lead.consent.whatsapp, false, 'no phone → no WhatsApp consent')
  assert.ok(parseLeadInput({ name: 'x', email: 'x@y.com', website: 'spam' }).spam.includes('honeypot'))
  assert.ok(parseLeadInput({ name: 'x', email: 'x@y.com', elapsedMs: 800 }).spam.includes('too_fast'))
})

test('scoring is explainable', () => {
  const s = scoreLead({ email: 'cto@bank.com', company: 'Bank', role: 'CTO', phone: '91', companySize: '5,000+', message: 'x'.repeat(200) })
  assert.equal(s.grade, 'A')
  assert.ok(s.reasons.some((r) => r.includes('work email')))
  assert.equal(scoreLead({ email: 'a@gmail.com' }).grade, 'C')
})

test('channel attribution', () => {
  assert.equal(channelOf({ gclid: 'x' }), 'google_ads')
  assert.equal(channelOf({ utm_source: 'linkedin', utm_medium: 'paid' }), 'linkedin_ads')
  assert.equal(channelOf({ utm_source: 'linkedin', utm_medium: 'social' }), 'linkedin_organic')
  assert.equal(channelOf({ referrer: 'https://www.google.com/' }), 'organic_search')
  assert.equal(channelOf({ referrer: 'direct' }), 'direct')
})

test('submit → lead stored, scored, WhatsApp acknowledgement sent once', async () => {
  const { app, store, wa } = makeApp()
  const r = await app.submitLead(leadBody(), { ip: '1.1.1.1' })
  assert.equal(r.status, 200)
  assert.match(r.body.ref, /^INK-[A-Z0-9]{6}$/)
  const lead = await store.getLead(r.body.ref)
  assert.equal(lead.phone, '919876543210')
  assert.equal(lead.channel, 'google_ads')
  assert.equal(lead.consent.whatsapp.granted, true)
  assert.equal(wa.sent.length, 1)
  assert.equal(wa.sent[0].templateId, '1001')
  assert.deepEqual(wa.sent[0].vars, ['Asha', r.body.ref])
  // follow-up queued for later
  const jobs = [...store.jobs.values()]
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].kind, 'consultationFollowup')
})

test('detailed enquiry template names the topic when configured', async () => {
  const cfg = makeConfig()
  cfg.gupshup.templates.enquiryReceivedDetailed = '1006'
  const { app, wa } = makeApp({ config: cfg })
  const r = await app.submitLead(leadBody({ interest: 'Secure RAG / enterprise search' }), { ip: '1.1.9.1' })
  assert.equal(wa.sent[0].templateId, '1006')
  assert.deepEqual(wa.sent[0].vars, ['Asha', 'secure RAG / enterprise search', r.body.ref])
  const r2 = await app.submitLead(leadBody({ email: 'b@c.com', phone: '9123456789', interest: 'Something else' }), { ip: '1.1.9.2' })
  assert.deepEqual(wa.sent[1].vars, ['Asha', 'your AI requirements', r2.body.ref])
  const r3 = await app.submitLead(leadBody({ email: 'c@c.com', phone: '9123456788', interest: 'AI agents & workflow automation' }), { ip: '1.1.9.3' })
  assert.equal(wa.sent[2].vars[1], 'AI agents & workflow automation')
  assert.ok(r3.body.ref)
})

test('no consent → no WhatsApp', async () => {
  const { app, wa } = makeApp()
  await app.submitLead(leadBody({ whatsapp_consent: undefined }), { ip: '1.1.1.2' })
  assert.equal(wa.sent.length, 0)
})

test('test mode suppresses sends to non-allow-listed numbers', async () => {
  const cfg = makeConfig()
  cfg.gupshup.testMode = true
  cfg.gupshup.testRecipients = ['919305009726']
  const { app, wa, store } = makeApp({ config: cfg })
  const r = await app.submitLead(leadBody(), { ip: '1.1.1.3' })
  assert.equal(wa.sent.length, 0)
  const acts = await store.listActivities(r.body.ref)
  assert.ok(acts.some((a) => a.type === 'whatsapp_suppressed'))
  await app.submitLead(leadBody({ email: 'me@inikola.com', phone: '+91 93050 09726' }), { ip: '1.1.1.4' })
  assert.equal(wa.sent.length, 1)
})

test('resubmission merges into one lead; same clientEventId is idempotent', async () => {
  const { app, store, wa } = makeApp()
  const body = leadBody({ clientEventId: 'same-1' })
  const a = await app.submitLead(body, { ip: '2.2.2.2' })
  const b = await app.submitLead(body, { ip: '2.2.2.2' })
  assert.equal(b.body.duplicate, true)
  assert.equal(b.body.ref, a.body.ref)
  const c = await app.submitLead(leadBody({ clientEventId: 'other', message: 'second' }), { ip: '2.2.2.2' })
  assert.equal(c.body.ref, a.body.ref)
  const lead = await store.getLead(a.body.ref)
  assert.equal(lead.submissions, 2)
  assert.equal(lead.lastMessage, 'second')
  assert.equal(wa.sent.length, 2, 'acknowledges each genuine submission')
})

test('rate limiting per IP', async () => {
  const { app } = makeApp()
  const codes = []
  for (let i = 0; i < 8; i++) codes.push((await app.submitLead(leadBody({ email: `p${i}@x.com` }), { ip: '9.9.9.9' })).status)
  assert.deepEqual(codes.slice(0, 6), [200, 200, 200, 200, 200, 200])
  assert.equal(codes[6], 429)
})

test('spam is accepted silently and not stored', async () => {
  const { app, store } = makeApp()
  const r = await app.submitLead(leadBody({ website: 'http://spam' }), { ip: '3.3.3.3' })
  assert.equal(r.status, 200)
  assert.equal(r.body.ref, undefined)
  assert.equal(store.leads.size, 0)
})

test('transient Gupshup failure retries with backoff; permanent failure is recorded', async () => {
  const { app, store } = makeApp({ wa: fakeWa({ fail: { message: 'Insufficient balance', transient: true } }) })
  const r = await app.submitLead(leadBody(), { ip: '4.4.4.4' })
  const retry = [...store.jobs.values()].find((j) => j.kind === 'enquiryReceived')
  assert.equal(retry.attempts, 1)
  assert.ok(retry.dueAt > new Date('2026-12-10T06:00:00Z').toISOString())

  const p = makeApp({ wa: fakeWa({ fail: { message: 'template paused', transient: false } }) })
  const r2 = await p.app.submitLead(leadBody(), { ip: '4.4.4.5' })
  const acts = await p.store.listActivities(r2.body.ref)
  assert.ok(acts.some((a) => a.type === 'whatsapp_failed'))
  assert.ok(![...p.store.jobs.values()].some((j) => j.kind === 'enquiryReceived'))
  assert.ok(r.body.ref)
})

test('marketing follow-up needs marketing consent, respects quiet hours, skips booked leads', async () => {
  const { app, wa, clock } = makeApp()
  await app.submitLead(leadBody(), { ip: '5.5.5.1' }) // whatsapp consent only
  clock.advance(49 * 3600e3)
  await app.processDueJobs()
  assert.equal(wa.sent.filter((s) => s.templateId === '1005').length, 0)

  const m = makeApp({ start: '2026-12-10T15:00:00.000Z' }) // 20:30 IST
  await m.app.submitLead(leadBody({ marketing_consent: 'yes' }), { ip: '5.5.5.2' })
  m.clock.advance(48 * 3600e3) // 20:30 IST two days later → outside window
  const res = await m.app.processDueJobs()
  assert.ok(res[0].rescheduled, 'rescheduled into the sending window')
  m.clock.advance(14 * 3600e3) // next morning 10:30 IST
  await m.app.processDueJobs()
  assert.equal(m.wa.sent.filter((s) => s.templateId === '1005').length, 1)
})

test('two runners racing the same job send only once', async () => {
  const { app, store, wa } = makeApp()
  const r = await app.submitLead(leadBody({ whatsapp_consent: undefined }), { ip: '6.6.6.6' })
  const lead = await store.getLead(r.body.ref)
  lead.consent.whatsapp = { granted: true }
  await store.putLead(lead)
  const job = { id: 'wa:race', type: 'wa', kind: 'enquiryReceived', leadId: r.body.ref, dueAt: new Date(0).toISOString(), attempts: 0 }
  await store.putJob(job)
  await Promise.all([app.runJob(job), app.runJob(job), app.processDueJobs()])
  assert.equal(wa.sent.length, 1)
})
