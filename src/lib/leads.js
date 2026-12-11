import { site } from '../data/site'
import { captureAttribution, getAttribution, getGaClientId, newEventId } from './analytics'

/**
 * Lead delivery.
 *
 *   VITE_LEAD_ENDPOINT   the iNikola backend  …/v1/leads  (set by the deploy
 *                        workflow from the backend stack output). Still works
 *                        with the Apps Script /exec URL directly.
 *
 * The visitor never sees their mail app. If the server cannot be reached the
 * enquiry is kept on this device and resent automatically (same clientEventId,
 * so the server never counts it twice), and the form offers WhatsApp / email
 * links as a direct alternative.
 *
 * Returns { ok, delivery: 'endpoint' | 'queued' | 'rejected', ref?, meeting? }.
 * Only 'endpoint' counts as a conversion.
 */
const ENDPOINT = import.meta.env?.VITE_LEAD_ENDPOINT || ''
const STORE_KEY = 'inikola.leads'
const pageLoadedAt = typeof performance !== 'undefined' ? performance.timeOrigin : Date.now()
const WEEK = 7 * 24 * 60 * 60 * 1000

const readPending = () => {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]') } catch { return [] }
}
const persist = (lead) => {
  try {
    const all = readPending()
    all.push(lead)
    localStorage.setItem(STORE_KEY, JSON.stringify(all.slice(-20)))
  } catch {
    /* private browsing — nothing to do */
  }
}
const forget = (clientEventId) => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(readPending().filter((l) => l.clientEventId !== clientEventId)))
  } catch { /* ignore */ }
}

/** Remember who just enquired so the thank-you page and scheduler can be pre-filled (this browser only). */
const rememberContact = (lead, ref, meeting) => {
  try {
    sessionStorage.setItem('inikola.contact', JSON.stringify({
      name: lead.name || '', email: lead.email || '', ref: ref || '',
      whatsapp: Boolean(lead.whatsapp_consent && lead.phone),
      meeting: meeting || null,
    }))
  } catch { /* ignore */ }
}
export const lastContact = () => {
  try { return JSON.parse(sessionStorage.getItem('inikola.contact') || 'null') } catch { return null }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** POST with up to 3 attempts. Returns the parsed result or throws. */
async function deliver(lead, { attempts = 3, keepalive = false } = {}) {
  let lastErr
  for (let i = 0; i < attempts; i++) {
    if (i) await wait(i === 1 ? 1500 : 4000)
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(lead),
        keepalive,
      })
      if (res.status === 422) {
        const body = await res.json().catch(() => ({}))
        return { rejected: true, errors: body.errors || {} }
      }
      if (res.status === 429) return { rateLimited: true }
      if (!res.ok) throw new Error(`Lead endpoint returned ${res.status}`)
      let result = {}
      if (res.headers.get('content-type')?.includes('application/json')) {
        result = await res.json()
        if (result.ok === false || result.success === false) throw new Error('Lead endpoint rejected the enquiry')
      }
      return { ok: true, ref: result.ref || '', meeting: result.meeting || null }
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr || new Error('Lead endpoint unreachable')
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
    console.error('[iNikola] VITE_LEAD_ENDPOINT is not set; enquiry kept on this device only.')
    return { ok: false, delivery: 'queued' }
  }

  try {
    const r = await deliver(lead)
    if (r.rejected) {
      forget(lead.clientEventId)
      return { ok: false, delivery: 'rejected', errors: r.errors }
    }
    if (r.rateLimited) {
      forget(lead.clientEventId)
      return { ok: false, delivery: 'rate_limited' }
    }
    forget(lead.clientEventId)
    // Earlier failed attempts of the same enquiry must not be resent later.
    try {
      const email = String(lead.email || '').toLowerCase()
      if (email) localStorage.setItem(STORE_KEY, JSON.stringify(readPending().filter((l) => String(l.email || '').toLowerCase() !== email)))
    } catch { /* ignore */ }
    rememberContact(lead, r.ref, r.meeting)
    return { ok: true, delivery: 'endpoint', ref: r.ref, meeting: r.meeting }
  } catch (err) {
    // Kept in localStorage; resendPending() retries on the next page view.
    return { ok: false, delivery: 'queued', warning: err.message }
  }
}

/** Quietly resend enquiries that could not be delivered earlier. */
let resending = false
export async function resendPending() {
  if (!ENDPOINT || typeof window === 'undefined' || resending) return 0
  resending = true
  try { return await resendAll() } finally { resending = false }
}
async function resendAll() {
  const pending = readPending().filter((l) => l.clientEventId && Date.now() - new Date(l.submittedAt).getTime() < WEEK)
  let sent = 0
  for (const lead of pending) {
    try {
      const r = await deliver({ ...lead, resent: 'yes' }, { attempts: 1, keepalive: true })
      if (r.ok || r.rejected || r.rateLimited) forget(lead.clientEventId)
      if (r.ok) sent++
    } catch { /* try again next visit */ }
  }
  return sent
}

if (typeof window !== 'undefined') captureAttribution()

/** Console helper for recovering leads that never reached the endpoint. */
export const exportStoredLeads = () => readPending()
