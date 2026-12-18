import test from 'node:test'
import assert from 'node:assert/strict'
import { MetaWhatsAppClient, V2_TEMPLATES } from '../src/lib/meta-whatsapp.js'
import { normalizeCalcom } from '../src/lib/booking-providers.js'
import { bookingConsent } from '../src/app.js'

function graph({ approved = [] } = {}) {
  const posts = []
  const fetchImpl = async (url, o = {}) => {
    if (o.method === 'POST' && url.endsWith('/messages')) { posts.push(JSON.parse(o.body)); return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.x' }] }) } }
    if (o.method === 'POST' && url.endsWith('/message_templates')) { posts.push({ created: JSON.parse(o.body) }); return { ok: true, status: 200, json: async () => ({ id: 'n' }) } }
    if (url.includes('/message_templates')) return { ok: true, status: 200, json: async () => ({ data: [
      { name: 'inikola_enquiry_details', status: 'APPROVED' }, ...approved.map((n) => ({ name: n, status: 'APPROVED' })),
    ] }) }
    return { ok: true, status: 200, json: async () => ({ data: [{ id: 'a' }] }) }
  }
  return { posts, fetchImpl }
}

test('v1 template is used until the v2 version is approved, then v2', async () => {
  const a = graph()
  const c1 = new MetaWhatsAppClient({ token: 't', phoneNumberId: 'P', wabaId: 'W' }, a.fetchImpl)
  await c1.sendTemplate({ to: '919305009726', templateId: '1152193530922447', vars: ['Aman', 'AI agents', 'INK-1'] })
  assert.equal(a.posts.at(-1).template.name, 'inikola_enquiry_details')

  const b = graph({ approved: ['inikola_enquiry_details_v2'] })
  const c2 = new MetaWhatsAppClient({ token: 't', phoneNumberId: 'P', wabaId: 'W' }, b.fetchImpl)
  await c2.sendTemplate({ to: '919305009726', templateId: '1152193530922447', vars: ['Aman', 'AI agents', 'INK-1'] })
  assert.equal(b.posts.at(-1).template.name, 'inikola_enquiry_details_v2')
  assert.equal(b.posts.at(-1).template.components[0].parameters.length, 3)
})

test('v2 templates are well-formed for Meta review', () => {
  for (const t of V2_TEMPLATES) {
    const body = t.components.find((c) => c.type === 'BODY')
    const n = (body.text.match(/\{\{\d\}\}/g) || []).length
    assert.equal(body.example.body_text[0].length, n, `${t.name} example count`)
    assert.ok(!/^\{\{|\}\}$/.test(body.text.trim()), `${t.name} must not start/end with a variable`)
    assert.ok(!/\}\}\s*\{\{/.test(body.text), `${t.name} no adjacent variables`)
    assert.ok(body.text.length <= 1024)
    const h = t.components.find((c) => c.type === 'HEADER')
    assert.ok(h.text.length <= 60)
    assert.ok(t.components.find((c) => c.type === 'FOOTER').text.length <= 60)
  }
})

test('self-check submits the professional templates once', async () => {
  const a = graph()
  const c = new MetaWhatsAppClient({ token: 't', phoneNumberId: 'P', wabaId: 'W' }, a.fetchImpl)
  const st = await c.status()
  assert.equal(Object.keys(st.templatesV2Submitted).length, 5)
  assert.ok(a.posts.filter((p) => p.created).every((p) => p.created.category === 'UTILITY' && p.created.name.endsWith('_v2')))
})

test('Cal.com booking with a WhatsApp number counts as consent for booking updates', () => {
  const b = normalizeCalcom({ triggerEvent: 'BOOKING_CREATED', payload: {
    uid: 'u1', startTime: '2026-12-21T05:30:00Z', endTime: '2026-12-21T06:00:00Z',
    attendees: [{ name: 'Ravi K', email: 'ravi@example.com' }],
    responses: { attendeePhoneNumber: { value: '+91 98765 43210' } },
  } })
  assert.equal(b.invitee.phone, '+91 98765 43210')
  assert.equal(bookingConsent(b, '919876543210').whatsapp, true)
  assert.deepEqual(bookingConsent(b, ''), {})
  const no = normalizeCalcom({ triggerEvent: 'BOOKING_CREATED', payload: { uid: 'u2', attendees: [{}], responses: { attendeePhoneNumber: '+91 98765 43210', whatsappConsent: 'No' } } })
  assert.deepEqual(bookingConsent(no, '919876543210'), {})
})
