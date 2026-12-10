/**
 * Gupshup Conversation Cloud — WhatsApp template sends.
 *
 * This account uses the enterprise Gateway API documented in the console under
 * Integrations → APIs → WhatsApp API (not the older api.gupshup.io/wa/api/v1
 * self-serve API). Auth is the project's CLIENT ID (userid) plus a bearer
 * SECRET TOKEN; only Meta-approved templates can be sent, addressed by the
 * numeric template ID Gupshup shows next to each approved template.
 *
 * Human replies inside the 24-hour window happen in Gupshup Agent Assist,
 * not here.
 */
import { fetchWithTimeout, TransientError, log } from './util.js'

export class GupshupClient {
  constructor({ endpoint, userId, token }, fetchImpl = fetchWithTimeout) {
    this.endpoint = endpoint
    this.userId = userId
    this.token = token
    this.fetch = fetchImpl
  }

  get configured() { return Boolean(this.endpoint && this.userId && this.token) }

  /**
   * @param {object} p
   * @param {string} p.to          E.164 digits, e.g. 919305009726
   * @param {string} p.templateId  Gupshup/Meta template ID
   * @param {string[]} p.vars      body variables in order ({{1}}, {{2}} …)
   * @param {string} p.clientMsgId our id, echoed back on delivery reports
   */
  async sendTemplate({ to, templateId, vars = [], clientMsgId }) {
    if (!this.configured) throw new Error('Gupshup is not configured')
    const form = new URLSearchParams({
      send_to: to,
      msg_type: 'text',
      userid: this.userId,
      auth_scheme: 'plain',
      v: '1.1',
      format: 'json',
      method: 'SendMessage',
      isHSM: 'true',
      isTemplate: 'true',
      whatsAppTemplateId: templateId,
    })
    if (clientMsgId) form.set('msg_id', clientMsgId)
    vars.forEach((v, i) => form.set(`var${i + 1}`, sanitizeVar(v)))

    let res
    try {
      res = await this.fetch(this.endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: form.toString(),
      }, 15000)
    } catch (err) {
      throw new TransientError(`gupshup network error: ${err.name}`)
    }

    const text = await res.text()
    if (res.status === 429 || res.status >= 500) throw new TransientError(`gupshup http ${res.status}`)
    let data = null
    try { data = JSON.parse(text) } catch { /* non-JSON error page */ }
    const r = data?.response || {}
    if (!res.ok || String(r.status).toLowerCase() !== 'success') {
      const details = String(r.details || r.message || text).slice(0, 300)
      log.warn('gupshup.send.rejected', { http: res.status, details, templateId })
      const err = new Error(`gupshup rejected: ${details}`)
      // Throttling and wallet top-up problems are worth retrying later.
      if (/throttl|rate|try again|temporar|insufficient|balance|credit/i.test(details)) err.transient = true
      throw err
    }
    return { providerId: String(r.id || ''), details: r.details || '' }
  }
}

/** WhatsApp rejects newlines/tabs and 4+ consecutive spaces inside template variables. */
export function sanitizeVar(v) {
  return String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, '   ').trim().slice(0, 1000) || '-'
}
