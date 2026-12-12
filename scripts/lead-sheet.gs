/**
 * iNikola lead sheet — Google Apps Script web app.
 *
 * The marketing backend posts here for every new enquiry and every later
 * event (emails, WhatsApp, meeting booked/cancelled, team status changes).
 *
 *   Leads     one row per person (by reference INK-XXXXXX), kept up to date
 *   Activity  one row per event, newest at the bottom
 *
 * Emails are NOT sent from here: the backend already sends them.
 *
 * SETUP (once, about 3 minutes)
 *  1. Create a Google Sheet (e.g. "iNikola Leads") → Extensions → Apps Script.
 *  2. Replace the code with this file and save.
 *  3. Deploy → New deployment → type "Web app"
 *       Execute as: Me      Who has access: Anyone
 *     → Deploy → allow access → copy the Web app URL (ends in /exec).
 *  4. GitHub → Settings → Secrets → Actions → VITE_LEAD_ENDPOINT = that URL,
 *     then re-run the deploy workflow.
 *  Optional hardening: Project Settings → Script properties → SHARED_SECRET,
 *  and the same value as the GitHub secret SHEET_WEBHOOK_SECRET.
 */

var TZ = 'Asia/Kolkata'
var LEADS = 'Leads'
var ACTIVITY = 'Activity'

var LEAD_COLUMNS = [
  ['ref', 'Reference'],
  ['firstAt', 'First enquiry'],
  ['updatedAt', 'Last update'],
  ['name', 'Name'],
  ['email', 'Email'],
  ['phone', 'Phone / WhatsApp'],
  ['company', 'Company'],
  ['role', 'Role'],
  ['companySize', 'Company size'],
  ['interest', 'Interest'],
  ['message', 'Message'],
  ['requestedSlot', 'Requested slot (IST)'],
  ['meeting', 'Meeting'],
  ['status', 'Status'],
  ['grade', 'Grade'],
  ['score', 'Score'],
  ['whatsappConsent', 'WhatsApp agreed'],
  ['source', 'Form'],
  ['utm_source', 'UTM source'],
  ['utm_medium', 'UTM medium'],
  ['utm_campaign', 'UTM campaign'],
  ['landingPage', 'Landing page'],
  ['submissions', 'Submissions'],
  ['lastActivity', 'Last activity'],
]
var ACTIVITY_COLUMNS = ['Time', 'Reference', 'Name', 'Activity', 'Status', 'Meeting']

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents)
    var secret = PropertiesService.getScriptProperties().getProperty('SHARED_SECRET')
    if (secret && data._secret !== secret) return json_({ ok: false, error: 'unauthorized' })
    if (!data.ref) return json_({ ok: false, error: 'missing ref' })

    var lock = LockService.getScriptLock()
    lock.waitLock(15000)
    try {
      if (data.type === 'batch') recordBatch_(data)
      else if (data.type === 'event') recordEvent_(data)
      else upsertLead_(data)
    } finally {
      lock.releaseLock()
    }
    return json_({ ok: true })
  } catch (err) {
    return json_({ ok: false, error: String(err) })
  }
}

/** Run once from the editor: creates both tabs and asks Google for permission. */
function setup() {
  sheet_(LEADS, LEAD_COLUMNS.map(function (c) { return c[1] }))
  sheet_(ACTIVITY, ACTIVITY_COLUMNS)
  var first = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Sheet1')
  if (first && first.getLastRow() === 0) SpreadsheetApp.getActiveSpreadsheet().deleteSheet(first)
}

function doGet() {
  return json_({ ok: true, service: 'iNikola lead sheet' })
}

/** New enquiry or repeat enquiry from the same person. */
function upsertLead_(d) {
  var sheet = sheet_(LEADS, LEAD_COLUMNS.map(function (c) { return c[1] }))
  var rowNo = findRow_(sheet, d.ref)
  var now = when_(d.submittedAt)
  var values = {
    ref: d.ref, updatedAt: now, name: d.name, email: d.email, phone: d.phone, company: d.company,
    role: d.role, companySize: d.companySize, interest: d.interest, message: d.message,
    requestedSlot: d.requestedSlot, status: d.status || 'new', grade: d.grade, score: d.score,
    whatsappConsent: d.whatsappConsent, source: d.source, utm_source: d.utm_source,
    utm_medium: d.utm_medium, utm_campaign: d.utm_campaign, landingPage: d.landingPage,
    submissions: d.submissions || 1, lastActivity: 'Form submitted',
  }
  if (rowNo) {
    var current = sheet.getRange(rowNo, 1, 1, LEAD_COLUMNS.length).getValues()[0]
    var row = LEAD_COLUMNS.map(function (c, i) {
      var v = values[c[0]]
      return v === undefined || v === null || v === '' ? current[i] : clean_(v)
    })
    sheet.getRange(rowNo, 1, 1, row.length).setValues([row])
  } else {
    values.firstAt = now
    sheet.appendRow(LEAD_COLUMNS.map(function (c) { return clean_(values[c[0]]) }))
  }
  log_(d.ref, d.name, 'Form submitted (' + (d.source || 'website') + ')', values.status, '')
}

/** A new enquiry and what happened right after it (emails, WhatsApp, meeting), in one call. */
function recordBatch_(d) {
  upsertLead_(d.lead || {})
  ;(d.events || []).forEach(function (ev) {
    recordEvent_({ ref: d.ref, name: d.name, at: ev.at, activity: ev.activity, status: d.status, meeting: d.meeting })
  })
}

/** Something happened to an existing lead: email, WhatsApp, meeting, status. */
function recordEvent_(d) {
  var sheet = sheet_(LEADS, LEAD_COLUMNS.map(function (c) { return c[1] }))
  var rowNo = findRow_(sheet, d.ref)
  var name = d.name || ''
  if (rowNo) {
    var set = function (key, value) {
      if (value === undefined || value === null || value === '') return
      var col = indexOf_(key)
      if (col >= 0) sheet.getRange(rowNo, col + 1).setValue(clean_(value))
    }
    set('updatedAt', when_(d.at))
    set('status', d.status)
    set('meeting', d.meeting)
    set('lastActivity', d.activity)
    if (!name) name = sheet.getRange(rowNo, indexOf_('name') + 1).getValue()
  }
  log_(d.ref, name, d.activity, d.status, d.meeting)
}

function log_(ref, name, activity, status, meeting) {
  var sheet = sheet_(ACTIVITY, ACTIVITY_COLUMNS)
  sheet.appendRow([when_(), ref, clean_(name), clean_(activity), clean_(status || ''), clean_(meeting || '')])
}

function sheet_(title, header) {
  var ss = SpreadsheetApp.getActiveSpreadsheet()
  var sheet = ss.getSheetByName(title)
  if (!sheet) {
    sheet = ss.insertSheet(title)
    sheet.appendRow(header)
    sheet.setFrozenRows(1)
    sheet.getRange(1, 1, 1, header.length).setFontWeight('bold')
  }
  return sheet
}

function findRow_(sheet, ref) {
  var hit = sheet.getRange('A:A').createTextFinder(String(ref)).matchEntireCell(true).findNext()
  return hit ? hit.getRow() : 0
}

function indexOf_(key) {
  for (var i = 0; i < LEAD_COLUMNS.length; i++) if (LEAD_COLUMNS[i][0] === key) return i
  return -1
}

function when_(iso) {
  var d = iso ? new Date(iso) : new Date()
  if (isNaN(d.getTime())) d = new Date()
  return Utilities.formatDate(d, TZ, 'dd MMM yyyy, hh:mm a')
}

/** Neutralise spreadsheet formulas typed into form fields (=, +, -, @). */
function clean_(v) {
  if (v === undefined || v === null) return ''
  var s = String(v)
  return /^[=+\-@]/.test(s) ? "'" + s : s
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
}
