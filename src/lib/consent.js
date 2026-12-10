/**
 * Cookie consent with Google Consent Mode v2.
 *
 * index.html (and every campaign page) sets all storage to "denied" before
 * GTM loads and re-applies a saved choice. This module shows a small,
 * non-blocking bar until the visitor chooses, then updates consent.
 * Plain DOM, so it works in the React app and the standalone pages alike.
 */
const KEY = 'inikola.consent.v1'

export function savedConsent() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null }
}

function gtagConsent(granted) {
  window.dataLayer = window.dataLayer || []
  // eslint-disable-next-line prefer-rest-params
  const gtag = window.gtag || function () { window.dataLayer.push(arguments) }
  const v = granted ? 'granted' : 'denied'
  gtag('consent', 'update', { analytics_storage: v, ad_storage: v, ad_user_data: v, ad_personalization: v })
  window.dataLayer.push({ event: 'consent_update', consent_analytics: v, consent_ads: v })
}

export function setConsent(granted) {
  try { localStorage.setItem(KEY, JSON.stringify({ granted, at: new Date().toISOString() })) } catch { /* blocked */ }
  gtagConsent(granted)
  document.getElementById('ink-consent')?.remove()
}

/** Re-open the banner (used by the "Cookie settings" footer link). */
export function openConsent() {
  try { localStorage.removeItem(KEY) } catch { /* blocked */ }
  mountConsentBanner(true)
}

export function mountConsentBanner(force = false) {
  if (typeof document === 'undefined') return
  if (!force && savedConsent()) return
  if (document.getElementById('ink-consent')) return

  const bar = document.createElement('div')
  bar.id = 'ink-consent'
  bar.setAttribute('role', 'region')
  bar.setAttribute('aria-label', 'Cookie consent')
  bar.innerHTML = `
    <p>We use analytics and advertising cookies to understand which pages and campaigns help people find us. Nothing is set until you agree. <a href="/privacy#cookies">Privacy policy</a></p>
    <div><button type="button" data-c="no">Decline</button><button type="button" data-c="yes">Accept</button></div>`
  const s = bar.style
  s.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483000;max-width:640px;margin:0 auto;display:flex;gap:16px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:14px 16px;border-radius:14px;background:#0B0C0E;color:#EDEEF0;font:14px/1.45 Inter,ui-sans-serif,system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.25)'
  bar.querySelector('p').style.cssText = 'margin:0;flex:1 1 320px;color:rgba(237,238,240,.8)'
  bar.querySelector('a').style.cssText = 'color:#fff;text-decoration:underline'
  bar.querySelectorAll('button').forEach((b) => {
    const primary = b.dataset.c === 'yes'
    b.style.cssText = `cursor:pointer;border-radius:999px;padding:8px 16px;font:500 14px Inter,ui-sans-serif,system-ui,sans-serif;margin-left:8px;border:1px solid ${primary ? '#fff' : 'rgba(255,255,255,.3)'};background:${primary ? '#fff' : 'transparent'};color:${primary ? '#0B0C0E' : '#fff'}`
    b.addEventListener('click', () => setConsent(primary))
  })
  document.body.appendChild(bar)
}
