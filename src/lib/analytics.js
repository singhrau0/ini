/**
 * One place for marketing measurement on inikola.com.
 *
 *  - track(): pushes a named event to the GTM dataLayer. Personal data
 *    (name, email, phone, message) is stripped, so tags configured in GTM can
 *    never forward it to Google, Meta or LinkedIn by accident.
 *  - Attribution: first touch (kept 90 days in localStorage) and last touch
 *    (this session), with UTM parameters and ad click ids. Sent with every lead
 *    so the CRM knows which campaign produced it.
 *  - Delegated click tracking for WhatsApp, phone, email, brochure and
 *    booking CTAs, wherever those links appear.
 *
 * Event names (configure GTM triggers on these):
 *   page_view_virtual  SPA route change              { page_path }
 *   form_start         first interaction with a form { form_source }
 *   generate_lead      lead ACCEPTED by the backend  { form_source, lead_interest }
 *   booking_confirmed  scheduler reported a booking  { booking_provider }
 *   whatsapp_click / phone_click / email_click / brochure_download / book_cta_click  { placement, link_target }
 */

const FIRST_KEY = 'inikola.attr.first'
const LAST_KEY = 'inikola.attr.last'
const FIRST_TTL_MS = 90 * 86400e3
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'li_fat_id', 'msclkid']
const PII = /^(name|email|phone|message|company|role|first_?name|last_?name|problem)$/i

export function track(event, params = {}) {
  if (typeof window === 'undefined') return
  const clean = {}
  for (const [k, v] of Object.entries(params)) {
    if (PII.test(k) || v === undefined || v === null || v === '') continue
    clean[k] = typeof v === 'string' ? v.slice(0, 100) : v
  }
  window.dataLayer = window.dataLayer || []
  window.dataLayer.push({ event, ...clean })
}

const read = (store, key) => {
  try { return JSON.parse(store.getItem(key) || 'null') } catch { return null }
}
const write = (store, key, value) => {
  try { store.setItem(key, JSON.stringify(value)) } catch { /* storage blocked */ }
}

/** Record this visit's touch. Call once per page load. */
export function captureAttribution() {
  if (typeof window === 'undefined') return {}
  const p = new URLSearchParams(window.location.search)
  const touch = { landingPage: window.location.pathname, referrer: document.referrer || 'direct', at: new Date().toISOString() }
  let hasCampaign = false
  for (const k of PARAMS) {
    const v = p.get(k)
    if (v) { touch[k] = v.slice(0, 200); hasCampaign = true }
  }
  const external = document.referrer && !document.referrer.includes(window.location.hostname)

  const first = read(localStorage, FIRST_KEY)
  if (!first || Date.now() - new Date(first.at).getTime() > FIRST_TTL_MS) write(localStorage, FIRST_KEY, touch)

  // Last touch changes only when a new campaign/referrer brings the visitor in.
  const last = read(sessionStorage, LAST_KEY)
  if (!last || hasCampaign || external) write(sessionStorage, LAST_KEY, touch)
  return getAttribution()
}

export function getAttribution() {
  if (typeof window === 'undefined') return { first: {}, last: {} }
  return { first: read(localStorage, FIRST_KEY) || {}, last: read(sessionStorage, LAST_KEY) || {} }
}

/** GA4 client id from the _ga cookie (only present once analytics consent is given). */
export function getGaClientId() {
  try {
    const m = document.cookie.match(/(?:^|;\s*)_ga=GA\d\.\d\.(\d+\.\d+)/)
    return m ? m[1] : ''
  } catch {
    return ''
  }
}

const placementOf = (el) =>
  el.closest('header, nav, .nav, .mobile-menu') ? 'header' : el.closest('footer') ? 'footer' : 'body'

let clicksBound = false
/** Delegated click tracking for contact and conversion links anywhere on the page. */
export function bindClickTracking() {
  if (clicksBound || typeof document === 'undefined') return
  clicksBound = true
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]')
    if (!a) return
    const href = a.getAttribute('href') || ''
    const base = { placement: a.dataset.placement || placementOf(a), page_path: window.location.pathname }
    if (/wa\.me|api\.whatsapp\.com|whatsapp:/.test(href)) track('whatsapp_click', base)
    else if (href.startsWith('tel:')) track('phone_click', base)
    else if (href.startsWith('mailto:')) track('email_click', base)
    else if (/\.pdf($|\?)/i.test(href)) track('brochure_download', { ...base, link_target: href.split('/').pop() })
    else if (/^\/book(\/|$|\?|#)/.test(href) || /cal\.com|calendly\.com/.test(href)) track('book_cta_click', { ...base, link_target: href.slice(0, 80) })
  }, { capture: true })
}

export function trackPageView(path) {
  track('page_view_virtual', { page_path: path, page_title: typeof document !== 'undefined' ? document.title : '' })
}

/** Random id used to de-duplicate a lead between browser retries and server. */
export function newEventId() {
  try { return crypto.randomUUID() } catch { return `${Date.now()}-${Math.random().toString(36).slice(2)}` }
}
