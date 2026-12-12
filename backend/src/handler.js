/**
 * AWS Lambda entry points.
 *   http      — API Gateway HTTP API (payload v2) router
 *   scheduler — EventBridge rule every 5 minutes: runs due jobs
 */
import { App } from './app.js'
import { loadConfig } from './config.js'
import { GupshupClient } from './lib/gupshup.js'
import { MetaWhatsAppClient, verifyMetaSignature } from './lib/meta-whatsapp.js'
import { Mailer } from './lib/mailer.js'
import { CalcomClient } from './lib/calcom.js'
import { MemoryStore } from './lib/store-memory.js'
import { verifyCalcom, normalizeCalcom, verifyCalendly, normalizeCalendly, header } from './lib/booking-providers.js'
import { parseWhatsappWebhook } from './lib/whatsapp-webhook.js'
import { log, safeEqual, fetchWithTimeout } from './lib/util.js'

let appPromise
export function getApp() {
  appPromise ||= (async () => {
    const config = loadConfig()
    let store
    if (config.tableName) {
      const { DynamoStore } = await import('./lib/store-dynamo.js')
      store = new DynamoStore(config.tableName)
    } else {
      log.warn('store.memory', { note: 'TABLE_NAME not set; using in-memory store' })
      store = new MemoryStore()
    }
    return new App({
      config, store,
      // Meta Cloud API when a Meta token is configured, otherwise Gupshup.
      gupshup: config.meta.token ? new MetaWhatsAppClient(config.meta) : new GupshupClient(config.gupshup),
      mailer: new Mailer(config.mail),
      calcom: new CalcomClient({ ...config.calcom, timeZone: config.timeZone }),
      fetchImpl: fetchWithTimeout,
      sheetSyncer: sheetSyncer(config),
    })
  })()
  return appPromise
}

/**
 * The Google Sheet is updated by a separate background run of the scheduler
 * function, so the visitor's "thank you" page doesn't wait on Google (2–4 s).
 */
function sheetSyncer(config) {
  const fn = process.env.SHEET_SYNC_FUNCTION
  if (!fn || !config.sheet?.url) return null
  let client
  return async (job) => {
    const { LambdaClient, InvokeCommand } = await import('@aws-sdk/client-lambda')
    client ||= new LambdaClient({})
    const res = await client.send(new InvokeCommand({ FunctionName: fn, InvocationType: 'Event', Payload: Buffer.from(JSON.stringify({ sheetSync: job })) }))
    if (res.StatusCode !== 202) throw new Error(`invoke status ${res.StatusCode}`)
  }
}

const MAX_BODY = 64 * 1024

export async function http(event) {
  const app = await getApp()
  return route(app, event)
}

export async function scheduler(event) {
  const app = await getApp()
  if (event?.sheetSync) return app.syncSheet(event.sheetSync)
  const results = await app.processDueJobs(50)
  if (results.length) log.info('scheduler.ran', { count: results.length, results: results.map((r) => ({ id: r.id, sent: r.sent, skipped: r.skipped, retry: r.retry, failed: r.failed })) })
  return { processed: results.length }
}

export async function route(app, event) {
  const method = event.requestContext?.http?.method || event.httpMethod || 'GET'
  const path = (event.rawPath || event.path || '/').replace(/\/+$/, '') || '/'
  const headers = event.headers || {}
  const origin = header(headers, 'origin')
  const cors = corsHeaders(app.cfg.allowedOrigins, origin)
  const ip = event.requestContext?.http?.sourceIp || 'unknown'

  if (method === 'OPTIONS') return { statusCode: 204, headers: cors }

  let raw = event.body || ''
  if (event.isBase64Encoded) raw = Buffer.from(raw, 'base64').toString('utf8')
  if (raw.length > MAX_BODY) return json(413, { ok: false, error: 'too_large' }, cors)

  try {
    // ---- public -----------------------------------------------------------
    if (path === '/v1/health' && (event.queryStringParameters || {}).check === 'email') {
      // SMTP login test (no email sent). Reports the server's error text, never the password.
      const m = app.cfg.mail || {}
      const v = app.mail?.verify ? await app.mail.verify() : { ok: false, error: 'mailer missing' }
      const mask = (e) => (e ? e.replace(/^(.).*(@.*)$/, '$1***$2') : '')
      return json(200, { ok: true, email: { ...v, host: m.host || '', port: m.port, user: mask(m.user), from: mask(String(m.from || '').replace(/.*</, '').replace(/>.*/, '')), notify: (m.notifyTo || []).map(mask), sendLeadAck: m.sendLeadAck } }, cors)
    }

    if (path === '/v1/health' && (event.queryStringParameters || {}).check === 'whatsapp') {
      const st = app.wa?.status ? await app.wa.status() : { provider: 'gupshup', configured: Boolean(app.wa?.configured) }
      return json(200, { ok: true, whatsapp: st }, cors)
    }

    if (path === '/v1/health') {
      // Which integrations are switched on (no secrets, just yes/no).
      return json(200, { ok: true, stage: app.cfg.stage, features: {
        whatsapp: Boolean(app.wa?.configured), whatsappProvider: app.wa?.provider || 'gupshup', whatsappTestMode: app.cfg.gupshup.testMode,
        email: Boolean(app.mail?.configured), teamAlerts: app.cfg.mail?.notifyTo?.length > 0,
        autoBooking: Boolean(app.cal?.configured && app.cfg.calcom.autoBook),
      } }, cors)
    }

    if (path === '/v1/slots' && method === 'GET') {
      try {
        const r = await app.slots()
        return { ...json(200, r, cors), headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' } }
      } catch (err) {
        log.warn('slots.error', { error: String(err.message).slice(0, 160) })
        return json(200, { ok: true, live: false, days: [] }, cors)
      }
    }

    if (path === '/v1/leads' && method === 'POST') {
      const body = parseJson(raw)
      if (!body) return json(400, { ok: false, error: 'invalid_json' }, cors)
      const r = await app.submitLead(body, { ip })
      return json(r.status, r.body, cors)
    }

    // ---- webhooks (server-to-server; no CORS) ------------------------------
    if (path === '/v1/webhooks/calcom' && method === 'POST') {
      if (!verifyCalcom(raw, headers, app.cfg.calcom.secret)) return json(401, { ok: false })
      const body = parseJson(raw)
      // Cal.com pings with a test payload when the webhook is saved.
      if (!body?.triggerEvent || body.triggerEvent === 'PING') return json(200, { ok: true, ping: true })
      return json(200, { ok: true, ...(await app.handleBooking(normalizeCalcom(body))) })
    }

    if (path === '/v1/webhooks/calendly' && method === 'POST') {
      if (!verifyCalendly(raw, headers, app.cfg.calendly.signingKey)) return json(401, { ok: false })
      return json(200, { ok: true, ...(await app.handleBooking(normalizeCalendly(parseJson(raw)))) })
    }

    // Meta Cloud API webhook: GET = subscription check, POST = signed events.
    if (path === '/v1/webhooks/meta') {
      const m = app.cfg.meta
      if (method === 'GET') {
        const q = event.queryStringParameters || {}
        if (m.verifyToken && q['hub.mode'] === 'subscribe' && safeEqual(String(q['hub.verify_token'] || ''), m.verifyToken)) {
          return { statusCode: 200, headers: { 'Content-Type': 'text/plain' }, body: String(q['hub.challenge'] || '') }
        }
        return json(403, { ok: false })
      }
      if (method !== 'POST') return json(405, { ok: false })
      if (!verifyMetaSignature(raw, header(headers, 'x-hub-signature-256'), m.appSecret)) return json(401, { ok: false })
      return json(200, { ok: true, results: await app.handleWhatsappEvents(parseWhatsappWebhook(parseJson(raw))) })
    }

    const wa = path.match(/^\/v1\/webhooks\/gupshup\/([A-Za-z0-9_-]{16,128})$/)
    if (wa) {
      if (!app.cfg.gupshup.webhookToken || !safeEqual(wa[1], app.cfg.gupshup.webhookToken)) return json(404, { ok: false })
      if (method === 'GET') return json(200, { ok: true }) // reachability check from the console
      if (method !== 'POST') return json(405, { ok: false })
      const events = parseWhatsappWebhook(parseJson(raw))
      // Always 200 quickly: providers retry aggressively on errors.
      return json(200, { ok: true, results: await app.handleWhatsappEvents(events) })
    }

    // ---- admin ------------------------------------------------------------
    if (path.startsWith('/v1/admin/')) {
      const auth = header(headers, 'authorization').replace(/^Bearer\s+/i, '')
      if (!app.cfg.adminToken || app.cfg.adminToken.length < 32 || !safeEqual(auth, app.cfg.adminToken)) {
        return json(401, { ok: false, error: 'unauthorized' }, cors)
      }
      const q = event.queryStringParameters || {}

      if (path === '/v1/admin/leads' && method === 'GET') return json(200, await app.listLeads(q), cors)
      if (path === '/v1/admin/metrics' && method === 'GET') return json(200, await app.metrics(q), cors)
      if (path === '/v1/admin/export.csv' && method === 'GET') {
        return { statusCode: 200, headers: { ...cors, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="inikola-leads.csv"', 'Cache-Control': 'no-store' }, body: await app.exportCsv() }
      }
      if (path === '/v1/admin/spend' && method === 'PUT') return json(200, await app.setSpend(parseJson(raw) || {}), cors)
      if (path === '/v1/admin/jobs/run' && method === 'POST') return json(200, { results: await app.processDueJobs(25) }, cors)

      const m = path.match(/^\/v1\/admin\/leads\/(INK-[A-Z0-9]{6})$/)
      if (m && method === 'GET') {
        const d = await app.leadDetail(m[1])
        return d ? json(200, d, cors) : json(404, { ok: false }, cors)
      }
      if (m && method === 'PATCH') {
        const lead = await app.updateLead(m[1], parseJson(raw) || {})
        return lead ? json(200, { lead }, cors) : json(404, { ok: false }, cors)
      }
    }

    return json(404, { ok: false, error: 'not_found' }, cors)
  } catch (err) {
    if (/must be/.test(err.message)) return json(400, { ok: false, error: err.message }, cors)
    log.error('http.error', { path, error: String(err.message).slice(0, 300) })
    return json(500, { ok: false, error: 'internal' }, cors)
  }
}

function corsHeaders(allowed, origin) {
  if (!origin || !allowed.includes(origin)) return { Vary: 'Origin' }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  }
}

function json(statusCode, body, headers = {}) {
  return { statusCode, headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) }
}

function parseJson(raw) {
  try { return raw ? JSON.parse(raw) : null } catch { return null }
}
