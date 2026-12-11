/**
 * Cal.com API v2 client for one public event type (no API key needed).
 *
 *  - listSlots(): free times, grouped by local date, in the business time zone.
 *  - book(): creates a real booking. Cal.com then emails the attendee and the
 *    organiser a calendar invitation (.ics), so the meeting lands in both
 *    calendars, and fires our BOOKING_CREATED webhook.
 *
 * Verified live on 11 Dec 2026: GET /v2/slots returns 200 without auth and
 * POST /v2/bookings validates the body without auth (400, not 401).
 */
import { TransientError, fetchWithTimeout, log } from './util.js'

export class CalcomClient {
  constructor({ apiBase = 'https://api.cal.com', eventTypeId, apiKey = '', timeZone = 'Asia/Kolkata', fetchImpl } = {}) {
    this.base = apiBase.replace(/\/$/, '')
    this.eventTypeId = Number(eventTypeId) || 0
    this.apiKey = apiKey
    this.tz = timeZone
    this.fetch = fetchImpl || fetchWithTimeout
    this.cache = null
  }

  get configured() { return this.eventTypeId > 0 }

  headers(version) {
    const h = { 'cal-api-version': version, 'content-type': 'application/json' }
    if (this.apiKey) h.authorization = `Bearer ${this.apiKey}`
    return h
  }

  /**
   * { timeZone, days: [{ date: 'YYYY-MM-DD', times: ['10:00', ...] }] }
   * Cached for 60 s per warm Lambda so a busy landing page costs little.
   */
  async listSlots({ from, days = 14, now = new Date() } = {}) {
    if (!this.configured) return { timeZone: this.tz, days: [] }
    const start = from || localDate(now, this.tz)
    const end = localDate(new Date(new Date(`${start}T00:00:00Z`).getTime() + days * 86400e3), 'UTC')
    const key = `${start}:${end}`
    if (this.cache && this.cache.key === key && Date.now() - this.cache.at < 60e3) return this.cache.value

    const url = `${this.base}/v2/slots?eventTypeId=${this.eventTypeId}&start=${start}&end=${end}&timeZone=${encodeURIComponent(this.tz)}`
    const res = await this.fetch(url, { headers: this.headers('2024-09-04') }, 8000)
    if (!res.ok) throw new TransientError(`cal.com slots ${res.status}`)
    const json = await res.json()
    const data = json?.data || {}
    const minStart = now.getTime() + 60 * 60e3 // never offer something starting within the hour
    const out = []
    for (const date of Object.keys(data).sort()) {
      const times = (data[date] || [])
        .map((s) => s.start)
        .filter((s) => s && new Date(s).getTime() >= minStart)
        .map((s) => localTime(new Date(s), this.tz))
      if (times.length) out.push({ date, times })
    }
    const value = { timeZone: this.tz, days: out }
    this.cache = { key, at: Date.now(), value }
    return value
  }

  /**
   * Book `startIso`. Returns { ok: true, booking } or { ok: false, reason }.
   * reason 'unavailable' means the slot was taken or is outside availability.
   */
  async book({ startIso, name, email, notes = '', metadata = {}, language = 'en' }) {
    if (!this.configured) return { ok: false, reason: 'not_configured' }
    const body = {
      eventTypeId: this.eventTypeId,
      start: new Date(startIso).toISOString(),
      attendee: { name, email, timeZone: this.tz, language },
      bookingFieldsResponses: notes ? { notes: notes.slice(0, 1000) } : undefined,
      metadata: cleanMetadata(metadata),
    }
    let res
    try {
      res = await this.fetch(`${this.base}/v2/bookings`, {
        method: 'POST', headers: this.headers('2026-02-25'), body: JSON.stringify(body),
      }, 12000)
    } catch (err) {
      log.warn('calcom.book_network', { error: String(err.message).slice(0, 120) })
      return { ok: false, reason: 'network' }
    }
    const json = await res.json().catch(() => ({}))
    if (res.ok && json?.status === 'success' && json.data) {
      const d = Array.isArray(json.data) ? json.data[0] : json.data
      return {
        ok: true,
        booking: {
          uid: String(d.uid || d.id),
          startTime: new Date(d.start || startIso).toISOString(),
          endTime: d.end ? new Date(d.end).toISOString() : '',
          joinUrl: pickUrl(d.location) || pickUrl(d.meetingUrl) || '',
          title: d.title || '',
          status: d.status || 'accepted',
        },
      }
    }
    const msg = String(json?.error?.message || json?.message || res.status)
    log.warn('calcom.book_rejected', { status: res.status, message: msg.slice(0, 200) })
    if (res.status >= 500 || res.status === 429) return { ok: false, reason: 'provider_error' }
    return { ok: false, reason: 'unavailable', message: msg.slice(0, 200) }
  }
}

/** "2026-12-14" + "10:30" in the business zone → UTC ISO. Only whole IST-style offsets needed. */
export function localToIso(date, time, timeZone = 'Asia/Kolkata') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !/^\d{2}:\d{2}$/.test(time || '')) return ''
  const guess = new Date(`${date}T${time}:00Z`)
  if (Number.isNaN(guess.getTime())) return ''
  // Offset of the zone at that moment, then correct the guess.
  const offsetMin = zoneOffsetMinutes(guess, timeZone)
  return new Date(guess.getTime() - offsetMin * 60e3).toISOString()
}

function zoneOffsetMinutes(date, timeZone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date).map((x) => [x.type, x.value]))
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second)
  return Math.round((asUtc - date.getTime()) / 60e3)
}

export function localDate(date, timeZone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

export function localTime(date, timeZone) {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date)
}

function pickUrl(v) {
  if (typeof v === 'string' && /^https?:\/\//.test(v)) return v
  if (v && typeof v === 'object' && typeof v.url === 'string') return v.url
  return ''
}

function cleanMetadata(m) {
  const out = {}
  for (const [k, v] of Object.entries(m || {}).slice(0, 40)) {
    if (v === undefined || v === null || v === '') continue
    out[String(k).slice(0, 40)] = String(v).slice(0, 450)
  }
  return out
}
