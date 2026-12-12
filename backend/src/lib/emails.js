/**
 * Transactional emails, written to read like a normal company email:
 * a plain branded header, short factual text, one details box, a signature
 * and the company footer. No images, no marketing language, one link per
 * purpose, so mail clients treat them as correspondence rather than promotions.
 *
 * Nothing here makes claims the business has not approved. Every value that
 * came from a visitor is HTML-escaped.
 */
import { formatLocal } from './util.js'

const COMPANY = {
  brand: 'iNikola',
  legalName: 'Inikola (OPC) Private Limited',
  place: 'Hyderabad, Telangana, India',
  email: 'business@inikola.com',
}

const INK = '#111318'
const MUTED = '#62666D'
const LINE = '#E6E7EA'
const ACCENT = '#1B3BE8'
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const host = (url) => String(url).replace(/^https?:\/\//, '').replace(/\/$/, '')

const p = (html) => `<p style="margin:0 0 16px;font:15px/1.6 ${FONT};color:${INK}">${html}</p>`
const a = (url, label) => `<a href="${esc(url)}" style="color:${ACCENT};text-decoration:underline">${esc(label || host(url))}</a>`

/** Two-column key/value box. rows: [[label, htmlValue], ...] */
function detailsBox(rows) {
  const tr = rows.map(([k, v], i) => `<tr>
<td style="padding:10px 16px;${i ? `border-top:1px solid ${LINE};` : ''}font:13px/1.5 ${FONT};color:${MUTED};white-space:nowrap;vertical-align:top;width:120px">${esc(k)}</td>
<td style="padding:10px 16px;${i ? `border-top:1px solid ${LINE};` : ''}font:14px/1.5 ${FONT};color:${INK};vertical-align:top">${v}</td></tr>`).join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:8px;border-collapse:separate;margin:4px 0 20px">${tr}</table>`
}

function button(url, label) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px"><tr><td style="border-radius:6px;background:${INK}">
<a href="${esc(url)}" style="display:inline-block;padding:11px 20px;font:600 14px/1 ${FONT};color:#ffffff;text-decoration:none;border-radius:6px">${esc(label)}</a></td></tr></table>`
}

/** Standard company layout. `preheader` is the grey preview line in inboxes. */
function layout({ preheader, body, footerNote, siteUrl, signature = true }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(COMPANY.brand)}</title></head>
<body style="margin:0;padding:0;background:#F5F5F4">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F4"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${LINE};border-radius:10px">
<tr><td style="padding:22px 32px;border-bottom:1px solid ${LINE}">
<span style="font:700 19px/1 ${FONT};color:${INK};letter-spacing:-.2px">${esc(COMPANY.brand)}</span>
<span style="font:12px/1 ${FONT};color:${MUTED};padding-left:10px">Enterprise AI engineering</span>
</td></tr>
<tr><td style="padding:28px 32px 8px">${body}</td></tr>
${signature ? `<tr><td style="padding:0 32px 28px">
<p style="margin:0;font:14px/1.6 ${FONT};color:${INK}">Regards,<br><strong>Team ${esc(COMPANY.brand)}</strong><br>
<span style="color:${MUTED}">${a(siteUrl)} &middot; ${a(`mailto:${COMPANY.email}`, COMPANY.email)}</span></p>
</td></tr>` : '<tr><td style="padding:0 0 12px"></td></tr>'}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px"><tr><td style="padding:16px 32px;font:12px/1.6 ${FONT};color:${MUTED};text-align:center">
${esc(COMPANY.legalName)} &middot; ${esc(COMPANY.place)}<br>${footerNote}
</td></tr></table>
</td></tr></table>
</body></html>`
}

function textSignature(siteUrl) {
  return `Regards,\nTeam ${COMPANY.brand}\n${host(siteUrl)} | ${COMPANY.email}\n\n${COMPANY.legalName}, ${COMPANY.place}`
}

/** Reply to the person who filled in the form. */
export function leadAckEmail({ lead, first, topic, meeting, slotIssue, bookingUrl, timeZone, siteUrl }) {
  const when = meeting ? `${formatLocal(meeting.startTime, timeZone)} IST` : ''
  const footerNote = `You are receiving this email because you contacted ${COMPANY.brand} through ${esc(host(siteUrl))}. Reference ${esc(lead.id)}.`

  if (meeting) {
    const subject = `Your iNikola meeting is confirmed: ${when}`
    const rows = [
      ['Date and time', `<strong>${esc(when)}</strong>`],
      ['Duration', '30 minutes, video call'],
      ['Topic', esc(topic)],
      ['Reference', esc(lead.id)],
    ]
    if (meeting.joinUrl) rows.push(['Join link', a(meeting.joinUrl)])
    const body = [
      p(`Dear ${esc(first)},`),
      p(`Thank you for your interest in ${COMPANY.brand}. Your meeting with our team is confirmed. A calendar invitation has been sent to this email address separately.`),
      detailsBox(rows),
      meeting.joinUrl ? button(meeting.joinUrl, 'Join the meeting') : '',
      p(`An engineer will read your requirements before the call, so we can spend the time on your use case.${meeting.rescheduleUrl ? ` If the time no longer suits you, you can ${a(meeting.rescheduleUrl, 'reschedule here')}.` : ''}`),
      p('If you would like to share anything beforehand, simply reply to this email.'),
    ].join('\n')
    const text = [
      `Dear ${first},`,
      `Thank you for your interest in ${COMPANY.brand}. Your meeting with our team is confirmed. A calendar invitation has been sent to this email address separately.`,
      `Date and time: ${when}\nDuration: 30 minutes, video call\nTopic: ${topic}\nReference: ${lead.id}${meeting.joinUrl ? `\nJoin link: ${meeting.joinUrl}` : ''}`,
      `An engineer will read your requirements before the call, so we can spend the time on your use case.${meeting.rescheduleUrl ? ` To reschedule: ${meeting.rescheduleUrl}` : ''}`,
      'If you would like to share anything beforehand, simply reply to this email.',
      textSignature(siteUrl),
    ].join('\n\n')
    return { subject, text, html: layout({ preheader: `Confirmed for ${when}. Reference ${lead.id}.`, body, footerNote, siteUrl }) }
  }

  const subject = `Your enquiry with iNikola (ref ${lead.id})`
  const rows = [['Reference', `<strong>${esc(lead.id)}</strong>`], ['Topic', esc(topic)]]
  const next = slotIssue
    ? `The time you selected (${slotIssue}) was booked by someone else moments before you, so we could not confirm it. Please choose another time that suits you:`
    : 'An engineer will review your requirements and get back to you within one working day. If you would prefer to fix a time now, you can book a 30-minute call:'
  const body = [
    p(`Dear ${esc(first)},`),
    p(`Thank you for contacting ${COMPANY.brand}. We have received your enquiry and it is now with our team.`),
    detailsBox(rows),
    p(esc(next)),
    button(bookingUrl, slotIssue ? 'Choose another time' : 'Book a call'),
    p('If you would like to add anything, simply reply to this email.'),
  ].join('\n')
  const text = [
    `Dear ${first},`,
    `Thank you for contacting ${COMPANY.brand}. We have received your enquiry and it is now with our team.`,
    `Reference: ${lead.id}\nTopic: ${topic}`,
    `${next} ${bookingUrl}`,
    'If you would like to add anything, simply reply to this email.',
    textSignature(siteUrl),
  ].join('\n\n')
  return { subject, text, html: layout({ preheader: `We have received your enquiry. Reference ${lead.id}.`, body, footerNote, siteUrl }) }
}

/** Internal alert for the team. Reply-To is set to the lead by the caller. */
export function teamAlertEmail({ lead, meeting, slotIssue, timeZone, siteUrl }) {
  const at = lead.attribution?.last || {}
  const rows = [
    ['Reference', lead.id],
    ['Name', lead.name],
    ['Email', lead.email],
    ['Phone', lead.phone ? `+${lead.phone}` : ''],
    ['Company', lead.company],
    ['Role', lead.role],
    ['Company size', lead.companySize],
    ['Interest', lead.interest],
    ['Budget', lead.budget],
    ['Timing', lead.timing],
    ['Meeting', meeting ? `${formatLocal(meeting.startTime, timeZone)} IST (booked automatically)` : ''],
    ['Requested slot', !meeting ? (slotIssue ? `${slotIssue} (not available, lead was sent the booking link)` : lead.requestedSlot) : ''],
    ['Call requested', lead.callRequested ? 'Yes' : ''],
    ['Grade / score', lead.grade ? `${lead.grade} (${lead.score})` : ''],
    ['Source', [lead.sources?.at(-1), at.utm_source, at.utm_medium, at.utm_campaign].filter(Boolean).join(' / ')],
    ['Landing page', at.landingPage || at.page],
    ['WhatsApp', lead.consent?.whatsapp?.granted ? 'Agreed' : 'No'],
    ['Submissions', String(lead.submissions || 1)],
  ].filter(([, v]) => v)

  const who = `${lead.name || lead.email}${lead.company ? `, ${lead.company}` : ''}`
  const subject = `New lead ${lead.id}: ${who}${lead.grade ? ` [${lead.grade}]` : ''}${meeting ? ' - meeting booked' : ''}`
  const message = lead.lastMessage ? String(lead.lastMessage) : ''

  const body = [
    p(`<strong>${meeting ? 'New enquiry with a meeting booked' : 'New enquiry'}</strong> from ${esc(who)}.`),
    detailsBox(rows.map(([k, v]) => [k, esc(v)])),
    message ? `<p style="margin:0 0 6px;font:13px/1.5 ${FONT};color:${MUTED}">Message</p>
<div style="margin:0 0 20px;padding:14px 16px;border-left:3px solid ${LINE};font:14px/1.6 ${FONT};color:${INK};white-space:pre-wrap">${esc(message)}</div>` : '',
    p(`Reply to this email to answer ${esc(lead.name ? lead.name.split(/\s+/)[0] : 'the lead')} directly, or ${a(`${siteUrl}/admin/`, 'open the lead dashboard')}.`),
  ].join('\n')
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n')
    + (message ? `\n\nMessage:\n${message}` : '')
    + `\n\nReply to this email to answer the lead directly.\nDashboard: ${siteUrl}/admin/`
  return { subject, text, html: layout({ preheader: `${who}${meeting ? ' booked a meeting' : ''}`, body, footerNote: 'Internal notification from the inikola.com lead system.', siteUrl, signature: false }) }
}
