import { submitLead } from './leads'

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
