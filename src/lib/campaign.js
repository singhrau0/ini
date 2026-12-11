import { submitLead } from './leads'
import { bindClickTracking } from './analytics'
import { mountConsentBanner } from './consent'

bindClickTracking()
setTimeout(() => mountConsentBanner(), 1200)

const variant = location.pathname.includes('/security-focus') ? 'security-focus' : 'generic'
const params = new URLSearchParams(location.search)
const attribution = Object.fromEntries(
  ['ag', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'gbraid', 'wbraid', 'fbclid']
    .map(key => [key, params.get(key) || ''])
)

export function trackCampaign(event, details = {}) {
  window.dataLayer = window.dataLayer || []
  window.dataLayer.push({ event, landing_variant: variant, ad_group: attribution.ag, ...details })
}

// Only predefined page labels enter analytics; form values containing personal
// details stay in the lead payload, never in the dataLayer.
document.addEventListener('click', event => {
  const link = event.target.closest('a, [data-book]')
  if (!link) return
  const href = link.getAttribute('href') || '#book'
  trackCampaign(href === '#book' ? 'cta_click' : 'landing_link_click', {
    link_target: href,
    link_text: link.textContent.trim(),
    placement: link.closest('.nav, .mobile-menu') ? 'header' : link.closest('footer') ? 'footer' : 'body',
  })
})

export function submitCampaignLead(data) {
  return submitLead({
    ...data, ...attribution, landing_variant: variant,
    companySize: data.size, interest: data.need,
    message: [data.problem, `Timing: ${data.start}`, `Budget: ${data.budget}`,
      `Industry: ${data.industry}`, `Requested slot (IST): ${data.slot_date || ''} ${data.slot_time || ''}`,
      `Call me: ${data.call_me || 'no'}`, `WhatsApp consent: ${data.whatsapp_consent || 'no'}`].join('\n'),
  }, `lp-${variant}`)
}

const API_BASE = (import.meta.env?.VITE_API_BASE || '').replace(/\/$/, '')

/** Free slots from our Cal.com calendar via the backend; null when unavailable. */
export async function fetchLiveSlots() {
  if (!API_BASE) return null
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 6000)
    const res = await fetch(`${API_BASE}/v1/slots`, { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok) return null
    const json = await res.json()
    return json && json.live && Array.isArray(json.days) ? json : null
  } catch {
    return null
  }
}

// Persist only the fields needed by the receipt, after successful delivery.
// Contact information never enters the redirect URL or analytics.
export function completeCampaignLead(data, result = {}) {
  const m = result.meeting || null
  try {
    sessionStorage.setItem('inikola.lastLead', JSON.stringify({
      name: data.name, slot_date: data.slot_date, slot_time: data.slot_time,
      call_me: data.call_me === 'yes' || data.call_me === 'on',
      ref: result.ref || '',
      whatsapp: Boolean(data.whatsapp_consent && data.phone),
      meeting: m ? { status: m.status, startLocal: m.startLocal || '', joinUrl: m.joinUrl || '', bookingUrl: m.bookingUrl || '' } : null,
      landing_variant: variant, ag: attribution.ag, source: `lp-${variant}`,
      receivedAt: Date.now(), _tracked: false,
    }))
  } catch { /* The receipt still works when browser storage is unavailable. */ }
  window.location.assign(`/lp/thank-you/index.html?v=${encodeURIComponent(variant)}`)
}
