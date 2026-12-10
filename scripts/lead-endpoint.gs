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
 *  4. Deploy → Manage deployments → edit the existing Web app → New version.
 *     Keeping the same deployment keeps the same /exec URL.
 *
 * New columns are appended to the right of the existing ones, so an existing
 * sheet keeps working; the header row is extended automatically.
 */

var NOTIFY_EMAIL = 'contact@inikola.com'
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

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  )
}
