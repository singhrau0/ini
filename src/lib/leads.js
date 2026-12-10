import { site } from '../data/site'
import { captureAttribution, getAttribution, getGaClientId, newEventId } from './analytics'

/**
 * Lead delivery.
 *
 *   VITE_LEAD_ENDPOINT   any URL that accepts a JSON POST.
 *                        Production: the iNikola backend  …/v1/leads
 *                        (it also forwards to the Google Sheet).
 *                        Still works with the Apps Script /exec URL directly.
 *
 * With nothing configured the form still works: the lead is kept in
 * localStorage and the visitor's mail client opens with the details
 * pre-filled, so no enquiry is silently lost.
 *
 * Returns { ok, delivery: 'endpoint' | 'mailto', ref? }. Only 'endpoint'
 * counts as a conversion.
 */
const ENDPOINT = import.meta.env?.VITE_LEAD_ENDPOINT || ''
const STORE_KEY = 'inikola.leads'
const pageLoadedAt = typeof performance !== 'undefined' ? performance.timeOrigin : Date.now()

if (typeof window !== 'undefined') captureAttribution()

const persist = (lead) => {
  try {
    const all = JSON.parse(localStorage.getItem(STORE_KEY) || '[]')
    all.push(lead)
    localStorage.setItem(STORE_KEY, JSON.stringify(all.slice(-20)))
  } catch {
    /* private browsing — nothing to do */
  }
}
const forget = (clientEventId) => {
  try {
    const all = JSON.parse(localStorage.getItem(STORE_KEY) || '[]')
    localStorage.setItem(STORE_KEY, JSON.stringify(all.filter((l) => l.clientEventId !== clientEventId)))
  } catch { /* ignore */ }
}

const SKIP_IN_MAIL = new Set(['clientEventId', 'elapsedMs', 'gaClientId', 'firstTouch', 'consentText'])
const mailtoFallback = (lead) => {
  const lines = Object.entries(lead)
    .filter(([k, v]) => !SKIP_IN_MAIL.has(k) && v !== '' && v != null && typeof v !== 'object')
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')
  const subject = `New enquiry — ${lead.source || 'website'}${lead.company ? ` — ${lead.company}` : ''}`
  window.location.href = `mailto:${site.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines)}`
}

/** Remember who just enquired so the scheduler can be pre-filled (this browser only). */
const rememberContact = (lead, ref) => {
  try {
    sessionStorage.setItem('inikola.contact', JSON.stringify({
      name: lead.name || '', email: lead.email || '', ref: ref || '',
      whatsapp: Boolean(lead.whatsapp_consent && lead.phone),
    }))
  } catch { /* ignore */ }
}
export const lastContact = () => {
  try { return JSON.parse(sessionStorage.getItem('inikola.contact') || 'null') } catch { return null }
}

export async function submitLead(fields, source = 'website', { formStartedAt } = {}) {
  const { first, last } = getAttribution()
  const lead = {
    ...last, // utm_* and click ids of the visit that converted
    ...fields,
    source,
    submittedAt: new Date().toISOString(),
    page: window.location.pathname,
    landingPage: last.landingPage || first.landingPage || '',
    referrer: last.referrer || first.referrer || '',
    firstTouch: first,
    clientEventId: newEventId(),
    elapsedMs: Math.round(Date.now() - (formStartedAt || pageLoadedAt)),
    gaClientId: getGaClientId(),
  }
  delete lead.at

  persist(lead)
  rememberContact(lead)

  if (!ENDPOINT) {
    mailtoFallback(lead)
    return { ok: true, delivery: 'mailto' }
  }

  const send = () => fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(lead),
  })

  try {
    let res = await send()
    // One quiet retry for a flaky network or a cold start; clientEventId keeps it idempotent.
    if (res.status >= 500) res = await send()
    if (res.status === 422) {
      const body = await res.json().catch(() => ({}))
      return { ok: false, delivery: 'rejected', errors: body.errors || {} }
    }
    if (!res.ok) throw new Error(`Lead endpoint returned ${res.status}`)
    let ref = ''
    if (res.headers.get('content-type')?.includes('application/json')) {
      const result = await res.json()
      if (result.ok === false || result.success === false) throw new Error('Lead endpoint rejected the enquiry')
      ref = result.ref || ''
    }
    forget(lead.clientEventId)
    rememberContact(lead, ref)
    return { ok: true, delivery: 'endpoint', ref }
  } catch (err) {
    // The lead is already in localStorage; give the visitor a working path out.
    mailtoFallback(lead)
    return { ok: true, delivery: 'mailto', warning: err.message }
  }
}

/** Console helper for recovering leads that never reached the endpoint. */
export const exportStoredLeads = () => {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || '[]')
  } catch {
    return []
  }
}
