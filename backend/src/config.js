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
// Empty env var → use the built-in ID. Defaults are the Meta template IDs of the
// approved Gupshup templates (Gupshup → Templates → WhatsApp → list view).
// Set WA_TPL_* to "off" to disable one.
const tpl = (k, d) => {
  const v = env(k)
  return v === 'off' ? '' : v || d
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

    // Direct WhatsApp Cloud API (Meta). When META_WA_TOKEN is set it is used
    // instead of Gupshup: Meta bills the WhatsApp account per message, no wallet.
    meta: {
      token: env('META_WA_TOKEN'),
      // Until +91 70757 30094 moves off Gupshup, this is the Meta test number
      // of the directly-owned WhatsApp account; set META_WA_PHONE_NUMBER_ID after the move.
      // +91 70757 30094 (Meta linked it to our "Inikola" messaging account). The old
      // Meta test number 1510195615509205 never activated, so it is replaced too.
      phoneNumberId: [undefined, '', '1510195615509205'].includes(env('META_WA_PHONE_NUMBER_ID')) ? '1496685970195103' : env('META_WA_PHONE_NUMBER_ID'),
      // "Inikola Business" messaging account (real, linked to +91 70757 30094).
      // 1180946871073706 is Meta's developer sandbox account: it can only message
      // test recipients, so it is only used as the source to copy templates from.
      wabaId: [undefined, '', '1180946871073706'].includes(env('META_WA_WABA_ID')) ? '1800013904405310' : env('META_WA_WABA_ID'),
      templateSourceWabaId: env('META_WA_TEMPLATE_SOURCE_WABA_ID', '1180946871073706'),
      apiVersion: env('META_GRAPH_VERSION', 'v24.0'),
      lang: env('META_WA_TEMPLATE_LANG', 'en'),
      appSecret: env('META_APP_SECRET'),
      appId: env('META_APP_ID', '1482214731643852'), // "inikola connect"
      webhookUrl: env('META_WEBHOOK_URL', 'https://3ff8fripik.execute-api.ap-south-1.amazonaws.com/v1/webhooks/meta'),
      verifyToken: env('META_WA_VERIFY_TOKEN'),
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
        enquiryReceived: tpl('WA_TPL_ENQUIRY_RECEIVED', '2337772063731858'),
        // Preferred when set: also names what the lead asked about.
        enquiryReceivedDetailed: tpl('WA_TPL_ENQUIRY_DETAILED', '1152193530922447'),
        meetingScheduled: tpl('WA_TPL_MEETING_SCHEDULED', '1028614552979108'),
        meetingReminder: tpl('WA_TPL_MEETING_REMINDER', '2039553063360361'),
        meetingCancelled: tpl('WA_TPL_MEETING_CANCELLED', '992315463636693'),
        consultationFollowup: tpl('WA_TPL_CONSULTATION_FOLLOWUP', '1671642301108995'),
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

    // Email sent by the server (no mail app on the visitor's side).
    mail: {
      host: env('SMTP_HOST'),
      port: int('SMTP_PORT', 465),
      user: env('SMTP_USER'),
      pass: env('SMTP_PASS'),
      from: mailFrom(env('MAIL_FROM'), env('SMTP_USER')), // e.g. "iNikola <business@inikola.com>"
      notifyTo: list('LEAD_NOTIFY_EMAIL'),   // team inbox(es) for new-lead alerts
      replyTo: env('MAIL_REPLY_TO'),         // where lead replies go; defaults to first notify address
      sendLeadAck: bool('SEND_LEAD_ACK_EMAIL', true),
    },

    calcom: {
      secret: env('CALCOM_WEBHOOK_SECRET'),
      apiBase: env('CAL_API_BASE', 'https://api.cal.com'),
      eventTypeId: int('CAL_EVENT_TYPE_ID', 0),
      apiKey: env('CAL_API_KEY'),
      // Book the visitor's chosen slot straight away (Cal.com sends both invites).
      autoBook: bool('CAL_AUTO_BOOK', true),
    },
    calendly: { signingKey: env('CALENDLY_WEBHOOK_SIGNING_KEY') },

    ga4: {
      measurementId: env('GA4_MEASUREMENT_ID'),
      apiSecret: env('GA4_API_SECRET'),
    },
  }
}

/** "iNikola" alone (no address) becomes "iNikola <SMTP_USER>", which Gmail requires. */
export function mailFrom(from, user) {
  const f = String(from || '').trim()
  if (f.includes('@')) return f
  if (!user) return f
  return f ? `"${f.replace(/"/g, '')}" <${user}>` : user
}
