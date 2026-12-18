/**
 * Booking webhooks from Cal.com (current scheduler) and Calendly (supported
 * alternative). Both are verified and normalised into one shape:
 *
 *   { provider, eventId, action: 'scheduled'|'rescheduled'|'cancelled'|'ignored',
 *     uid, previousUid, startTime, endTime, joinUrl, cancelUrl, rescheduleUrl,
 *     invitee: { name, email, phone }, leadRef, tracking: { utm_* }, reason }
 */
import { hmacHex, safeEqual } from './util.js'

// ---------- Cal.com -------------------------------------------------------

/** x-cal-signature-256 = hex HMAC-SHA256(raw body, secret). */
export function verifyCalcom(rawBody, headers, secret) {
  if (!secret) return false
  const sig = header(headers, 'x-cal-signature-256')
  return safeEqual(sig.toLowerCase(), hmacHex(secret, rawBody))
}

export function normalizeCalcom(body) {
  const trigger = body?.triggerEvent
  const p = body?.payload || {}
  const attendee = (p.attendees || [])[0] || {}
  const resp = p.responses || {}
  const val = (k) => (resp[k] && typeof resp[k] === 'object' ? resp[k].value : resp[k]) || ''
  const meta = p.metadata || {}
  // Same ISO form as our own API bookings so the two dedupe against each other.
  const startTime = toIso(p.startTime)

  const base = {
    provider: 'calcom',
    eventId: `calcom:${trigger}:${p.uid || p.bookingId}:${startTime || body?.createdAt}`,
    uid: p.uid ? String(p.uid) : '',
    previousUid: p.rescheduleUid || p.fromReschedule || '',
    startTime,
    endTime: toIso(p.endTime),
    joinUrl: meta.videoCallUrl || p.videoCallData?.url || (typeof p.location === 'string' && /^https?:/.test(p.location) ? p.location : ''),
    cancelUrl: p.uid ? `https://app.cal.com/booking/${p.uid}?cancel=true` : '',
    rescheduleUrl: p.uid ? `https://app.cal.com/reschedule/${p.uid}` : '',
    invitee: {
      name: attendee.name || val('name'),
      email: String(attendee.email || val('email') || '').toLowerCase(),
      phone: val('attendeePhoneNumber') || attendee.phoneNumber || '',
    },
    leadRef: meta.leadRef || meta.lead_ref || '',
    tracking: pickUtm({ ...(p.tracking || {}), ...meta }),
    title: p.title || p.eventTitle || '',
    reason: p.cancellationReason || '',
    whatsappConsent: consentAnswer(val('whatsappConsent') || val('whatsapp_consent') || val('whatsappUpdates')),
  }
  if (!base.invitee.phone) base.invitee.phone = val('whatsapp') || val('whatsappNumber') || val('phone') || ''

  switch (trigger) {
    case 'BOOKING_CREATED': return { ...base, action: 'scheduled' }
    case 'BOOKING_RESCHEDULED': return { ...base, action: 'rescheduled' }
    case 'BOOKING_CANCELLED': return { ...base, action: 'cancelled' }
    default: return { ...base, action: 'ignored' }
  }
}

/** true / false for yes-no style answers, undefined when the question wasn't asked. */
function consentAnswer(v) {
  if (v === '' || v === undefined || v === null) return undefined
  if (typeof v === 'boolean') return v
  const s = String(v).trim().toLowerCase()
  if (['yes', 'true', 'on', 'i agree', 'agree'].includes(s)) return true
  if (['no', 'false', 'off'].includes(s)) return false
  return undefined
}

// ---------- Calendly ------------------------------------------------------

/**
 * Calendly-Webhook-Signature: t=<unix>,v1=<hex HMAC-SHA256("t.rawBody")>.
 * Rejects signatures older than `toleranceSec` to block replays.
 */
export function verifyCalendly(rawBody, headers, signingKey, toleranceSec = 300, now = Date.now()) {
  if (!signingKey) return false
  const h = header(headers, 'calendly-webhook-signature')
  const parts = Object.fromEntries(h.split(',').map((kv) => kv.split('=').map((s) => s.trim())))
  const t = Number(parts.t)
  if (!parts.v1 || !Number.isFinite(t)) return false
  if (Math.abs(now / 1000 - t) > toleranceSec) return false
  return safeEqual(parts.v1, hmacHex(signingKey, `${parts.t}.${rawBody}`))
}

export function normalizeCalendly(body) {
  const ev = body?.event
  const p = body?.payload || {}
  const se = p.scheduled_event || {}
  const phoneQa = (p.questions_and_answers || []).find((q) => /phone|whatsapp|mobile/i.test(q.question || ''))
  const base = {
    provider: 'calendly',
    eventId: `calendly:${ev}:${p.uri}:${body?.created_at}`,
    uid: p.uri || '',
    previousUid: p.old_invitee || '',
    startTime: se.start_time || '',
    endTime: se.end_time || '',
    joinUrl: se.location?.join_url || '',
    cancelUrl: p.cancel_url || '',
    rescheduleUrl: p.reschedule_url || '',
    invitee: {
      name: p.name || [p.first_name, p.last_name].filter(Boolean).join(' '),
      email: String(p.email || '').toLowerCase(),
      phone: p.text_reminder_number || phoneQa?.answer || '',
    },
    leadRef: '',
    tracking: pickUtm(p.tracking || {}),
    title: se.name || '',
    reason: p.cancellation?.reason || '',
  }
  if (ev === 'invitee.created') return { ...base, action: p.old_invitee ? 'rescheduled' : 'scheduled' }
  // A Calendly reschedule cancels the old invitee (rescheduled=true) and creates a new one.
  if (ev === 'invitee.canceled') return { ...base, action: p.rescheduled ? 'ignored' : 'cancelled', supersededByReschedule: Boolean(p.rescheduled) }
  return { ...base, action: 'ignored' }
}

// ---------- helpers -------------------------------------------------------

function pickUtm(src) {
  const out = {}
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    if (src[k]) out[k] = String(src[k]).slice(0, 200)
  }
  return out
}

export function header(headers, name) {
  if (!headers) return ''
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name)
  return key ? String(headers[key] || '') : ''
}

function toIso(v) {
  if (!v) return ''
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? String(v) : d.toISOString()
}
