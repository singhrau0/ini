import test from 'node:test'
import assert from 'node:assert/strict'
import { makeApp, makeConfig, fakeMailer, fakeCal, leadBody } from './helpers.js'
import { activityText } from '../src/app.js'

test('Google Sheet gets the lead row and a readable activity trail', async () => {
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

  const lead = posts.find((p) => p.type === 'lead')
  assert.equal(lead.ref, r.body.ref)
  assert.equal(lead.name, 'Asha Rao')
  assert.equal(lead.requestedSlot, '2026-12-14 10:30')
  assert.equal(lead._secret, 's3')

  const events = posts.filter((p) => p.type === 'event').map((p) => p.activity)
  assert.ok(events.includes('Meeting booked'), events.join(' | '))
  assert.ok(events.includes('Sent reply email to lead'))
  assert.ok(events.includes('Sent team alert email'))
  assert.ok(events.includes('Sent WhatsApp meeting confirmation'))
  const booked = posts.find((p) => p.activity === 'Sent reply email to lead')
  assert.match(booked.meeting, /Mon, 14 Dec 2026, 10:30 am IST \(scheduled\)/)
  assert.equal(booked.status, 'meeting_scheduled')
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
