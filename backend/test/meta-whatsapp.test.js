import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { MetaWhatsAppClient, verifyMetaSignature } from '../src/lib/meta-whatsapp.js'
import { makeApp, makeConfig, leadBody } from './helpers.js'
import { route } from '../src/handler.js'

function fakeGraph(responses) {
  const calls = []
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) })
    const r = responses.shift() || { status: 200, json: { messages: [{ id: `wamid.${calls.length}` }] } }
    return { ok: r.status < 400, status: r.status, json: async () => r.json }
  }
  return { calls, fetchImpl }
}

test('Meta client sends approved template by name with body variables', async () => {
  const g = fakeGraph([])
  const c = new MetaWhatsAppClient({ token: 'tok', phoneNumberId: '1496685970195103', apiVersion: 'v24.0', lang: 'en' }, g.fetchImpl)
  const r = await c.sendTemplate({ to: '919305009726', templateId: '1028614552979108', vars: ['Asha', 'Mon, 14 Dec 2026, 10:30 am', 'https://app.cal.com/video/x'], clientMsgId: 'msg-1' })
  assert.equal(r.providerId, 'wamid.1')
  assert.equal(g.calls[0].url, 'https://graph.facebook.com/v24.0/1496685970195103/messages')
  assert.equal(g.calls[0].opts.headers.Authorization, 'Bearer tok')
  const b = g.calls[0].body
  assert.equal(b.template.name, 'inikola_meeting_scheduled')
  assert.deepEqual(b.template.language, { code: 'en' })
  assert.deepEqual(b.template.components[0].parameters.map((p) => p.text), ['Asha', 'Mon, 14 Dec 2026, 10:30 am', 'https://app.cal.com/video/x'])
  assert.equal(b.biz_opaque_callback_data, 'msg-1')
})

test('Meta client: throttling/billing errors retry, bad template does not', async () => {
  const g = fakeGraph([
    { status: 400, json: { error: { code: 131042, message: 'Business eligibility payment issue' } } },
    { status: 400, json: { error: { code: 132001, message: 'Template name does not exist in the translation' } } },
  ])
  const c = new MetaWhatsAppClient({ token: 't', phoneNumberId: '1' }, g.fetchImpl)
  await assert.rejects(c.sendTemplate({ to: '91', templateId: '2337772063731858', vars: ['A', 'B'] }), (e) => e.transient === true || e.name === 'TransientError')
  await assert.rejects(c.sendTemplate({ to: '91', templateId: '2337772063731858', vars: ['A', 'B'] }), (e) => !e.transient && e.name !== 'TransientError')
})

test('Meta webhook: verification handshake and signed status updates', async () => {
  const cfg = makeConfig({ meta: { token: 'tok', phoneNumberId: '1', appSecret: 'appsecret', verifyToken: 'verify-me' } })
  const { app, wa } = makeApp({ config: cfg })
  const get = (q) => route(app, { rawPath: '/v1/webhooks/meta', requestContext: { http: { method: 'GET' } }, headers: {}, queryStringParameters: q })
  const ok = await get({ 'hub.mode': 'subscribe', 'hub.verify_token': 'verify-me', 'hub.challenge': '12345' })
  assert.equal(ok.statusCode, 200)
  assert.equal(ok.body, '12345')
  assert.equal((await get({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong', 'hub.challenge': '1' })).statusCode, 403)

  await app.submitLead(leadBody())
  const providerId = wa.sent[0].providerId || 'gs-1'
  const payload = { object: 'whatsapp_business_account', entry: [{ changes: [{ value: { statuses: [{ id: providerId, status: 'delivered', recipient_id: '919876543210', timestamp: '1797000000' }] } }] }] }
  const raw = JSON.stringify(payload)
  const post = (sig) => route(app, { rawPath: '/v1/webhooks/meta', requestContext: { http: { method: 'POST' } }, headers: { 'x-hub-signature-256': sig }, body: raw })
  assert.equal((await post('sha256=bad')).statusCode, 401)
  const good = await post(`sha256=${createHmac('sha256', 'appsecret').update(raw).digest('hex')}`)
  assert.equal(good.statusCode, 200)
  assert.equal(verifyMetaSignature(raw, 'sha256=bad', 'appsecret'), false)
})

test('Meta self-check reports token, number and template status without secrets', async () => {
  const calls = []
  const fetchImpl = async (url, opts) => {
    calls.push(url)
    if (url.includes('/message_templates')) {
      return { ok: true, status: 200, json: async () => ({ data: [{ name: 'inikola_meeting_scheduled', status: 'APPROVED' }, { name: 'hello_world', status: 'APPROVED' }] }) }
    }
    return { ok: true, status: 200, json: async () => ({ display_phone_number: '+1 555-629-3661', verified_name: 'Test Number', status: 'CONNECTED', quality_rating: 'GREEN' }) }
  }
  const c = new MetaWhatsAppClient({ token: 'secret-token', phoneNumberId: '1510195615509205', wabaId: '1180946871073706' }, fetchImpl)
  const s = await c.status()
  assert.equal(s.tokenValid, true)
  assert.equal(s.phone.status, 'CONNECTED')
  assert.equal(s.templates.inikola_meeting_scheduled, 'APPROVED')
  assert.equal(s.templates.inikola_meeting_scheduled_v2, 'PENDING') // professional version submitted
  assert.ok(!JSON.stringify(s).includes('secret-token'))
  assert.match(calls[0], /graph\.facebook\.com\/v24\.0\/1510195615509205\?fields=/)

  const bad = new MetaWhatsAppClient({ token: 'x', phoneNumberId: '1', wabaId: '2' }, async () => ({ ok: false, status: 401, json: async () => ({ error: { code: 190, message: 'Invalid OAuth access token' } }) }))
  assert.equal((await bad.status()).tokenValid, false)
})

test('empty Meta phone/WABA env vars fall back to the built-in IDs', async () => {
  const { loadConfig } = await import('../src/config.js')
  const keep = { ...process.env }
  try {
    process.env.META_WA_PHONE_NUMBER_ID = ''
    process.env.META_WA_WABA_ID = ''
    const m = loadConfig().meta
    assert.equal(m.phoneNumberId, '1496685970195103')
    assert.equal(m.wabaId, '1800013904405310')
    assert.equal(m.templateSourceWabaId, '1180946871073706')
    process.env.META_WA_WABA_ID = '1180946871073706' // the sandbox account is replaced too
    assert.equal(loadConfig().meta.wabaId, '1800013904405310')
    process.env.META_WA_PHONE_NUMBER_ID = '1510195615509205' // the old test number is replaced too
    assert.equal(loadConfig().meta.phoneNumberId, '1496685970195103')
    process.env.META_WA_PHONE_NUMBER_ID = '999'
    assert.equal(loadConfig().meta.phoneNumberId, '999')
  } finally { process.env = keep }
})


test('sends name the paying messaging account, and retry without it if Meta rejects the parameter', async () => {
  const bodies = []
  let first = true
  const fetchImpl = async (url, o) => {
    bodies.push(JSON.parse(o.body))
    if (first) { first = false; return { ok: false, status: 400, json: async () => ({ error: { code: 100, message: '(#100) Param messaging_account_id is not valid' } }) } }
    return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.1' }] }) }
  }
  const c = new MetaWhatsAppClient({ token: 't', phoneNumberId: '1496685970195103', wabaId: '1800013904405310' }, fetchImpl)
  const r = await c.sendTemplate({ to: '919305009726', templateId: 'inikola_enquiry_received', vars: ['Aman'] })
  assert.equal(r.providerId, 'wamid.1')
  assert.equal(bodies[0].messaging_account_id, '1800013904405310')
  assert.equal(bodies[1].messaging_account_id, undefined)
})

test('self-check copies missing approved templates from the old account', async () => {
  const posts = []
  const fetchImpl = async (url, o = {}) => {
    if (o.method === 'POST' && url.endsWith('/subscribed_apps')) { posts.push({ url, subscribe: true }); return { ok: true, status: 200, json: async () => ({ success: true }) } }
    if (o.method === 'POST') { posts.push({ url, body: JSON.parse(o.body) }); return { ok: true, status: 200, json: async () => ({ id: 'new' }) } }
    if (url.endsWith('/NEW/subscribed_apps')) return { ok: true, status: 200, json: async () => ({ data: [] }) }
    if (url.includes('/1496685970195103?')) return { ok: true, status: 200, json: async () => ({ display_phone_number: '+91 70757 30094', status: 'CONNECTED' }) }
    if (url.includes('/NEW/message_templates')) return { ok: true, status: 200, json: async () => ({ data: [{ name: 'inikola_enquiry_received', status: 'PENDING', language: 'en' }] }) }
    if (url.includes('/OLD/message_templates')) return { ok: true, status: 200, json: async () => ({ data: [
      { name: 'inikola_enquiry_received', status: 'APPROVED', language: 'en', category: 'UTILITY', components: [{ type: 'BODY', text: 'Hi {{1}}', example: { body_text: [['Asha']] } }] },
      { name: 'inikola_meeting_reminder', status: 'APPROVED', language: 'en', category: 'UTILITY', components: [{ type: 'BODY', text: 'Reminder {{1}}', example: { body_text: [['10am']] } }, { type: 'FOOTER', text: 'iNikola' }] },
      { name: 'other_template', status: 'APPROVED', language: 'en', category: 'UTILITY', components: [] },
    ] }) }
    return { ok: false, status: 404, json: async () => ({}) }
  }
  const c = new MetaWhatsAppClient({ token: 't', phoneNumberId: '1496685970195103', wabaId: 'NEW', templateSourceWabaId: 'OLD' }, fetchImpl)
  const st = await c.status()
  assert.equal(st.appSubscribed, 'subscribed now')
  assert.ok(posts[0].subscribe, 'app subscribed to the paying messaging account first')
  const tpl = posts.filter((p) => p.body && !p.body.name.endsWith('_v2'))
  assert.equal(tpl.length, 1)
  assert.match(tpl[0].url, /\/NEW\/message_templates$/)
  assert.equal(tpl[0].body.name, 'inikola_meeting_reminder')
  assert.equal(tpl[0].body.category, 'UTILITY')
  assert.deepEqual(tpl[0].body.components[0], { type: 'BODY', text: 'Reminder {{1}}', example: { body_text: [['10am']] } })
  assert.equal(st.templatesCopied.inikola_meeting_reminder, 'submitted')
  assert.equal(st.templates.inikola_meeting_reminder, 'PENDING')
})


test('self-check registers the delivery webhook on the app when missing', async () => {
  const calls = []
  const fetchImpl = async (url, o = {}) => {
    calls.push({ url, o })
    if (url.includes('/APP/subscriptions') && o.method === 'POST') return { ok: true, status: 200, json: async () => ({ success: true }) }
    if (url.includes('/APP/subscriptions')) return { ok: true, status: 200, json: async () => ({ data: [] }) }
    if (url.includes('/subscribed_apps')) return { ok: true, status: 200, json: async () => ({ data: [{ id: 'app' }] }) }
    if (url.includes('/message_templates')) return { ok: true, status: 200, json: async () => ({ data: [] }) }
    return { ok: true, status: 200, json: async () => ({}) }
  }
  const c = new MetaWhatsAppClient({ token: 't', phoneNumberId: 'P', wabaId: 'W', appId: 'APP', appSecret: 'sec', verifyToken: 'vt', webhookUrl: 'https://api.example/v1/webhooks/meta' }, fetchImpl)
  const st = await c.status()
  assert.equal(st.webhook, 'registered now')
  const post = calls.find((x) => x.o.method === 'POST' && x.url.includes('/APP/subscriptions'))
  const body = new URLSearchParams(post.o.body)
  assert.equal(body.get('callback_url'), 'https://api.example/v1/webhooks/meta')
  assert.equal(body.get('verify_token'), 'vt')
  assert.equal(body.get('fields'), 'messages')
  assert.match(post.url, /access_token=APP%7Csec/)

  const none = new MetaWhatsAppClient({ token: 't', phoneNumberId: 'P', wabaId: 'W', appId: 'APP', webhookUrl: 'u' }, fetchImpl)
  assert.equal((await none.status()).webhook, 'missing META_APP_SECRET or META_WA_VERIFY_TOKEN')
})
