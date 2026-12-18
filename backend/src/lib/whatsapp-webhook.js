/**
 * Parse Gupshup WhatsApp webhooks into a flat list of events.
 * Supports both formats the console offers: "Meta format (v3)" (same shape as
 * the WhatsApp Cloud API) and "Gupshup format (v2)".
 *
 *   { kind: 'message', id, from, name, text, at }
 *   { kind: 'status',  id, status: sent|delivered|read|failed, recipient, error, at }
 */
export function parseWhatsappWebhook(body) {
  const out = []
  if (!body || typeof body !== 'object') return out

  // Meta v3
  if (Array.isArray(body.entry)) {
    for (const entry of body.entry) {
      for (const change of entry.changes || []) {
        const v = change.value || {}
        const names = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile?.name || '']))
        for (const m of v.messages || []) {
          out.push({
            kind: 'message', id: m.id, from: m.from, name: names[m.from] || '',
            text: messageText(m), type: m.type, at: tsToIso(m.timestamp),
          })
        }
        for (const s of v.statuses || []) {
          out.push({
            kind: 'status', id: s.id, status: s.status, recipient: s.recipient_id,
            gsId: s.gs_id || s.meta_msg_id || '',
            error: s.errors?.[0] ? `${s.errors[0].code} ${s.errors[0].title || s.errors[0].message || ''} ${s.errors[0].error_data?.details || ''}`.trim() : '',
            at: tsToIso(s.timestamp),
          })
        }
      }
    }
    return out
  }

  // Gupshup v2
  if (body.type === 'message' && body.payload) {
    const p = body.payload
    out.push({
      kind: 'message', id: p.id, from: p.source || p.sender?.phone, name: p.sender?.name || '',
      text: p.payload?.text || p.payload?.title || '', type: p.type, at: tsToIso(body.timestamp),
    })
  } else if (body.type === 'message-event' && body.payload) {
    const p = body.payload
    const map = { enqueued: 'sent', sent: 'sent', delivered: 'delivered', read: 'read', failed: 'failed' }
    out.push({
      kind: 'status', id: p.gsId || p.id, gsId: p.id, status: map[p.type] || p.type, recipient: p.destination,
      error: p.payload?.reason || '', at: tsToIso(body.timestamp),
    })
  }
  return out
}

function messageText(m) {
  switch (m.type) {
    case 'text': return m.text?.body || ''
    case 'button': return m.button?.text || m.button?.payload || ''
    case 'interactive': return m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || ''
    default: return `[${m.type}]`
  }
}

function tsToIso(ts) {
  const n = Number(ts)
  if (!Number.isFinite(n) || n <= 0) return new Date().toISOString()
  return new Date(n > 1e12 ? n : n * 1000).toISOString()
}

const STOP = /^\s*(stop|stop all|unsubscribe|opt ?out|block)\s*[.!]?\s*$/i
const START = /^\s*(start|subscribe|opt ?in|unstop)\s*[.!]?\s*$/i
export const isOptOut = (text) => STOP.test(text || '')
export const isOptIn = (text) => START.test(text || '')
