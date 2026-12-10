import { fetchWithTimeout, log } from './util.js'

/**
 * Forward a lead to the existing Google Apps Script web app so the team's
 * sheet and email alert keep working. Best effort: a failure is logged and
 * recorded on the lead, never surfaced to the visitor.
 */
export async function forwardToSheet(cfg, payload, fetchImpl = fetchWithTimeout) {
  if (!cfg.url) return { skipped: 'not_configured' }
  try {
    const res = await fetchImpl(cfg.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, _secret: cfg.secret || undefined }),
      redirect: 'follow', // Apps Script answers via a 302 to googleusercontent.com
    }, 8000)
    const ok = res.ok
    if (!ok) log.warn('sheet.forward.failed', { status: res.status })
    return { ok }
  } catch (err) {
    log.warn('sheet.forward.error', { error: err.name })
    return { ok: false }
  }
}

/**
 * GA4 Measurement Protocol for conversions that happen off the website
 * (a booking confirmed by webhook, a lead marked qualified by the team).
 * Needs the visitor's GA client id, which the website sends with the lead.
 */
export async function sendGa4Event(cfg, { clientId, name, params = {} }, fetchImpl = fetchWithTimeout) {
  if (!cfg.measurementId || !cfg.apiSecret || !clientId) return { skipped: true }
  const url = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(cfg.measurementId)}&api_secret=${encodeURIComponent(cfg.apiSecret)}`
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      body: JSON.stringify({ client_id: clientId, non_personalized_ads: false, events: [{ name, params }] }),
    }, 5000)
    return { ok: res.ok }
  } catch (err) {
    log.warn('ga4.mp.error', { error: err.name, name })
    return { ok: false }
  }
}
