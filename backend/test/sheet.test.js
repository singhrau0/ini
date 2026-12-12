import test from 'node:test'
import assert from 'node:assert/strict'
import { makeApp, makeConfig, fakeMailer, fakeCal, leadBody } from './helpers.js'
import { activityText } from '../src/app.js'

test('Google Sheet gets the lead row and its activity in one call', async () => {
  const posts = []
  const fetchImpl = async (url, opts) => {
    if (url === 'https://script.google.com/macros/s/TEST/exec') posts.push(JSON.parse(opts.body))
    return { ok: true, status: 200, json: async () => ({}) }
  }
  const config = makeConfig({
    sheet: { url: 'https://script.google.com/macros/s/TEST/exec', secret: 's3' },
    mail: { host: 'h', port: 465, user: 'u', pass: 'p', from: 'iNikola <business@inikola.com>', notifyTo: ['business@inikola.com'], replyTo: '', sendLeadAck: true },
    calcom: { secret: 'x', autoBook: true, eventTypeId: 7066799 },
  })
  const { app } = makeApp({ config, mailer: fakeMailer(), calcom: fakeCal(), fetchImpl })
  const r = await app.submitLead(leadBody({ slot_date: '2026-12-14', slot_time: '10:30' }))

  assert.equal(posts.length, 1, 'one Apps Script call per enquiry')
  const b = posts[0]
  assert.equal(b.type, 'batch')
  assert.equal(b._secret, 's3')
  assert.equal(b.ref, r.body.ref)
  assert.equal(b.lead.name, 'Asha Rao')
  assert.equal(b.lead.requestedSlot, '2026-12-14 10:30')
  assert.equal(b.status, 'meeting_scheduled')
  assert.match(b.meeting, /Mon, 14 Dec 2026, 10:30 am IST \(scheduled\)/)
  const events = b.events.map((e) => e.activity)
  for (const want of ['Meeting booked', 'Sent reply email to lead', 'Sent team alert email', 'Sent WhatsApp meeting confirmation']) {
    assert.ok(events.includes(want), `${want} missing from ${events.join(' | ')}`)
  }
})

test('with a background syncer the visitor never waits on the sheet', async () => {
  const handed = []
  let posted = 0
  const config = makeConfig({ sheet: { url: 'https://script.google.com/macros/s/TEST/exec', secret: '' } })
  const { app: plain } = makeApp({ config, fetchImpl: async () => { posted++; return { ok: true } } })
  plain.sheetSyncer = async (job) => { handed.push(job) }
  const r = await plain.submitLead(leadBody())
  assert.equal(r.status, 200)
  assert.equal(posted, 0)
  assert.equal(handed.length, 1)
  assert.equal(handed[0].leadId, r.body.ref)
  assert.equal(handed[0].row.name, 'Asha Rao')

  // the background run then makes the one call
  await plain.syncSheet(handed[0])
  assert.equal(posted, 1)
})

test('later events (webhooks, status changes) still update the sheet straight away', async () => {
  const posts = []
  const config = makeConfig({ sheet: { url: 'https://script.google.com/macros/s/TEST/exec', secret: '' } })
  const { app } = makeApp({ config, fetchImpl: async (url, o) => { posts.push(JSON.parse(o.body)); return { ok: true } } })
  const r = await app.submitLead(leadBody())
  posts.length = 0
  await app.activity(r.body.ref, 'note', { text: 'Called, interested' })
  assert.equal(posts.length, 1)
  assert.equal(posts[0].type, 'event')
  assert.equal(posts[0].activity, 'Note: Called, interested')
})

test('sheet failures never break lead capture', async () => {
  const config = makeConfig({ sheet: { url: 'https://script.google.com/macros/s/DOWN/exec', secret: '' } })
  const { app } = makeApp({ config, fetchImpl: async () => { throw new Error('network down') } })
  const r = await app.submitLead(leadBody())
  assert.equal(r.status, 200)
})

test('activity labels', () => {
  assert.equal(activityText('updated', { by: 'admin', changes: JSON.stringify({ status: ['new', 'qualified'] }) }), 'Status changed to qualified by admin')
  assert.equal(activityText('whatsapp_inbound_opt_out', {}), 'Replied STOP on WhatsApp')
  assert.equal(activityText('sheet_forward_failed', {}), null)
  assert.match(activityText('email_failed', { kind: 'leadAck', error: 'smtp 535' }), /Email failed \(reply email to lead\): smtp 535/)
})

test('sender name without an address gets the SMTP login address', async () => {
  const { mailFrom } = await import('../src/config.js')
  assert.equal(mailFrom('iNikola', 'business@inikola.com'), '"iNikola" <business@inikola.com>')
  assert.equal(mailFrom('iNikola <business@inikola.com>', 'x@y.com'), 'iNikola <business@inikola.com>')
  assert.equal(mailFrom('', 'business@inikola.com'), 'business@inikola.com')
})

test('sheet message does not repeat answers the landing page already wrote', async () => {
  const { sheetMessage } = await import('../src/app.js')
  const lp = sheetMessage({ message: 'Help\nTiming: Within 1 month\nBudget: Yes\nIndustry: Education\nRequested slot (IST): 2026-12-25 09:00', timing: 'Within 1 month', budget: 'Yes', industry: 'Education', requestedSlot: '2026-12-25 09:00' })
  assert.equal(lp.match(/Timing:/g).length, 1)
  assert.equal(lp.match(/Requested slot/g).length, 1)
  const site = sheetMessage({ message: 'Hello', budget: 'Yes' })
  assert.equal(site, 'Hello\nBudget: Yes')
})
