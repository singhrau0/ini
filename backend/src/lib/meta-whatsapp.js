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

// Cloud API error codes worth retrying later (throttling, temporary, billing).
const TRANSIENT_CODES = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131042, 131048, 131056, 133004])

export class MetaWhatsAppClient {
  constructor({ token, phoneNumberId, apiVersion = 'v24.0', lang = 'en', graphBase = 'https://graph.facebook.com' }, fetchImpl = fetchWithTimeout) {
    this.token = token
    this.phoneNumberId = phoneNumberId
    this.url = `${graphBase.replace(/\/$/, '')}/${apiVersion}/${phoneNumberId}/messages`
    this.lang = lang
    this.fetch = fetchImpl
    this.provider = 'meta'
  }

  get configured() { return Boolean(this.token && this.phoneNumberId) }

  /** templateId may be a known template ID or a template name. */
  async sendTemplate({ to, templateId, vars = [], clientMsgId }) {
    if (!this.configured) throw new Error('Meta WhatsApp is not configured')
    const name = TEMPLATE_NAMES[String(templateId)] || String(templateId)
    if (!/^[a-z0-9_]{1,512}$/.test(name)) throw new Error(`unknown WhatsApp template: ${templateId}`)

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

    let res
    try {
      res = await this.fetch(this.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }, 15000)
    } catch (err) {
      throw new TransientError(`meta network error: ${err.name}`)
    }
    const data = await res.json().catch(() => ({}))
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

/** Meta signs webhook bodies with the app secret: X-Hub-Signature-256: sha256=<hex>. */
export function verifyMetaSignature(raw, signatureHeader, appSecret) {
  if (!appSecret || !signatureHeader) return false
  const expected = `sha256=${hmacHex(appSecret, raw)}`
  return safeEqual(String(signatureHeader), expected)
}
