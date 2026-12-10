import { App } from '../src/app.js'
import { MemoryStore } from '../src/lib/store-memory.js'

export const TEMPLATES = {
  enquiryReceived: '1001', meetingScheduled: '1002', meetingReminder: '1003',
  meetingCancelled: '1004', consultationFollowup: '1005',
}

export function makeConfig(over = {}) {
  return {
    stage: 'test', allowedOrigins: ['https://inikola.com'], adminToken: 'a'.repeat(40),
    siteUrl: 'https://inikola.com', bookingUrl: 'https://cal.com/amaninikola/30min', timeZone: 'Asia/Kolkata',
    rateLimit: { perIpPer10Min: 6, perEmailPerHour: 3 },
    sheet: { url: '', secret: '' },
    gupshup: {
      endpoint: 'https://gw.test', userId: '2000', token: 't', webhookToken: 'w'.repeat(24),
      testMode: false, testRecipients: [], templates: { ...TEMPLATES },
    },
    automation: { reminderOffsetsMin: [1440, 60], followupAfterHours: 48, quietStartHour: 10, quietEndHour: 19, maxJobAttempts: 5 },
    calcom: { secret: 'calsecret' },
    calendly: { signingKey: 'calendlykey' },
    ga4: { measurementId: '', apiSecret: '' },
    ...over,
  }
}

/** Fake Gupshup client recording every send. */
export function fakeWa({ fail } = {}) {
  const sent = []
  return {
    sent,
    configured: true,
    async sendTemplate(p) {
      if (fail) { const e = new Error(fail.message); e.transient = fail.transient; throw e }
      sent.push(p)
      return { providerId: `gs-${sent.length}` }
    },
  }
}

export function makeApp({ config, wa, start = '2026-12-10T06:00:00.000Z' } = {}) {
  let t = new Date(start).getTime()
  const clock = { now: () => new Date(t), advance: (ms) => { t += ms } }
  const store = new MemoryStore()
  const gupshup = wa || fakeWa()
  const app = new App({ config: config || makeConfig(), store, gupshup, fetchImpl: async () => ({ ok: true }), now: clock.now })
  return { app, store, wa: gupshup, clock }
}

export const leadBody = (over = {}) => ({
  name: 'Asha Rao', email: 'asha@acme.in', company: 'Acme', role: 'Head of Data', phone: '98765 43210',
  companySize: '1,000 – 5,000', interest: 'Secure RAG / enterprise search', message: 'We want a private copilot over our policy documents.',
  source: 'contact', page: '/contact', utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'private-ai', gclid: 'abc',
  whatsapp_consent: 'yes', elapsedMs: 15000, clientEventId: `ce-${Math.random()}`, ...over,
})
