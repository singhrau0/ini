/**
 * Server-side email over SMTP (Hostinger, Google Workspace or any provider).
 *
 * Replaces the old "open your mail app" fallback: the visitor never sees an
 * email client. Credentials live only in Lambda environment variables.
 */
import { TransientError, log } from './util.js'

export class Mailer {
  constructor(cfg = {}, transport = null) {
    this.cfg = cfg
    this.transport = transport
  }

  get configured() {
    return Boolean(this.transport || (this.cfg.host && this.cfg.user && this.cfg.pass && this.cfg.from))
  }

  async #getTransport() {
    if (this.transport) return this.transport
    const { default: nodemailer } = await import('nodemailer')
    const port = Number(this.cfg.port) || 465
    this.transport = nodemailer.createTransport({
      host: this.cfg.host,
      port,
      secure: port === 465,
      auth: { user: this.cfg.user, pass: this.cfg.pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    })
    return this.transport
  }

  /** Connects and logs in to the SMTP server without sending anything. */
  async verify() {
    if (!this.configured) return { ok: false, error: 'not configured' }
    try {
      const t = await this.#getTransport()
      if (typeof t.verify === 'function') await t.verify()
      return { ok: true }
    } catch (err) {
      return { ok: false, code: err.responseCode || err.code || '', error: String(err.message || err).replace(/\s+/g, ' ').slice(0, 200) }
    }
  }

  /** { to, subject, text, html, replyTo } → { messageId } */
  async send(msg) {
    const t = await this.#getTransport()
    try {
      const info = await t.sendMail({ from: this.cfg.from, ...msg })
      return { messageId: info?.messageId || '' }
    } catch (err) {
      const code = Number(err.responseCode) || 0
      log.warn('mail.error', { code, error: String(err.message).slice(0, 160) })
      // 5xx = permanent (bad address, auth failure). Anything else: retry later.
      if (code >= 500) throw new Error(`smtp ${code}`)
      throw new TransientError(`smtp ${code || err.code || 'error'}`)
    }
  }
}
