/**
 * Business logic. Transport-agnostic: the Lambda handlers, the local dev
 * server and the tests all drive this class.
 */
import { parseLeadInput, normalizePhone } from './lib/lead-input.js'
import { scoreLead } from './lib/score.js'
import { forwardToSheet, sendGa4Event } from './lib/integrations.js'
import { leadAckEmail, teamAlertEmail } from './lib/emails.js'
import { localToIso } from './lib/calcom.js'
import { isOptIn, isOptOut } from './lib/whatsapp-webhook.js'
import { log, newLeadRef, newId, formatLocal, nextAllowedTime } from './lib/util.js'

export const STATUSES = ['new', 'contacted', 'qualified', 'meeting_scheduled', 'meeting_done', 'proposal', 'won', 'lost', 'spam']

export class App {
  /** Leads whose sheet update is sent once, at the end of the submission. */
  #sheetDeferred = new Set()

  constructor({ config, store, gupshup, mailer = null, calcom = null, fetchImpl, now = () => new Date(), sheetSyncer = null }) {
    this.cfg = config
    this.sheetSyncer = sheetSyncer // hands the sheet update to a background run so the visitor isn't kept waiting
    this.store = store
    this.wa = gupshup
    this.mail = mailer
    this.cal = calcom
    this.fetch = fetchImpl
    this.now = now
  }

  iso() { return this.now().toISOString() }

  // =====================================================================
  // Leads
  // =====================================================================

  async submitLead(body, { ip = 'unknown' } = {}) {
    const { lead: input, errors, spam } = parseLeadInput(body)
    if (Object.keys(errors).length) return { status: 422, body: { ok: false, errors } }

    // Bots get a normal-looking success so they learn nothing.
    if (spam.length) {
      log.warn('lead.spam', { reasons: spam })
      return { status: 200, body: { ok: true } }
    }

    const ipCount = await this.store.increment(`ip:${ip}:${Math.floor(Date.now() / 600000)}`, 900)
    if (ipCount > this.cfg.rateLimit.perIpPer10Min) return { status: 429, body: { ok: false, error: 'rate_limited' } }
    const emailCount = await this.store.increment(`email:${input.email}:${Math.floor(Date.now() / 3600000)}`, 4000)
    if (emailCount > this.cfg.rateLimit.perEmailPerHour) return { status: 429, body: { ok: false, error: 'rate_limited' } }

    // Same browser retrying the same submission → same answer, no duplicate work.
    if (input.clientEventId) {
      const fresh = await this.store.claim(`leadreq:${input.clientEventId}`, 86400)
      if (!fresh) {
        const id = await this.store.findLeadId('EMAIL', input.email)
        return { status: 200, body: { ok: true, ref: id, duplicate: true } }
      }
    }

    let lead = await this.upsertLead(input, { kind: 'form_submitted' })

    const sheetSince = this.iso()
    this.#sheetDeferred.add(lead.id)

    // Preferred slot from the landing page → real Cal.com booking. Cal.com then
    // sends calendar invitations to both the visitor and our team.
    const { meeting, slotIssue } = await this.#autoBook(lead, input)
    if (meeting) lead = await this.store.getLead(lead.id)

    const sub = lead.submissions
    const now = this.iso()
    const immediate = []
    // One WhatsApp message on submit: the meeting confirmation (sent by
    // handleBooking) when a slot was booked, otherwise the enquiry receipt.
    if (!meeting && lead.consent?.whatsapp?.granted) {
      immediate.push({ type: 'wa', kind: 'enquiryReceived', leadId: lead.id, dueAt: now, id: `wa:${lead.id}:enquiryReceived:${sub}` })
    }
    if (this.cfg.mail?.sendLeadAck && lead.email) {
      immediate.push({ type: 'email', kind: 'leadAck', leadId: lead.id, dueAt: now, id: `mail:${lead.id}:leadAck:${sub}`,
        meetingUid: meeting?.uid || '', slotIssue })
    }
    if (this.cfg.mail?.notifyTo?.length) {
      immediate.push({ type: 'email', kind: 'teamAlert', leadId: lead.id, dueAt: now, id: `mail:${lead.id}:teamAlert:${sub}`,
        meetingUid: meeting?.uid || '', slotIssue })
    }
    // In parallel so the visitor is not kept waiting; failures retry from the queue.
    await Promise.all(immediate.map((j) => this.schedule(j, { runNow: true }).catch((err) => log.error('lead.immediate_job', { id: j.id, error: String(err.message).slice(0, 160) }))))

    if (this.cfg.automation.followupAfterHours > 0 && sub === 1 && !meeting) {
      const due = new Date(this.now().getTime() + this.cfg.automation.followupAfterHours * 3600e3)
      await this.schedule({ type: 'wa', kind: 'consultationFollowup', leadId: lead.id, dueAt: due.toISOString(),
        id: `wa:${lead.id}:consultationFollowup` })
    }

    this.#sheetDeferred.delete(lead.id)
    await this.#handOffSheet({ leadId: lead.id, since: sheetSince, row: sheetRow(await this.store.getLead(lead.id) || lead, input) })

    const res = { ok: true, ref: lead.id }
    if (meeting) {
      res.meeting = { status: 'confirmed', start: meeting.startTime, startLocal: `${formatLocal(meeting.startTime, this.cfg.timeZone)} IST`, joinUrl: meeting.joinUrl || '' }
    } else if (slotIssue) {
      res.meeting = { status: 'unavailable', requested: slotIssue, bookingUrl: this.cfg.bookingUrl }
    }
    return { status: 200, body: res }
  }

  /** Book the requested slot if there is one. Never throws. */
  async #autoBook(lead, input) {
    const out = { meeting: null, slotIssue: '' }
    const [date, time] = String(input.requestedSlot || '').split(' ')
    if (!date || !time || input.callRequested) return out
    if (!this.cal?.configured || !this.cfg.calcom?.autoBook) return out
    const startIso = localToIso(date, time, this.cfg.timeZone)
    if (!startIso) return out
    const label = `${formatLocal(startIso, this.cfg.timeZone)} IST`
    const ms = new Date(startIso).getTime() - this.now().getTime()
    if (ms < 30 * 60e3 || ms > 90 * 86400e3) return { meeting: null, slotIssue: label }

    // Same person resubmitting the same slot: keep the existing booking.
    if (lead.meeting?.status === 'scheduled' && lead.meeting.startTime === startIso) {
      return { meeting: await this.store.getMeeting(lead.meeting.uid), slotIssue: '' }
    }

    try {
      const notes = [
        `Ref ${lead.id}`, lead.company && `Company: ${lead.company}`, lead.role && `Role: ${lead.role}`,
        lead.phone && `Phone/WhatsApp: +${lead.phone}`, lead.interest && `Interest: ${lead.interest}`,
        lead.lastMessage && `Message: ${lead.lastMessage}`,
      ].filter(Boolean).join('\n')
      const a = lead.attribution?.last || {}
      const r = await this.cal.book({
        startIso, name: lead.name || lead.email, email: lead.email, notes,
        metadata: { leadRef: lead.id, source: input.source, utm_source: a.utm_source, utm_medium: a.utm_medium, utm_campaign: a.utm_campaign },
      })
      if (!r.ok) {
        await this.activity(lead.id, 'auto_booking_failed', { reason: r.reason, slot: label })
        return { meeting: null, slotIssue: label }
      }
      const b = r.booking
      await this.handleBooking({
        provider: 'calcom', action: 'scheduled', eventId: `calcom:BOOKING_CREATED:${b.uid}:${b.startTime}`,
        uid: b.uid, previousUid: '', startTime: b.startTime, endTime: b.endTime, joinUrl: b.joinUrl,
        cancelUrl: `https://app.cal.com/booking/${b.uid}?cancel=true`, rescheduleUrl: `https://app.cal.com/reschedule/${b.uid}`,
        invitee: { name: lead.name, email: lead.email, phone: lead.phone }, leadRef: lead.id, tracking: {}, title: b.title,
      })
      return { meeting: await this.store.getMeeting(b.uid), slotIssue: '' }
    } catch (err) {
      log.error('lead.auto_book', { error: String(err.message).slice(0, 200) })
      return { meeting: null, slotIssue: label }
    }
  }

  /** Find by email, then phone; merge; record the activity. */
  async upsertLead(input, { kind, detail = {} }) {
    const at = this.iso()
    let id = input.email ? await this.store.findLeadId('EMAIL', input.email) : null
    if (!id && input.phone) id = await this.store.findLeadId('PHONE', input.phone)
    let lead = id ? await this.store.getLead(id) : null
    const touch = { ...(input.attribution || {}), source: input.source, page: input.page, landingPage: input.landingPage, referrer: input.referrer, at }

    if (!lead) {
      lead = {
        id: newLeadRef(), createdAt: at, status: 'new', submissions: 0, sources: [],
        attribution: { first: { ...touch, ...(input.firstTouch || {}) }, last: touch },
        consent: {}, whatsappOptOut: false, notes: [],
      }
    }

    for (const k of ['name', 'email', 'company', 'role', 'companySize', 'interest', 'industry', 'budget', 'timing', 'landingVariant', 'adGroup', 'gaClientId']) {
      if (input[k]) lead[k] = input[k]
    }
    if (input.phone) lead.phone = input.phone
    if (input.message) lead.lastMessage = input.message
    if (input.requestedSlot) lead.requestedSlot = input.requestedSlot
    if (input.callRequested) lead.callRequested = true
    if (kind === 'form_submitted') {
      lead.submissions = (lead.submissions || 0) + 1
      lead.attribution.last = touch
    }
    if (input.source && !lead.sources.includes(input.source)) lead.sources.push(input.source)
    lead.channel = channelOf(lead.attribution.first)

    // Consent is only ever granted by an explicit tick; withdrawal is handled elsewhere.
    for (const type of ['whatsapp', 'marketing']) {
      if (input.consent?.[type]) {
        lead.consent[type] = { granted: true, at, source: input.source, text: input.consent.text || '' }
        // A booking form never overrides an earlier STOP; only an explicit form tick or START does.
        if (type === 'whatsapp' && !String(input.source || '').startsWith('booking-')) lead.whatsappOptOut = false
      }
    }

    Object.assign(lead, scoreFields(lead))
    lead.updatedAt = at
    await this.store.putLead(lead)
    if (lead.email) await this.store.linkLookup('EMAIL', lead.email, lead.id)
    if (lead.phone) await this.store.linkLookup('PHONE', lead.phone, lead.id)
    await this.activity(lead.id, kind, {
      source: input.source, interest: input.interest, message: input.message?.slice(0, 1000),
      utm_campaign: input.attribution?.utm_campaign, ...detail,
    })
    return lead
  }

  /** Free meeting times for the landing-page picker. */
  async slots() {
    if (!this.cal?.configured) return { ok: true, live: false, timeZone: this.cfg.timeZone, days: [] }
    const r = await this.cal.listSlots({ now: this.now() })
    return { ok: true, live: true, ...r }
  }

  async activity(leadId, type, data = {}) {
    const at = this.iso()
    await this.store.addActivity(leadId, { at, type, ...stripEmpty(data) })
    await this.#sheetEvent(leadId, type, data, at)
  }

  /** Mirror a lead event into the team's Google Sheet (best effort, never throws). */
  /** Send the new lead and everything that happened to it in one go, off the visitor's critical path. */
  async #handOffSheet(job) {
    if (!this.cfg.sheet?.url) return
    if (this.sheetSyncer) {
      try { await this.sheetSyncer(job); return } catch (err) { log.warn('sheet.handoff', { error: String(err.message).slice(0, 120) }) }
    }
    await this.syncSheet(job)
  }

  /** One Apps Script call: the lead row plus its activity since `since`. Never throws. */
  async syncSheet({ leadId, since, row }) {
    if (!this.cfg.sheet?.url) return { skipped: true }
    try {
      const lead = await this.store.getLead(leadId)
      if (!lead) return { skipped: true }
      const acts = await this.store.listActivities(leadId)
      const events = acts.filter((a) => !since || a.at >= since)
        .map((a) => ({ at: a.at, activity: activityText(a.type, a) })).filter((e) => e.activity)
      const m = lead.meeting
      const meeting = m?.startTime ? `${formatLocal(m.startTime, this.cfg.timeZone)} IST (${m.status || 'scheduled'})` : ''
      const out = await forwardToSheet(this.cfg.sheet, {
        type: 'batch', ref: leadId, name: lead.name, status: lead.status, meeting,
        lead: { ...(row || {}), ref: leadId, status: lead.status, meeting }, events,
      }, this.fetch)
      if (out.ok === false) await this.store.addActivity(leadId, { at: this.iso(), type: 'sheet_forward_failed' })
      return out
    } catch (err) {
      log.warn('sheet.sync', { error: String(err.message).slice(0, 120) })
      return { ok: false }
    }
  }

  async #sheetEvent(leadId, type, data, at) {
    if (!this.cfg.sheet?.url || this.#sheetDeferred.has(leadId)) return
    const text = activityText(type, data)
    if (!text) return
    try {
      const lead = await this.store.getLead(leadId)
      if (!lead) return
      const m = lead.meeting
      const meeting = m?.startTime ? `${formatLocal(m.startTime, this.cfg.timeZone)} IST (${m.status || 'scheduled'})` : ''
      await forwardToSheet(this.cfg.sheet, { type: 'event', ref: leadId, at, name: lead.name, activity: text, status: lead.status, meeting }, this.fetch)
    } catch (err) {
      log.warn('sheet.event', { error: String(err.message).slice(0, 120) })
    }
  }

  // =====================================================================
  // Scheduled work (WhatsApp sends, reminders, follow-ups) with retries
  // =====================================================================

  async schedule(job, { runNow = false } = {}) {
    const full = { attempts: 0, createdAt: this.iso(), ...job }
    const created = await this.store.putJob(full, { onlyIfNew: true })
    if (!created) return { duplicate: true }
    if (runNow) return this.runJob(full)
    return { scheduled: full.dueAt }
  }

  async processDueJobs(limit = 25) {
    const jobs = await this.store.dueJobs(this.iso(), limit)
    const results = []
    for (const job of jobs) results.push({ id: job.id, ...(await this.runJob(job)) })
    return results
  }

  async runJob(job) {
    // Short lock so overlapping scheduler runs (or an inline run racing the
    // scheduler) never process the same attempt twice.
    const lock = `run:${job.id}:${job.attempts || 0}`
    if (!(await this.store.claim(lock, 240))) return { skipped: 'locked' }
    try {
      return await this.#runJobLocked(job)
    } finally {
      await this.store.release(lock).catch(() => {})
    }
  }

  async #runJobLocked(job) {
    try {
      const outcome = job.type === 'wa' ? await this.runWhatsappJob(job)
        : job.type === 'email' ? await this.runEmailJob(job)
          : { skipped: 'unknown_job_type' }
      if (outcome.reschedule) {
        await this.store.deleteJob(job)
        await this.store.putJob({ ...job, dueAt: outcome.reschedule })
        return { rescheduled: outcome.reschedule }
      }
      await this.store.deleteJob(job)
      return outcome
    } catch (err) {
      const attempts = (job.attempts || 0) + 1
      if (err.transient && attempts < this.cfg.automation.maxJobAttempts) {
        const backoffMin = [2, 10, 30, 120, 360][attempts - 1] || 360
        const dueAt = new Date(this.now().getTime() + backoffMin * 60e3).toISOString()
        await this.store.deleteJob(job)
        await this.store.putJob({ ...job, attempts, dueAt, lastError: String(err.message).slice(0, 200) })
        log.warn('job.retry', { id: job.id, attempts, dueAt })
        return { retry: dueAt }
      }
      await this.store.deleteJob(job)
      log.error('job.failed', { id: job.id, attempts, error: String(err.message).slice(0, 200) })
      if (job.leadId) await this.activity(job.leadId, job.type === 'email' ? 'email_failed' : 'whatsapp_failed', { kind: job.kind, error: String(err.message).slice(0, 200) })
      return { failed: String(err.message).slice(0, 200) }
    }
  }

  async runWhatsappJob(job) {
    const lead = await this.store.getLead(job.leadId)
    if (!lead) return { skipped: 'lead_missing' }
    if (await this.store.isClaimed(`sent:${job.id}`)) return { skipped: 'already_sent' }

    const meeting = job.meetingUid ? await this.store.getMeeting(job.meetingUid) : null
    const first = firstName(lead.name)
    const tz = this.cfg.timeZone
    const purpose = job.kind === 'consultationFollowup' ? 'marketing' : 'utility'
    let vars
    let templateId = this.cfg.gupshup.templates[job.kind]

    switch (job.kind) {
      case 'enquiryReceived':
        if (this.cfg.gupshup.templates.enquiryReceivedDetailed) {
          templateId = this.cfg.gupshup.templates.enquiryReceivedDetailed
          vars = [first, topicOf(lead), lead.id]
        } else {
          vars = [first, lead.id]
        }
        break
      case 'meetingScheduled':
        if (!meeting || meeting.status !== 'scheduled') return { skipped: 'meeting_not_scheduled' }
        vars = [first, formatLocal(meeting.startTime, tz), meeting.joinUrl || 'shared in your calendar invitation']
        break
      case 'meetingReminder':
        // Stale reminder from before a reschedule/cancel: drop it.
        if (!meeting || meeting.status !== 'scheduled' || meeting.startTime !== job.meetingStart) return { skipped: 'stale_reminder' }
        if (new Date(meeting.startTime) <= this.now()) return { skipped: 'meeting_started' }
        vars = [first, formatLocal(meeting.startTime, tz), meeting.joinUrl || 'shared in your calendar invitation']
        break
      case 'meetingCancelled':
        vars = [first, formatLocal(job.meetingStart, tz), this.cfg.bookingUrl]
        break
      case 'consultationFollowup':
        if (lead.meeting?.status === 'scheduled' || ['meeting_scheduled', 'meeting_done', 'proposal', 'won', 'lost', 'spam'].includes(lead.status)) return { skipped: 'no_longer_relevant' }
        if (lead.lastInboundAt) return { skipped: 'lead_already_engaged' }
        vars = [first, this.cfg.bookingUrl]
        break
      default:
        return { skipped: 'unknown_kind' }
    }

    // Consent and opt-out gates.
    if (!lead.phone) return { skipped: 'no_phone' }
    if (lead.whatsappOptOut) return { skipped: 'opted_out' }
    if (purpose === 'utility' && !lead.consent?.whatsapp?.granted) return { skipped: 'no_whatsapp_consent' }
    if (purpose === 'marketing' && !(lead.consent?.whatsapp?.granted && lead.consent?.marketing?.granted)) return { skipped: 'no_marketing_consent' }

    if (!templateId) return { skipped: 'template_not_configured' }
    if (!this.wa?.configured) return { skipped: 'gupshup_not_configured' }
    if (this.cfg.gupshup.testMode && !this.cfg.gupshup.testRecipients.includes(lead.phone)) {
      await this.activity(lead.id, 'whatsapp_suppressed', { kind: job.kind, reason: 'test_mode' })
      return { skipped: 'test_mode' }
    }

    if (purpose === 'marketing') {
      const a = this.cfg.automation
      const allowed = nextAllowedTime(this.now(), tz, a.quietStartHour, a.quietEndHour)
      if (allowed.getTime() - this.now().getTime() > 60e3) return { reschedule: allowed.toISOString() }
    }

    const msgId = newId('msg')
    const res = await this.wa.sendTemplate({ to: lead.phone, templateId, vars, clientMsgId: msgId })
    await this.store.claim(`sent:${job.id}`, 86400 * 120)
    await this.store.putMessage({
      id: msgId, providerId: res.providerId, leadId: lead.id, kind: job.kind, templateId, purpose,
      to: lead.phone, status: 'submitted', createdAt: this.iso(), statusHistory: [{ status: 'submitted', at: this.iso() }],
    })
    if (res.providerId) await this.store.linkProviderMessage(res.providerId, msgId)
    lead.lastOutboundAt = this.iso()
    await this.store.putLead(lead)
    await this.activity(lead.id, 'whatsapp_sent', { kind: job.kind, messageId: msgId })
    return { sent: msgId }
  }

  async runEmailJob(job) {
    const lead = await this.store.getLead(job.leadId)
    if (!lead) return { skipped: 'lead_missing' }
    if (await this.store.isClaimed(`sent:${job.id}`)) return { skipped: 'already_sent' }
    if (!this.mail?.configured) return { skipped: 'mail_not_configured' }
    const m = this.cfg.mail
    const meeting = job.meetingUid ? await this.store.getMeeting(job.meetingUid) : null
    const ctx = { lead, meeting: meeting?.status === 'scheduled' ? meeting : null, slotIssue: job.slotIssue || '',
      timeZone: this.cfg.timeZone, siteUrl: this.cfg.siteUrl, bookingUrl: this.cfg.bookingUrl }

    let msg
    if (job.kind === 'leadAck') {
      const e = leadAckEmail({ ...ctx, first: firstName(lead.name), topic: topicOf(lead) })
      msg = { to: lead.email, replyTo: m.replyTo || m.notifyTo[0] || undefined, ...e }
    } else if (job.kind === 'teamAlert') {
      const e = teamAlertEmail(ctx)
      msg = { to: m.notifyTo.join(', '), replyTo: lead.email || undefined, ...e }
    } else {
      return { skipped: 'unknown_kind' }
    }
    const res = await this.mail.send(msg)
    await this.store.claim(`sent:${job.id}`, 86400 * 120)
    await this.activity(lead.id, 'email_sent', { kind: job.kind, messageId: res.messageId })
    return { sent: res.messageId || job.id }
  }

  // =====================================================================
  // Bookings (Cal.com / Calendly webhooks, already verified + normalised)
  // =====================================================================

  async handleBooking(b) {
    if (b.action === 'ignored') return { ignored: true }
    if (!(await this.store.claim(`evt:${b.eventId}`, 86400 * 30))) return { duplicate: true }

    // Attach to a lead: explicit ref from our page → email → phone → new lead.
    const phone = normalizePhone(b.invitee.phone)
    let lead = b.leadRef ? await this.store.getLead(b.leadRef) : null
    if (!lead) {
      lead = await this.upsertLead({
        name: b.invitee.name, email: b.invitee.email, phone, source: `booking-${b.provider}`,
        attribution: b.tracking, consent: bookingConsent(b, phone),
      }, { kind: 'booking_contact' })
    } else if (phone && !lead.consent?.whatsapp?.granted && bookingConsent(b, phone).whatsapp) {
      // Booked from our page without ticking WhatsApp there, but gave the number on the booking form.
      lead.phone ||= phone
      lead.consent = { ...(lead.consent || {}), whatsapp: { granted: true, at: this.iso(), source: `booking-${b.provider}`, text: BOOKING_WA_TEXT } }
      await this.store.putLead(lead)
    }

    // Prior meeting superseded by a reschedule.
    if (b.previousUid) {
      const old = await this.store.getMeeting(b.previousUid)
      if (old) await this.store.putMeeting({ ...old, status: 'rescheduled', supersededBy: b.uid, updatedAt: this.iso() })
    }

    const status = b.action === 'cancelled' ? 'cancelled' : 'scheduled'
    const prev = await this.store.getMeeting(b.uid)
    const meeting = {
      ...(prev || {}), uid: b.uid, provider: b.provider, leadId: lead.id, status,
      startTime: b.startTime || prev?.startTime, endTime: b.endTime || prev?.endTime,
      joinUrl: b.joinUrl || prev?.joinUrl || '', cancelUrl: b.cancelUrl, rescheduleUrl: b.rescheduleUrl,
      title: b.title, reason: b.reason || undefined, updatedAt: this.iso(), createdAt: prev?.createdAt || this.iso(),
    }
    await this.store.putMeeting(meeting)

    lead.meeting = { uid: meeting.uid, provider: meeting.provider, status, startTime: meeting.startTime, joinUrl: meeting.joinUrl }
    lead.meetingStatus = status
    if (status === 'scheduled' && STATUSES.indexOf(lead.status) < STATUSES.indexOf('meeting_scheduled')) lead.status = 'meeting_scheduled'
    if (status === 'cancelled' && lead.status === 'meeting_scheduled') lead.status = 'contacted'
    Object.assign(lead, scoreFields(lead))
    lead.updatedAt = this.iso()
    await this.store.putLead(lead)
    await this.activity(lead.id, `meeting_${b.action}`, { provider: b.provider, startTime: meeting.startTime, uid: meeting.uid })

    if (status === 'scheduled') {
      await this.schedule({ type: 'wa', kind: 'meetingScheduled', leadId: lead.id, meetingUid: meeting.uid,
        dueAt: this.iso(), id: `wa:${lead.id}:meetingScheduled:${meeting.uid}:${meeting.startTime}` }, { runNow: true })
      const start = new Date(meeting.startTime).getTime()
      for (const offset of this.cfg.automation.reminderOffsetsMin) {
        const due = start - offset * 60e3
        // Skip reminders that would land within 30 min of the confirmation.
        if (due - this.now().getTime() < 30 * 60e3) continue
        await this.schedule({ type: 'wa', kind: 'meetingReminder', leadId: lead.id, meetingUid: meeting.uid,
          meetingStart: meeting.startTime, dueAt: new Date(due).toISOString(),
          id: `wa:${lead.id}:meetingReminder:${meeting.uid}:${meeting.startTime}:${offset}` })
      }
      if (b.action === 'scheduled' && lead.gaClientId) {
        await sendGa4Event(this.cfg.ga4, { clientId: lead.gaClientId, name: 'meeting_booked', params: { provider: b.provider, lead_grade: lead.grade } }, this.fetch)
      }
    } else if (prev?.status === 'scheduled' && new Date(meeting.startTime) > this.now()) {
      await this.schedule({ type: 'wa', kind: 'meetingCancelled', leadId: lead.id, meetingUid: meeting.uid,
        meetingStart: meeting.startTime, dueAt: this.iso(), id: `wa:${lead.id}:meetingCancelled:${meeting.uid}` }, { runNow: true })
    }
    return { ok: true, leadId: lead.id, status }
  }

  // =====================================================================
  // WhatsApp inbound messages + delivery statuses
  // =====================================================================

  async handleWhatsappEvents(events) {
    const results = []
    for (const e of events) {
      if (!e.id || !(await this.store.claim(`wa:${e.kind}:${e.id}:${e.status || ''}`, 86400 * 7))) {
        results.push({ duplicate: true })
        continue
      }
      results.push(e.kind === 'message' ? await this.inboundMessage(e) : await this.statusUpdate(e))
    }
    return results
  }

  async inboundMessage(e) {
    const phone = normalizePhone(`+${e.from}`)
    if (!phone) return { skipped: 'bad_number' }
    let id = await this.store.findLeadId('PHONE', phone)
    let lead = id ? await this.store.getLead(id) : null
    if (!lead) {
      lead = await this.upsertLead({ name: e.name, phone, source: 'whatsapp-inbound', attribution: { utm_source: 'whatsapp', utm_medium: 'chat' }, consent: {} },
        { kind: 'whatsapp_first_contact' })
    }
    lead.lastInboundAt = e.at
    let action = 'message'
    if (isOptOut(e.text)) {
      lead.whatsappOptOut = true
      lead.optOutAt = e.at
      if (lead.consent?.marketing) lead.consent.marketing = { ...lead.consent.marketing, granted: false, withdrawnAt: e.at }
      action = 'opt_out'
    } else if (isOptIn(e.text)) {
      // A customer messaging START is an explicit WhatsApp opt-in.
      lead.whatsappOptOut = false
      lead.consent.whatsapp = { granted: true, at: e.at, source: 'whatsapp-keyword', text: e.text }
      action = 'opt_in'
    }
    lead.updatedAt = this.iso()
    await this.store.putLead(lead)
    await this.activity(lead.id, `whatsapp_inbound${action === 'message' ? '' : `_${action}`}`, { text: String(e.text || '').slice(0, 1000), messageId: e.id })
    return { ok: true, leadId: lead.id, action }
  }

  async statusUpdate(e) {
    const msgId = (await this.store.findMessageIdByProviderId(e.id)) || (e.gsId && (await this.store.findMessageIdByProviderId(e.gsId)))
    if (!msgId) return { skipped: 'unknown_message' }
    const msg = await this.store.getMessage(msgId)
    if (!msg) return { skipped: 'unknown_message' }
    const rank = { submitted: 0, sent: 1, delivered: 2, read: 3, failed: 4 }
    const wasDelivered = ['delivered', 'read'].includes(msg.status)
    msg.statusHistory = [...(msg.statusHistory || []), { status: e.status, at: e.at, error: e.error || undefined }]
    if ((rank[e.status] ?? -1) >= (rank[msg.status] ?? -1)) msg.status = e.status
    if (e.error) msg.error = e.error
    await this.store.putMessage(msg)
    if (e.status === 'failed') await this.activity(msg.leadId, 'whatsapp_delivery_failed', { kind: msg.kind, error: e.error })
    if (e.status === 'delivered' && !wasDelivered) await this.activity(msg.leadId, 'whatsapp_delivered', { kind: msg.kind })
    return { ok: true, messageId: msgId, status: msg.status }
  }

  // =====================================================================
  // Admin
  // =====================================================================

  async listLeads({ limit = 50, cursor, status, q } = {}) {
    const page = await this.store.listLeads({ limit: Math.min(Number(limit) || 50, 200), cursor })
    let items = page.items
    if (status) items = items.filter((l) => l.status === status)
    if (q) {
      const s = String(q).toLowerCase()
      items = items.filter((l) => [l.name, l.email, l.company, l.phone, l.id].some((v) => String(v || '').toLowerCase().includes(s)))
    }
    return { items: items.map(summary), cursor: page.cursor }
  }

  async leadDetail(id) {
    const lead = await this.store.getLead(id)
    if (!lead) return null
    const activities = await this.store.listActivities(id)
    return { lead, activities }
  }

  async updateLead(id, patch, actor = 'admin') {
    const lead = await this.store.getLead(id)
    if (!lead) return null
    const changes = {}
    if (patch.status && STATUSES.includes(patch.status) && patch.status !== lead.status) {
      changes.status = [lead.status, patch.status]
      lead.status = patch.status
      if (['qualified', 'won'].includes(patch.status) && lead.gaClientId) {
        await sendGa4Event(this.cfg.ga4, { clientId: lead.gaClientId, name: patch.status === 'won' ? 'deal_won' : 'qualified_lead', params: { value: Number(patch.dealValue || lead.dealValue) || 0, currency: 'INR' } }, this.fetch)
      }
    }
    for (const k of ['owner', 'nextFollowUpAt', 'dealValue', 'lostReason']) {
      if (patch[k] !== undefined) { changes[k] = patch[k]; lead[k] = typeof patch[k] === 'string' ? patch[k].slice(0, 200) : patch[k] }
    }
    if (patch.note) {
      const note = { at: this.iso(), by: actor, text: String(patch.note).slice(0, 2000) }
      lead.notes = [...(lead.notes || []), note]
      await this.activity(id, 'note', { text: note.text })
    }
    if (patch.whatsappOptOut === true) { lead.whatsappOptOut = true; lead.optOutAt = this.iso(); changes.whatsappOptOut = true }
    lead.updatedAt = this.iso()
    await this.store.putLead(lead)
    if (Object.keys(changes).length) await this.activity(id, 'updated', { by: actor, changes: JSON.stringify(changes).slice(0, 500) })
    return lead
  }

  async metrics({ from, to } = {}) {
    const fromIso = from || new Date(this.now().getTime() - 30 * 86400e3).toISOString()
    const toIso = to || this.iso()
    const leads = (await this.store.scanLeadsSince(fromIso)).filter((l) => l.createdAt <= toIso && l.status !== 'spam')
    const spend = await this.store.listSpend()
    const months = new Set(monthsBetween(fromIso, toIso))

    const by = (keyFn) => {
      const m = {}
      for (const l of leads) {
        const k = keyFn(l) || 'unknown'
        m[k] ||= { leads: 0, qualified: 0, meetings: 0, won: 0, spend: 0 }
        m[k].leads++
        if (l.grade === 'A' || ['qualified', 'meeting_scheduled', 'meeting_done', 'proposal', 'won'].includes(l.status)) m[k].qualified++
        if (l.meeting) m[k].meetings++
        if (l.status === 'won') m[k].won++
      }
      return m
    }
    const channels = by((l) => l.channel)
    for (const s of spend.filter((s) => months.has(s.month))) {
      channels[s.channel] ||= { leads: 0, qualified: 0, meetings: 0, won: 0, spend: 0 }
      channels[s.channel].spend += Number(s.amount) || 0
    }
    for (const c of Object.values(channels)) {
      c.costPerLead = c.leads && c.spend ? round(c.spend / c.leads) : null
      c.costPerQualified = c.qualified && c.spend ? round(c.spend / c.qualified) : null
      c.costPerMeeting = c.meetings && c.spend ? round(c.spend / c.meetings) : null
      c.cac = c.won && c.spend ? round(c.spend / c.won) : null
    }

    const total = leads.length
    const meetings = leads.filter((l) => l.meeting).length
    const totalSpend = Object.values(channels).reduce((s, c) => s + c.spend, 0)
    return {
      range: { from: fromIso, to: toIso },
      totals: {
        leads: total,
        gradeA: leads.filter((l) => l.grade === 'A').length,
        meetings,
        leadToMeetingRate: total ? round(meetings / total) : null,
        won: leads.filter((l) => l.status === 'won').length,
        whatsappConsentRate: total ? round(leads.filter((l) => l.consent?.whatsapp?.granted).length / total) : null,
        spend: totalSpend,
        costPerLead: total && totalSpend ? round(totalSpend / total) : null,
        costPerMeeting: meetings && totalSpend ? round(totalSpend / meetings) : null,
      },
      byChannel: channels,
      byCampaign: by((l) => l.attribution?.first?.utm_campaign || l.attribution?.last?.utm_campaign),
      byLandingPage: by((l) => l.attribution?.first?.landingPage),
      byStatus: Object.fromEntries(STATUSES.map((s) => [s, leads.filter((l) => l.status === s).length])),
    }
  }

  async setSpend({ month, channel, amount }) {
    if (!/^\d{4}-\d{2}$/.test(month || '')) throw new Error('month must be YYYY-MM')
    if (!/^[a-z0-9_]{2,40}$/.test(channel || '')) throw new Error('channel must be a slug like google_ads')
    const n = Number(amount)
    if (!Number.isFinite(n) || n < 0) throw new Error('amount must be a non-negative number')
    await this.store.putSpend(month, channel, n)
    return { month, channel, amount: n }
  }

  async exportCsv() {
    const rows = []
    let cursor
    do {
      const page = await this.store.listLeads({ limit: 200, cursor })
      rows.push(...page.items)
      cursor = page.cursor
    } while (cursor && rows.length < 10000)
    const cols = ['id', 'createdAt', 'status', 'grade', 'score', 'name', 'email', 'phone', 'company', 'role', 'companySize', 'interest', 'channel',
      'first_utm_source', 'first_utm_medium', 'first_utm_campaign', 'last_utm_campaign', 'meetingStatus', 'meetingStart', 'whatsappConsent', 'marketingConsent', 'whatsappOptOut', 'owner']
    const val = (l, c) => ({
      first_utm_source: l.attribution?.first?.utm_source, first_utm_medium: l.attribution?.first?.utm_medium,
      first_utm_campaign: l.attribution?.first?.utm_campaign, last_utm_campaign: l.attribution?.last?.utm_campaign,
      meetingStart: l.meeting?.startTime, whatsappConsent: l.consent?.whatsapp?.granted ? 'yes' : 'no',
      marketingConsent: l.consent?.marketing?.granted ? 'yes' : 'no',
    }[c] ?? l[c])
    const esc = (v) => {
      let s = v == null ? '' : String(v)
      if (/^[=+\-@]/.test(s)) s = `'${s}` // spreadsheet formula injection
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    return [cols.join(','), ...rows.map((l) => cols.map((c) => esc(val(l, c))).join(','))].join('\n')
  }
}

// ---------------------------------------------------------------------------

function scoreFields(lead) {
  const { score, grade, reasons } = scoreLead(lead)
  return { score, grade, scoreReasons: reasons }
}

/** Short, human description of what the lead asked about, for message personalisation. */
const BOOKING_WA_TEXT = 'Gave their WhatsApp number on the booking form, which states it is used for booking confirmation and reminders.'

/**
 * A WhatsApp number entered on the booking form is consent for booking updates
 * (the form field says so). An explicit "No" to a whatsapp consent question wins.
 */
export function bookingConsent(b, phone) {
  if (!phone) return {}
  if (b.whatsappConsent === false) return {}
  return { whatsapp: true, text: BOOKING_WA_TEXT }
}

export function topicOf(lead) {
  const raw = String(lead.interest || '').trim()
  if (!raw || /^something else$/i.test(raw)) return 'your AI requirements'
  const t = raw.replace(/\s+/g, ' ').slice(0, 80)
  return /^(ai|an?|the)\b/i.test(t) || /^[A-Z]{2,}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1)
}

const firstName = (name) => (String(name || '').trim().split(/\s+/)[0] || 'there').slice(0, 40)
const round = (n) => Math.round(n * 100) / 100
const stripEmpty = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''))

/** Coarse acquisition channel from a touch (first touch preferred). */
export function channelOf(t = {}) {
  const src = (t.utm_source || '').toLowerCase()
  const med = (t.utm_medium || '').toLowerCase()
  const ref = (t.referrer || '').toLowerCase()
  if (t.gclid || t.gbraid || t.wbraid || (src === 'google' && /cpc|ppc|paid/.test(med))) return 'google_ads'
  if (t.fbclid && /cpc|paid/.test(med)) return 'meta_ads'
  if (t.li_fat_id || (src.includes('linkedin') && /cpc|paid|sponsored/.test(med))) return 'linkedin_ads'
  if (src.includes('linkedin')) return 'linkedin_organic'
  if (src.includes('whatsapp')) return 'whatsapp'
  if (med === 'email' || src.includes('email') || src.includes('newsletter')) return 'email'
  if (/facebook|instagram/.test(src) || t.fbclid) return 'meta_organic'
  if (src) return src.replace(/[^a-z0-9]+/g, '_').slice(0, 40)
  if (/google\.|bing\.|duckduckgo\.|yahoo\./.test(ref)) return 'organic_search'
  if (/linkedin\./.test(ref)) return 'linkedin_organic'
  if (ref && ref !== 'direct' && !ref.includes('inikola.com')) return 'referral'
  return 'direct'
}

function monthsBetween(fromIso, toIso) {
  const out = []
  const d = new Date(fromIso.slice(0, 7) + '-01T00:00:00Z')
  const end = new Date(toIso)
  while (d <= end && out.length < 36) {
    out.push(d.toISOString().slice(0, 7))
    d.setUTCMonth(d.getUTCMonth() + 1)
  }
  return out
}

function summary(l) {
  return {
    id: l.id, createdAt: l.createdAt, updatedAt: l.updatedAt, status: l.status, grade: l.grade, score: l.score,
    name: l.name, email: l.email, phone: l.phone, company: l.company, role: l.role, interest: l.interest, channel: l.channel,
    campaign: l.attribution?.first?.utm_campaign || l.attribution?.last?.utm_campaign || '',
    meeting: l.meeting || null, whatsappConsent: Boolean(l.consent?.whatsapp?.granted), whatsappOptOut: Boolean(l.whatsappOptOut),
    owner: l.owner || '', nextFollowUpAt: l.nextFollowUpAt || '', submissions: l.submissions,
  }
}

/** Shape expected by scripts/lead-endpoint.gs (unchanged columns + a few new ones). */
const ACTIVITY_LABELS = {
  meeting_scheduled: 'Meeting booked', meeting_rescheduled: 'Meeting rescheduled', meeting_cancelled: 'Meeting cancelled',
  auto_booking_failed: 'Requested slot was taken; booking link sent',
  whatsapp_inbound: 'WhatsApp message received', whatsapp_inbound_opt_out: 'Replied STOP on WhatsApp',
  whatsapp_inbound_opt_in: 'Replied START on WhatsApp',
}
const MESSAGE_NAMES = {
  leadAck: 'reply email to lead', teamAlert: 'team alert email', enquiryReceived: 'WhatsApp enquiry receipt',
  meetingScheduled: 'WhatsApp meeting confirmation', meetingReminder: 'WhatsApp reminder',
  meetingCancelled: 'WhatsApp cancellation notice', consultationFollowup: 'WhatsApp follow-up',
}

/** Plain-English line for the sheet's Activity tab; null = not worth a row. */
export function activityText(type, d = {}) {
  const what = MESSAGE_NAMES[d.kind] || d.kind || ''
  switch (type) {
    case 'email_sent': return `Sent ${what || 'email'}`
    case 'email_failed': return `Email failed (${what}): ${String(d.error || '').slice(0, 80)}`
    case 'whatsapp_sent': return `Sent ${what || 'WhatsApp'}`
    case 'whatsapp_failed': return `WhatsApp failed (${what}): ${String(d.error || '').slice(0, 80)}`
    case 'whatsapp_delivered': return `WhatsApp delivered (${what})`
    case 'whatsapp_delivery_failed': return `WhatsApp not delivered (${what}): ${String(d.error || '').slice(0, 80)}`
    case 'whatsapp_suppressed': return d.reason ? `WhatsApp not sent: ${d.reason}` : null
    case 'updated': {
      let c = {}
      try { c = JSON.parse(d.changes || '{}') } catch { /* ignore */ }
      if (Array.isArray(c.status)) return `Status changed to ${c.status[1]}${d.by ? ` by ${d.by}` : ''}`
      return `Lead updated by team${c.owner ? ` (owner: ${c.owner})` : ''}`
    }
    case 'note': return `Note: ${String(d.text || '').slice(0, 120)}`
    case 'whatsapp_inbound': return `WhatsApp message received: ${String(d.text || '').slice(0, 120)}`
    case 'sheet_forward_failed': case 'form_submitted': return null
    default: return ACTIVITY_LABELS[type] || null
  }
}

/** The visitor's message plus the extra answers, without repeating lines the form already included. */
export function sheetMessage(input) {
  const msg = String(input.message || '')
  const extra = [input.requestedSlot && `Requested slot (IST): ${input.requestedSlot}`,
    input.budget && `Budget: ${input.budget}`, input.timing && `Timing: ${input.timing}`,
    input.industry && `Industry: ${input.industry}`]
    .filter(Boolean).filter((line) => !msg.toLowerCase().includes(line.split(':')[0].toLowerCase() + ':'))
  return [msg, ...extra].filter(Boolean).join('\n')
}

function sheetRow(lead, input) {
  const a = input.attribution || {}
  return {
    type: 'lead', requestedSlot: input.callRequested ? 'Call me to find a time' : input.requestedSlot,
    status: lead.status, submissions: lead.submissions,
    ref: lead.id, submittedAt: lead.updatedAt, source: input.source, name: lead.name, email: lead.email,
    company: lead.company, role: lead.role, phone: lead.phone ? `+${lead.phone}` : input.phoneRaw,
    companySize: lead.companySize, interest: lead.interest,
    message: sheetMessage(input),
    page: input.page, landingPage: input.landingPage, referrer: input.referrer,
    utm_source: a.utm_source, utm_medium: a.utm_medium, utm_campaign: a.utm_campaign, utm_content: a.utm_content, utm_term: a.utm_term,
    gclid: a.gclid, fbclid: a.fbclid,
    grade: lead.grade, score: lead.score, channel: lead.channel, repeat: lead.submissions > 1 ? 'yes' : 'no',
    whatsappConsent: lead.consent?.whatsapp?.granted ? 'yes' : 'no', marketingConsent: lead.consent?.marketing?.granted ? 'yes' : 'no',
  }
}
