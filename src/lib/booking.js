import { getAttribution, track } from './analytics'
import { lastContact } from './leads'

/**
 * Booking handoff to the scheduler (Cal.com today, Calendly supported).
 *
 * Pre-fills the visitor's name/email when they have just sent an enquiry in
 * this browser, and passes the lead reference + campaign parameters so the
 * booking webhook can attach the meeting to the right lead and campaign.
 *
 * A booking counts only when the scheduler itself reports success
 * (Cal.com `bookingSuccessfulV2`, Calendly `calendly.event_scheduled`) — never
 * on a click. The backend separately records it from the signed webhook.
 */
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']

export function bookingPrefill() {
  const c = lastContact() || {}
  const { first, last } = getAttribution()
  const t = Object.keys(last).some((k) => k.startsWith('utm_')) ? last : first
  const out = {}
  if (c.name) out.name = c.name
  if (c.email) out.email = c.email
  for (const k of UTM) if (t[k]) out[k] = t[k]
  return { values: out, leadRef: c.ref || '' }
}

let reported = false
export function reportBooking(provider) {
  if (reported) return
  reported = true
  track('booking_confirmed', { booking_provider: provider })
}

/** Calendly inline iframe: listen for its postMessage booking event. */
export function listenForCalendly() {
  const onMsg = (e) => {
    if (!/calendly\.com$/.test(new URL(e.origin).hostname)) return
    if (e.data?.event === 'calendly.event_scheduled') reportBooking('calendly')
  }
  window.addEventListener('message', onMsg)
  return () => window.removeEventListener('message', onMsg)
}

/** Add prefill + tracking parameters to a Calendly URL. */
export function calendlyUrl(raw) {
  const u = new URL(raw)
  const { values } = bookingPrefill()
  if (values.name) u.searchParams.set('name', values.name)
  if (values.email) u.searchParams.set('email', values.email)
  for (const k of UTM) if (values[k]) u.searchParams.set(k, values[k])
  u.searchParams.set('embed_domain', window.location.hostname)
  u.searchParams.set('embed_type', 'Inline')
  return u.toString()
}
