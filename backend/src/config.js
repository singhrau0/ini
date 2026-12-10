/**
 * Runtime configuration, read once from the environment.
 *
 * Every integration is optional: if its variables are empty the feature is
 * skipped (and logged) rather than failing the request. That keeps lead
 * capture working while WhatsApp, booking or analytics are still being set up.
 */
const env = (k, d = '') => (process.env[k] ?? d).trim()
const list = (k, d = '') => env(k, d).split(',').map((s) => s.trim()).filter(Boolean)
const int = (k, d) => {
  const n = Number.parseInt(env(k, String(d)), 10)
  return Number.isFinite(n) ? n : d
}
const bool = (k, d = false) => {
  const v = env(k, d ? 'true' : 'false').toLowerCase()
  return v === 'true' || v === '1' || v === 'yes'
}

export function loadConfig() {
  return {
    stage: env('STAGE', 'dev'),
    tableName: env('TABLE_NAME'),
    allowedOrigins: list('ALLOWED_ORIGINS', 'https://inikola.com,https://www.inikola.com'),
    adminToken: env('ADMIN_TOKEN'),
    siteUrl: env('SITE_URL', 'https://inikola.com'),
    bookingUrl: env('BOOKING_URL', 'https://cal.com/amaninikola/30min'),
    timeZone: env('BUSINESS_TIME_ZONE', 'Asia/Kolkata'),

    rateLimit: {
      perIpPer10Min: int('RATE_LIMIT_IP_10MIN', 6),
      perEmailPerHour: int('RATE_LIMIT_EMAIL_HOUR', 3),
    },

    // Existing Google Apps Script endpoint: keeps the team sheet and the
    // internal email alert working. Shared secret stops strangers writing rows.
    sheet: {
      url: env('SHEET_WEBHOOK_URL'),
      secret: env('SHEET_WEBHOOK_SECRET'),
    },

    gupshup: {
      endpoint: env('GUPSHUP_ENDPOINT', 'https://mediaapi.smsgupshup.com/GatewayAPI/rest'),
      userId: env('GUPSHUP_USER_ID'),
      token: env('GUPSHUP_TOKEN'),
      webhookToken: env('GUPSHUP_WEBHOOK_TOKEN'),
      // Safety switch: while true, only numbers in testRecipients receive anything.
      testMode: bool('WHATSAPP_TEST_MODE', true),
      testRecipients: list('WHATSAPP_TEST_RECIPIENTS'),
      templates: {
        enquiryReceived: env('WA_TPL_ENQUIRY_RECEIVED'),
        // Preferred when set: also names what the lead asked about.
        enquiryReceivedDetailed: env('WA_TPL_ENQUIRY_DETAILED'),
        meetingScheduled: env('WA_TPL_MEETING_SCHEDULED'),
        meetingReminder: env('WA_TPL_MEETING_REMINDER'),
        meetingCancelled: env('WA_TPL_MEETING_CANCELLED'),
        consultationFollowup: env('WA_TPL_CONSULTATION_FOLLOWUP'),
      },
    },

    automation: {
      reminderOffsetsMin: list('REMINDER_OFFSETS_MIN', '1440,60').map(Number).filter((n) => n > 0),
      followupAfterHours: int('FOLLOWUP_AFTER_HOURS', 48),
      // Marketing messages only inside these local hours.
      quietStartHour: int('MARKETING_SEND_FROM_HOUR', 10),
      quietEndHour: int('MARKETING_SEND_UNTIL_HOUR', 19),
      maxJobAttempts: int('MAX_JOB_ATTEMPTS', 5),
    },

    calcom: { secret: env('CALCOM_WEBHOOK_SECRET') },
    calendly: { signingKey: env('CALENDLY_WEBHOOK_SIGNING_KEY') },

    ga4: {
      measurementId: env('GA4_MEASUREMENT_ID'),
      apiSecret: env('GA4_API_SECRET'),
    },
  }
}
