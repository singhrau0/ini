/**
 * WhatsApp Cloud API (Meta, direct): template sends with no BSP in between.
 *
 * Meta bills the WhatsApp account's own payment method per delivered message;
 * there is no prepaid wallet or minimum top-up. Same interface as
 * GupshupClient.sendTemplate, so the rest of the app does not care which is used.
 *
 * Cloud API addresses templates by name + language, not by ID, so the
 * approved template IDs used elsewhere are mapped to their names here.
 */
import { fetchWithTimeout, TransientError, log, hmacHex, safeEqual } from './util.js'
import { sanitizeVar } from './gupshup.js'

// Meta (Facebook) template ID → template name, for the approved iNikola templates.
export const TEMPLATE_NAMES = {
  '1152193530922447': 'inikola_enquiry_details',
  '2337772063731858': 'inikola_enquiry_received',
  '1028614552979108': 'inikola_meeting_scheduled',
  '2039553063360361': 'inikola_meeting_reminder',
  '992315463636693': 'inikola_meeting_cancelled',
  '1671642301108995': 'inikola_consultation_followup',
}

/**
 * Professional v2 templates (header, signed body, footer). The backend submits
 * them to Meta from the self-check and switches to each one as soon as Meta
 * approves it; until then the approved v1 template with the same variables is used.
 * Variable order matches v1 exactly.
 */
const FOOTER = { type: 'FOOTER', text: 'iNikola · Enterprise AI · Reply STOP to opt out' }
const SITE_BUTTON = { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Visit iNikola', url: 'https://inikola.com/' }] }
export const V2_TEMPLATES = [
  {
    name: 'inikola_enquiry_details_v2', replaces: 'inikola_enquiry_details',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'iNikola | Enquiry received' },
      { type: 'BODY', text: 'Dear {{1}},\n\nThank you for contacting iNikola. We have received your enquiry.\n\nArea of interest: {{2}}\nReference: {{3}}\n\nOne of our AI solution architects will review your requirements and get back to you within one business day. If you would like to share more details in the meantime, simply reply to this message.\n\nWarm regards,\nTeam iNikola',
        example: { body_text: [['Asha', 'AI agents and workflow automation', 'INK-7K2Q9P']] } },
      FOOTER, SITE_BUTTON,
    ],
  },
  {
    name: 'inikola_enquiry_received_v2', replaces: 'inikola_enquiry_received',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'iNikola | Enquiry received' },
      { type: 'BODY', text: 'Dear {{1}},\n\nThank you for contacting iNikola. We have received your enquiry (reference {{2}}).\n\nOne of our AI solution architects will review your requirements and get back to you within one business day. If you would like to share more details in the meantime, simply reply to this message.\n\nWarm regards,\nTeam iNikola',
        example: { body_text: [['Asha', 'INK-7K2Q9P']] } },
      FOOTER, SITE_BUTTON,
    ],
  },
  {
    name: 'inikola_meeting_scheduled_v2', replaces: 'inikola_meeting_scheduled',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'iNikola | Consultation confirmed' },
      { type: 'BODY', text: 'Dear {{1}},\n\nYour consultation with iNikola is confirmed.\n\nDate and time: {{2}} IST\nJoining link: {{3}}\n\nA calendar invitation has also been sent to your email. Our team will review your requirements before the call so that the session is focused on your use case.\n\nWarm regards,\nTeam iNikola',
        example: { body_text: [['Asha', 'Mon, 21 Dec 2026, 11:00 am', 'https://cal.com/video/abc123']] } },
      FOOTER,
    ],
  },
  {
    name: 'inikola_meeting_reminder_v2', replaces: 'inikola_meeting_reminder',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'iNikola | Consultation reminder' },
      { type: 'BODY', text: 'Dear {{1}},\n\nThis is a reminder of your upcoming consultation with iNikola.\n\nDate and time: {{2}} IST\nJoining link: {{3}}\n\nIf you need to reschedule, please use the link in your calendar invitation or reply to this message.\n\nWarm regards,\nTeam iNikola',
        example: { body_text: [['Asha', 'Mon, 21 Dec 2026, 11:00 am', 'https://cal.com/video/abc123']] } },
      FOOTER,
    ],
  },
  {
    name: 'inikola_meeting_cancelled_v2', replaces: 'inikola_meeting_cancelled',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'iNikola | Consultation cancelled' },
      { type: 'BODY', text: 'Dear {{1}},\n\nYour consultation with iNikola scheduled for {{2}} IST has been cancelled.\n\nIf you would like to choose a new time, you can book a convenient slot here: {{3}}\n\nWarm regards,\nTeam iNikola',
        example: { body_text: [['Asha', 'Mon, 21 Dec 2026, 11:00 am', 'https://cal.com/amaninikola/30min']] } },
      FOOTER,
    ],
  },
]
const V2_FOR = Object.fromEntries(V2_TEMPLATES.map((t) => [t.replaces, t.name]))

// Cloud API error codes worth retrying later (throttling, temporary, billing).
const TRANSIENT_CODES = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131042, 131048, 131056, 133004])

export class MetaWhatsAppClient {
  constructor({ token, phoneNumberId, wabaId = '', templateSourceWabaId = '', appId = '', appSecret = '', verifyToken = '', webhookUrl = '', apiVersion = 'v24.0', lang = 'en', graphBase = 'https://graph.facebook.com' }, fetchImpl = fetchWithTimeout) {
    this.token = token
    Object.assign(this, { appId, appSecret, verifyToken, webhookUrl })
    this.phoneNumberId = phoneNumberId
    this.wabaId = wabaId
    this.templateSourceWabaId = templateSourceWabaId // copy missing inikola_* templates from here
    this.graph = `${graphBase.replace(/\/$/, '')}/${apiVersion}`
    this.url = `${graphBase.replace(/\/$/, '')}/${apiVersion}/${phoneNumberId}/messages`
    this.lang = lang
    this.fetch = fetchImpl
    this.provider = 'meta'
  }

  get configured() { return Boolean(this.token && this.phoneNumberId) }

  /**
   * Self-check without exposing secrets: is the token accepted, what state is
   * the sending number in, which templates are approved. Cached 5 minutes.
   */
  async status() {
    if (this.cache && Date.now() - this.cache.at < 5 * 60e3) return this.cache.value
    const get = async (path) => {
      const res = await this.fetch(`${this.graph}/${path}`, { headers: { Authorization: `Bearer ${this.token}` } }, 8000)
      const json = await res.json().catch(() => ({}))
      return { ok: res.ok, json }
    }
    const out = { provider: 'meta', tokenValid: false, phone: null, templates: null }
    try {
      const p = await get(`${this.phoneNumberId}?fields=display_phone_number,verified_name,status,quality_rating,name_status,code_verification_status`)
      out.tokenValid = p.ok || ![190, 102].includes(Number(p.json?.error?.code))
      out.phone = p.ok
        ? { id: this.phoneNumberId, number: p.json.display_phone_number, name: p.json.verified_name, status: p.json.status, nameStatus: p.json.name_status, quality: p.json.quality_rating }
        : { id: this.phoneNumberId, error: `${p.json?.error?.code || ''} ${p.json?.error?.message || ''}`.trim().slice(0, 160) }
      if (this.wabaId) {
        const t = await get(`${this.wabaId}/message_templates?fields=name,status,language&limit=100`)
        out.templates = t.ok
          ? Object.fromEntries((t.json.data || []).filter((x) => x.name.startsWith('inikola_')).map((x) => [x.name, x.status]))
          : { error: `${t.json?.error?.code || ''} ${t.json?.error?.message || ''}`.trim().slice(0, 160) }
        // The app must be associated with (subscribed to) the paying messaging
        // account; otherwise Meta resolves sends to the developer sandbox (131032).
        out.appSubscribed = await this.#ensureSubscribed(get)
        out.webhook = await this.#ensureWebhook()
        // Meta's own sent/delivered counts for the last 3 days (works without webhooks).
        try {
          const end = Math.floor(Date.now() / 1000), start = end - 3 * 86400
          const a = await get(`${this.wabaId}?fields=analytics.start(${start}).end(${end}).granularity(DAY)`)
          const pts = a.json?.analytics?.data_points
          out.delivery3d = a.ok && Array.isArray(pts)
            ? pts.filter((d) => d.sent || d.delivered).map((d) => ({ day: new Date(d.start * 1000).toISOString().slice(0, 10), sent: d.sent || 0, delivered: d.delivered || 0 }))
            : { error: `${a.json?.error?.code || ''} ${a.json?.error?.message || ''}`.trim().slice(0, 160) }
        } catch (err) { out.delivery3d = { error: String(err.message).slice(0, 80) } }
        if (t.ok) {
          this.#rememberApproved(t.json.data || [])
          const created = await this.#createMissingV2(out.templates)
          if (created) { out.templatesV2Submitted = created; for (const [n, r] of Object.entries(created)) if (r === 'submitted') out.templates[n] = 'PENDING' }
        }
        const haveAll = t.ok && Object.keys(out.templates || {}).filter((n) => !n.endsWith('_v2')).length >= 5
        if (t.ok && !haveAll && this.templateSourceWabaId && this.templateSourceWabaId !== this.wabaId) {
          const copied = await this.#copyMissingTemplates(out.templates, get)
          if (copied) { out.templatesCopied = copied; for (const [n, r] of Object.entries(copied)) if (r === 'submitted') out.templates[n] = 'PENDING' }
        }
      }
    } catch (err) {
      out.error = String(err.message).slice(0, 120)
    }
    this.cache = { at: Date.now(), value: out }
    return out
  }

  #rememberApproved(list) {
    this.approved = new Set(list.filter((x) => x.status === 'APPROVED').map((x) => x.name))
    this.approvedAt = Date.now()
  }

  async #createMissingV2(have) {
    if (this.lastV2 && Date.now() - this.lastV2 < 10 * 60e3) return null
    this.lastV2 = Date.now()
    const result = {}
    for (const t of V2_TEMPLATES) {
      if (have[t.name]) continue
      const res = await this.fetch(`${this.graph}/${this.wabaId}/message_templates`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: t.name, language: 'en', category: 'UTILITY', components: t.components }),
      }, 15000)
      const json = await res.json().catch(() => ({}))
      result[t.name] = res.ok ? 'submitted' : `error ${json?.error?.code || res.status}: ${(json?.error?.error_user_msg || json?.error?.message || '').slice(0, 160)}`
    }
    return Object.keys(result).length ? result : null
  }

  /** Use the professional v2 template once Meta has approved it (checked every 10 min). */
  async #pickName(name) {
    const v2 = V2_FOR[name]
    if (!v2 || !this.wabaId) return name
    if (!this.approved || Date.now() - (this.approvedAt || 0) > 10 * 60e3) {
      try {
        const res = await this.fetch(`${this.graph}/${this.wabaId}/message_templates?fields=name,status&limit=100`, { headers: { Authorization: `Bearer ${this.token}` } }, 8000)
        const json = await res.json().catch(() => ({}))
        if (res.ok) this.#rememberApproved(json.data || [])
        else this.approvedAt = Date.now() // don't hammer on errors; keep using v1
      } catch { this.approvedAt = Date.now() }
    }
    return this.approved?.has(v2) ? v2 : name
  }

  /**
   * Delivery receipts and failures (and customer replies) only arrive by
   * webhook. Register ours on the app with the app access token, once.
   */
  async #ensureWebhook() {
    if (!this.appId || !this.webhookUrl) return 'not configured'
    if (!this.appSecret || !this.verifyToken) return 'missing META_APP_SECRET or META_WA_VERIFY_TOKEN'
    const appToken = encodeURIComponent(`${this.appId}|${this.appSecret}`)
    try {
      const cur = await this.fetch(`${this.graph}/${this.appId}/subscriptions?access_token=${appToken}`, {}, 8000)
      const cj = await cur.json().catch(() => ({}))
      const sub = (cj.data || []).find((x) => x.object === 'whatsapp_business_account')
      const hasMessages = sub && (sub.fields || []).some((f) => (f.name || f) === 'messages')
      if (sub?.active && sub.callback_url === this.webhookUrl && hasMessages) return true
      if (this.lastWebhook && Date.now() - this.lastWebhook < 10 * 60e3) return 'pending'
      this.lastWebhook = Date.now()
      const form = new URLSearchParams({ object: 'whatsapp_business_account', callback_url: this.webhookUrl, verify_token: this.verifyToken, fields: 'messages', include_values: 'true' })
      const res = await this.fetch(`${this.graph}/${this.appId}/subscriptions?access_token=${appToken}`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString(),
      }, 20000)
      const json = await res.json().catch(() => ({}))
      return res.ok && json.success !== false ? 'registered now' : `error ${json?.error?.code || res.status}: ${(json?.error?.message || '').slice(0, 140)}`
    } catch (err) {
      return `error: ${String(err.message).slice(0, 80)}`
    }
  }

  async #ensureSubscribed(get) {
    try {
      const cur = await get(`${this.wabaId}/subscribed_apps`)
      if (cur.ok && (cur.json.data || []).length) return true
      if (this.lastSubscribe && Date.now() - this.lastSubscribe < 10 * 60e3) return false
      this.lastSubscribe = Date.now()
      const res = await this.fetch(`${this.graph}/${this.wabaId}/subscribed_apps`, { method: 'POST', headers: { Authorization: `Bearer ${this.token}` } }, 10000)
      const json = await res.json().catch(() => ({}))
      return res.ok && json.success !== false ? 'subscribed now' : `error ${json?.error?.code || res.status}: ${(json?.error?.message || '').slice(0, 120)}`
    } catch (err) {
      return `error: ${String(err.message).slice(0, 80)}`
    }
  }

  /**
   * One-time setup for a new messaging account: re-submit the approved
   * inikola_* templates from the old account (same name, text, examples).
   * Runs from the self-check, at most every 10 minutes, only for missing ones.
   */
  async #copyMissingTemplates(have, get) {
    if (this.lastCopy && Date.now() - this.lastCopy < 10 * 60e3) return null
    this.lastCopy = Date.now()
    const src = await get(`${this.templateSourceWabaId}/message_templates?fields=name,language,category,components,status&limit=100`)
    if (!src.ok) return { error: `${src.json?.error?.code || ''} ${src.json?.error?.message || ''}`.trim().slice(0, 160) }
    const result = {}
    for (const t of src.json.data || []) {
      if (!t.name?.startsWith('inikola_') || t.status !== 'APPROVED' || have[t.name]) continue
      const res = await this.fetch(`${this.graph}/${this.wabaId}/message_templates`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: t.name, language: t.language, category: t.category, components: cleanComponents(t.components) }),
      }, 15000)
      const json = await res.json().catch(() => ({}))
      result[t.name] = res.ok ? 'submitted' : `error ${json?.error?.code || res.status}: ${(json?.error?.error_user_msg || json?.error?.message || '').slice(0, 140)}`
    }
    return Object.keys(result).length ? result : null
  }

  /** templateId may be a known template ID or a template name. */
  async sendTemplate({ to, templateId, vars = [], clientMsgId }) {
    if (!this.configured) throw new Error('Meta WhatsApp is not configured')
    const base = TEMPLATE_NAMES[String(templateId)] || String(templateId)
    if (!/^[a-z0-9_]{1,512}$/.test(base)) throw new Error(`unknown WhatsApp template: ${templateId}`)
    const name = await this.#pickName(base)

    const body = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name,
        language: { code: this.lang },
        components: vars.length ? [{ type: 'body', parameters: vars.map((v) => ({ type: 'text', text: sanitizeVar(v) })) }] : [],
      },
    }
    if (clientMsgId) body.biz_opaque_callback_data = clientMsgId
    // The number is shared by more than one messaging account: say which one pays.
    if (this.wabaId && !this.noAccountParam) body.messaging_account_id = this.wabaId

    const post = async (b) => {
      try {
        const r = await this.fetch(this.url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(b),
        }, 15000)
        return { res: r, data: await r.json().catch(() => ({})) }
      } catch (err) {
        throw new TransientError(`meta network error: ${err.name}`)
      }
    }
    let { res, data } = await post(body)
    // Older API versions may not know the parameter: retry once without it.
    if (!res.ok && body.messaging_account_id && /messaging_account_id/i.test(JSON.stringify(data?.error || {}))) {
      this.noAccountParam = true
      delete body.messaging_account_id
      ;({ res, data } = await post(body))
    }
    if (res.ok && data?.messages?.[0]?.id) {
      return { providerId: data.messages[0].id, details: data.messages[0].message_status || 'accepted' }
    }
    const e = data?.error || {}
    const details = `${e.code || res.status} ${e.error_data?.details || e.message || ''}`.trim().slice(0, 300)
    log.warn('meta.send.rejected', { http: res.status, details, template: name })
    if (res.status === 429 || res.status >= 500 || TRANSIENT_CODES.has(Number(e.code))) {
      throw new TransientError(`meta: ${details}`)
    }
    throw new Error(`meta rejected: ${details}`)
  }
}

/** Template components as returned by GET, trimmed to what the create API accepts. */
export function cleanComponents(components = []) {
  return components.map((c) => {
    const out = { type: c.type }
    for (const k of ['format', 'text', 'example', 'buttons', 'add_security_recommendation', 'code_expiration_minutes']) if (c[k] !== undefined) out[k] = c[k]
    return out
  })
}

/** Meta signs webhook bodies with the app secret: X-Hub-Signature-256: sha256=<hex>. */
export function verifyMetaSignature(raw, signatureHeader, appSecret) {
  if (!appSecret || !signatureHeader) return false
  const expected = `sha256=${hmacHex(appSecret, raw)}`
  return safeEqual(String(signatureHeader), expected)
}
