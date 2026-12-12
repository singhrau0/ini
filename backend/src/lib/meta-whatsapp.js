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
  constructor({ token, phoneNumberId, wabaId = '', apiVersion = 'v24.0', lang = 'en', graphBase = 'https://graph.facebook.com' }, fetchImpl = fetchWithTimeout) {
    this.token = token
    this.phoneNumberId = phoneNumberId
    this.wabaId = wabaId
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
      }
    } catch (err) {
      out.error = String(err.message).slice(0, 120)
    }
    this.cache = { at: Date.now(), value: out }
    return out
  }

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
