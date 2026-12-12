/**
 * Validation and normalisation of website lead submissions.
 * Every string is trimmed and length-capped; unknown keys are dropped.
 */

const MAX = {
  name: 120, email: 160, company: 160, role: 120, phone: 32, companySize: 40,
  interest: 120, message: 4000, source: 60, page: 300, landingPage: 300, referrer: 500,
  utm: 200, clickId: 300, extra: 300, budget: 80, timing: 80, industry: 120, slot: 60,
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']
const CLICK_KEYS = ['gclid', 'gbraid', 'wbraid', 'fbclid', 'li_fat_id', 'msclkid']

const FREE_MAIL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'outlook.com', 'hotmail.com',
  'live.com', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com', 'rediffmail.com',
  'aol.com', 'zoho.com', 'yandex.com', 'gmx.com',
])

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v).slice(0, max) : '')
const yes = (v) => v === true || v === 'yes' || v === 'on' || v === 'true' || v === '1'

/**
 * Normalise an Indian-first phone number to E.164 digits without '+'
 * (the format Gupshup expects: 919876543210). Returns '' when unusable.
 */
export function normalizePhone(raw, defaultCountry = '91') {
  if (!raw) return ''
  let s = String(raw).trim()
  const hadPlus = s.startsWith('+')
  let d = s.replace(/\D/g, '')
  if (!d) return ''
  if (d.startsWith('00')) d = d.slice(2)
  else if (!hadPlus) {
    if (d.length === 11 && d.startsWith('0')) d = defaultCountry + d.slice(1)
    else if (d.length === 10) d = defaultCountry + d
  }
  if (d.length < 10 || d.length > 15) return ''
  // Indian mobiles: 91 + 10 digits starting 6-9.
  if (d.startsWith('91') && !/^91[6-9]\d{9}$/.test(d)) return ''
  return d
}

export const isWorkEmail = (email) => {
  const domain = email.split('@')[1] || ''
  return Boolean(domain) && !FREE_MAIL.has(domain)
}

export function parseLeadInput(body) {
  const errors = {}
  const b = body && typeof body === 'object' ? body : {}

  const lead = {
    name: str(b.name, MAX.name),
    email: str(b.email, MAX.email).toLowerCase(),
    company: str(b.company, MAX.company),
    role: str(b.role, MAX.role),
    phoneRaw: str(b.phone, MAX.phone),
    companySize: str(b.companySize || b.size, MAX.companySize),
    interest: str(b.interest || b.need, MAX.interest),
    message: str(b.message, MAX.message),
    budget: str(b.budget, MAX.budget),
    timing: str(b.start || b.timing, MAX.timing),
    industry: str(b.industry, MAX.industry),
    requestedSlot: [str(b.slot_date, MAX.slot), str(b.slot_time, MAX.slot)].filter(Boolean).join(' '),
    callRequested: yes(b.call_me),
    source: str(b.source, MAX.source) || 'website',
    page: str(b.page, MAX.page),
    landingPage: str(b.landingPage, MAX.landingPage),
    referrer: str(b.referrer, MAX.referrer),
    landingVariant: str(b.landing_variant, MAX.extra),
    adGroup: str(b.ag, MAX.extra),
    clientEventId: str(b.clientEventId, 80).replace(/[^\w-]/g, ''),
    gaClientId: str(b.gaClientId, 80).replace(/[^\w.]/g, ''),
    consent: {
      whatsapp: yes(b.whatsapp_consent ?? b.whatsappConsent),
      marketing: yes(b.marketing_consent ?? b.marketingConsent),
      text: str(b.consentText, 600),
    },
    attribution: {},
  }
  for (const k of UTM_KEYS) lead.attribution[k] = str(b[k], MAX.utm)
  for (const k of CLICK_KEYS) lead.attribution[k] = str(b[k], MAX.clickId)
  if (b.firstTouch && typeof b.firstTouch === 'object') {
    lead.firstTouch = {}
    for (const k of [...UTM_KEYS, ...CLICK_KEYS, 'landingPage', 'referrer', 'at']) {
      const v = str(b.firstTouch[k], MAX.referrer)
      if (v) lead.firstTouch[k] = v
    }
  }

  if (!lead.name) errors.name = 'required'
  if (!lead.email) errors.email = 'required'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(lead.email)) errors.email = 'invalid'

  lead.phone = normalizePhone(lead.phoneRaw)
  if (lead.phoneRaw && !lead.phone) errors.phone = 'invalid'
  // WhatsApp consent is meaningless without a number to message.
  if (lead.consent.whatsapp && !lead.phone) lead.consent.whatsapp = false

  // Spam heuristics that do not need a third party.
  const links = (lead.message.match(/https?:\/\//gi) || []).length
  const spam = []
  if (links > 3) spam.push('too_many_links')
  if (typeof b.website === 'string' && b.website.trim()) spam.push('honeypot')
  const elapsed = Number(b.elapsedMs)
  // Bots submit instantly; people with autofill can be quick, so keep this low.
  if (Number.isFinite(elapsed) && elapsed > 0 && elapsed < 1500) spam.push('too_fast')

  return { lead, errors, spam }
}
