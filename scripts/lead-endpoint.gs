/**
 * Google Apps Script — the team's lead sheet + email alert.
 *
 * Since the marketing backend (backend/) went in, the website posts leads to
 * the backend, and the backend forwards each one here. This script stays the
 * zero-cost "inbox" the team already uses: one row per enquiry plus an email.
 *
 * SETUP / UPDATE (about 3 minutes)
 *  1. Open the existing lead Sheet → Extensions → Apps Script.
 *  2. Replace the code with this file. Set NOTIFY_EMAIL below.
 *  3. Project Settings → Script properties → add
 *        SHARED_SECRET = <same value as the backend's SheetWebhookSecret>
 *     (leave it unset to accept unsigned posts, e.g. while the website still
 *      posts here directly.)
 *  4. Optional — automatic email reply to every new lead:
 *        SEND_LEAD_ACK = true
 *     The reply is sent from the Google account that owns this script, with
 *     Reply-To set to REPLY_TO below, so use the account behind the company
 *     mailbox (Google Workspace) for a professional sender.
 *  5. Deploy → Manage deployments → edit the existing Web app → New version.
 *     Keeping the same deployment keeps the same /exec URL.
 *
 * New columns are appended to the right of the existing ones, so an existing
 * sheet keeps working; the header row is extended automatically.
 */

var NOTIFY_EMAIL = 'contact@inikola.com'
var REPLY_TO = 'contact@inikola.com'
var BOOKING_URL = 'https://inikola.com/book'
var SHEET_NAME = 'Leads'

var COLUMNS = [
  'submittedAt', 'source', 'name', 'email', 'company', 'role', 'phone',
  'companySize', 'interest', 'message', 'page', 'landingPage', 'referrer',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
  'gclid', 'fbclid',
]
// Added for the backend. Kept after 'receivedAt' so old rows stay aligned.
var EXTRA_COLUMNS = ['ref', 'grade', 'score', 'channel', 'repeat', 'whatsappConsent', 'marketingConsent']

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents)
    var secret = PropertiesService.getScriptProperties().getProperty('SHARED_SECRET')
    if (secret && data._secret !== secret) return json_({ ok: false, error: 'unauthorized' })
    delete data._secret

    var lock = LockService.getScriptLock()
    lock.waitLock(10000)
    try {
      var sheet = getSheet_()
      var row = COLUMNS.map(function (key) { return clean_(data[key]) })
      row.push(new Date())
      EXTRA_COLUMNS.forEach(function (key) { row.push(clean_(data[key])) })
      sheet.appendRow(row)
    } finally {
      lock.releaseLock()
    }

    notify_(data)
    try { ackLead_(data) } catch (ackErr) { console.warn('ack email failed: ' + ackErr) }
    return json_({ ok: true })
  } catch (err) {
    return json_({ ok: false, error: String(err) })
  }
}

function doGet() {
  return json_({ ok: true, service: 'iNikola lead endpoint' })
}

/** Neutralise spreadsheet formulas typed into form fields (=, +, -, @). */
function clean_(v) {
  if (v === undefined || v === null) return ''
  var s = String(v)
  return /^[=+\-@]/.test(s) ? "'" + s : s
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet()
  var sheet = ss.getSheetByName(SHEET_NAME)
  var header = COLUMNS.concat(['receivedAt']).concat(EXTRA_COLUMNS)
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME)
    sheet.appendRow(header)
    sheet.setFrozenRows(1)
  } else if (sheet.getLastColumn() < header.length) {
    sheet.getRange(1, 1, 1, header.length).setValues([header])
  }
  return sheet
}

function notify_(data) {
  if (!NOTIFY_EMAIL) return
  var keys = ['ref', 'grade', 'score', 'channel'].concat(COLUMNS).concat(['whatsappConsent', 'marketingConsent', 'repeat'])
  var lines = keys.filter(function (k) { return data[k] })
    .map(function (k) { return k + ': ' + data[k] })
    .join('\n')
  var grade = data.grade ? '[' + data.grade + '] ' : ''
  var mail = {
    to: NOTIFY_EMAIL,
    subject: grade + 'New enquiry — ' + (data.company || data.name || 'website') + ' (' + (data.source || 'website') + ')',
    body: lines,
  }
  if (data.email) mail.replyTo = data.email
  MailApp.sendEmail(mail)
}

/** Personalised acknowledgement to the person who enquired (opt-in via SEND_LEAD_ACK). */
function ackLead_(data) {
  var on = PropertiesService.getScriptProperties().getProperty('SEND_LEAD_ACK') === 'true'
  if (!on || !data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) return
  if (data.repeat === 'yes') return // one acknowledgement per person, not per resubmission
  var first = String(data.name || '').trim().split(/\s+/)[0] || 'there'
  var topic = data.interest && !/something else/i.test(data.interest) ? data.interest : 'your AI requirements'
  var ref = data.ref ? ' (reference ' + data.ref + ')' : ''
  var lines = [
    'Hi ' + first + ',',
    '',
    'Thank you for contacting Inikola about ' + topic + '. We have received your enquiry' + ref + '.',
    '',
    'What happens next:',
    '1. An engineer reads your brief and replies within one working day, usually with a question or two.',
    '2. If it helps, we meet for 30 minutes on the workflow, the data involved and what is blocking it from going live.',
    '',
    'If you would rather not wait, you can pick a time directly: ' + BOOKING_URL,
  ]
  if (data.whatsappConsent === 'yes') lines.push('', 'You asked for WhatsApp updates, so you will also get a confirmation there. Reply STOP on WhatsApp at any time to stop them.')
  lines.push('', 'Best regards,', 'Team Inikola', 'https://inikola.com')
  MailApp.sendEmail({
    to: data.email,
    subject: 'We have received your enquiry' + (data.ref ? ' — ' + data.ref : '') + ' | Inikola',
    body: lines.join('\n'),
    name: 'Inikola',
    replyTo: REPLY_TO,
  })
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  )
}
