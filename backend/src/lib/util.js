import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/** Structured JSON logs; CloudWatch indexes them. Never pass secrets or full payloads. */
export const log = {
  info: (msg, data = {}) => console.log(JSON.stringify({ level: 'info', msg, ...data })),
  warn: (msg, data = {}) => console.warn(JSON.stringify({ level: 'warn', msg, ...data })),
  error: (msg, data = {}) => console.error(JSON.stringify({ level: 'error', msg, ...data })),
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I
export function shortId(len = 6) {
  const bytes = randomBytes(len)
  let out = ''
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length]
  return out
}
export const newLeadRef = () => `INK-${shortId(6)}`
export const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${shortId(8).toLowerCase()}`

export function hmacHex(secret, data) {
  return createHmac('sha256', secret).update(data).digest('hex')
}

/** Constant-time comparison that is safe for unequal lengths. */
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return timingSafeEqual(ab, bb)
}

export const nowIso = () => new Date().toISOString()

/** "Thu, 11 Dec 2026, 3:30 pm" in the business time zone. */
export function formatLocal(iso, timeZone = 'Asia/Kolkata') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-IN', {
    timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return `${p.weekday}, ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${String(p.dayPeriod).toLowerCase()}`
}

/** Hour (0-23) of a timestamp in a time zone. */
export function localHour(date, timeZone) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hour12: false }).format(date)) % 24
}

/**
 * Next instant >= `date` that falls inside [fromHour, untilHour) local time.
 * Steps in 15-minute increments; good enough for scheduling a marketing nudge.
 */
export function nextAllowedTime(date, timeZone, fromHour, untilHour) {
  let t = new Date(date)
  for (let i = 0; i < 4 * 24 * 2; i++) {
    const h = localHour(t, timeZone)
    if (h >= fromHour && h < untilHour) return t
    t = new Date(t.getTime() + 15 * 60 * 1000)
  }
  return new Date(date)
}

export async function fetchWithTimeout(url, opts = {}, ms = 10000) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal })
  } finally {
    clearTimeout(timer)
  }
}

/** Error that the job runner should retry (network, 5xx, throttling). */
export class TransientError extends Error {
  constructor(message) {
    super(message)
    this.transient = true
  }
}
