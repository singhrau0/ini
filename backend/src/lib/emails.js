/**
 * Email bodies. Plain and factual: no claims the business has not approved.
 * Every value from a visitor is HTML-escaped.
 */
import { formatLocal } from './util.js'

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

function wrap(paragraphs) {
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px">${p}</p>`).join('\n')
  return `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.55;color:#111;max-width:560px;margin:0 auto;padding:24px">${body}</body></html>`
}

const link = (url, label) => `<a href="${esc(url)}" style="color:#1a56db">${esc(label || url)}</a>`

/** Reply to the person who filled the form. */
export function leadAckEmail({ lead, first, topic, meeting, slotIssue, bookingUrl, timeZone, siteUrl }) {
  const when = meeting ? `${formatLocal(meeting.startTime, timeZone)} IST` : ''
  const subject = meeting
    ? `Your iNikola meeting is confirmed: ${when}`
    : `We received your request (ref ${lead.id})`

  const text = []
  const html = []
  const add = (t, h = esc(t)) => { text.push(t); html.push(h) }

  add(`Hi ${first},`)
  add(`Thank you for contacting iNikola about ${topic}. Your reference is ${lead.id}.`,
    `Thank you for contacting iNikola about ${esc(topic)}. Your reference is <b>${esc(lead.id)}</b>.`)

  if (meeting) {
    add(`Your 30-minute meeting is confirmed for ${when}. A calendar invitation has been sent to this email address.`,
      `Your 30-minute meeting is confirmed for <b>${esc(when)}</b>. A calendar invitation has been sent to this email address.`)
    if (meeting.joinUrl) add(`Join link: ${meeting.joinUrl}`, `Join link: ${link(meeting.joinUrl)}`)
    if (meeting.rescheduleUrl) add(`Need a different time? Reschedule here: ${meeting.rescheduleUrl}`, `Need a different time? ${link(meeting.rescheduleUrl, 'Reschedule here')}.`)
  } else if (slotIssue) {
    add(`The time you picked (${slotIssue}) was no longer available, so we could not confirm it. Please choose another time here: ${bookingUrl}`,
      `The time you picked (${esc(slotIssue)}) was no longer available, so we could not confirm it. ${link(bookingUrl, 'Choose another time')}.`)
  } else {
    add(`An engineer will review your details and get back to you. If you would like to pick a meeting time now, you can do so here: ${bookingUrl}`,
      `An engineer will review your details and get back to you. If you would like to pick a meeting time now, ${link(bookingUrl, 'choose a slot here')}.`)
  }

  add('You can reply to this email if you want to add anything.')
  add(`Team iNikola\n${siteUrl}`, `Team iNikola<br>${link(siteUrl, siteUrl.replace(/^https?:\/\//, ''))}`)

  return { subject, text: text.join('\n\n'), html: wrap(html) }
}

/** Internal alert for the sales team. */
export function teamAlertEmail({ lead, meeting, slotIssue, timeZone, siteUrl }) {
  const a = lead.attribution?.last || {}
  const rows = [
    ['Reference', lead.id],
    ['Name', lead.name],
    ['Email', lead.email],
    ['Phone', lead.phone],
    ['Company', lead.company],
    ['Role', lead.role],
    ['Company size', lead.companySize],
    ['Interest', lead.interest],
    ['Budget', lead.budget],
    ['Timing', lead.timing],
    ['Message', lead.lastMessage],
    ['Meeting', meeting ? `${formatLocal(meeting.startTime, timeZone)} IST (booked automatically)` : ''],
    ['Requested slot', !meeting ? (slotIssue ? `${slotIssue} (not available, lead was sent the booking link)` : lead.requestedSlot) : ''],
    ['Call requested', lead.callRequested ? 'Yes' : ''],
    ['Grade / score', lead.grade ? `${lead.grade} (${lead.score})` : ''],
    ['Source', [lead.sources?.at(-1), a.utm_source, a.utm_medium, a.utm_campaign].filter(Boolean).join(' / ')],
    ['Landing page', a.landingPage || a.page],
    ['WhatsApp consent', lead.consent?.whatsapp?.granted ? 'Yes' : 'No'],
    ['Submissions', String(lead.submissions || 1)],
  ].filter(([, v]) => v)

  const subject = `New lead ${lead.id}: ${lead.name || lead.email}${lead.company ? `, ${lead.company}` : ''}${lead.grade ? ` [${lead.grade}]` : ''}${meeting ? ' - meeting booked' : ''}`
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n\nDashboard: ${siteUrl}/admin/`
  const html = `<!doctype html><html><body style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:14px;color:#111">
<table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="color:#666;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="white-space:pre-wrap">${esc(v)}</td></tr>`).join('')}</table>
<p><a href="${esc(siteUrl)}/admin/">Open the lead dashboard</a></p></body></html>`
  return { subject, text, html }
}
