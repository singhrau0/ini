# iNikola marketing & lead system — architecture, setup and operations

Status as of 10 Dec 2026. Each item is marked **Built** (code exists),
**Tested** (passes automated tests locally), **Verified live** (proven against
the real external service) or **Pending** (needs an action listed in §9).

---

## 1. What exists now

```
 Visitor ─▶ inikola.com (S3 + CloudFront, static React)          GTM-53ZJRVD7 (consent-gated)
              │  forms, /book, campaign pages, consent bar             ▲ dataLayer events (no PII)
              │                                                        │
              ▼ POST /v1/leads                                         │
 ┌──────────────────────── backend/ (AWS Lambda + DynamoDB, ap-south-1) ────────────────────────┐
 │ validate · spam/rate-limit · dedupe by email/phone · score A/B/C · attribution · consent    │
 │   ├─▶ Google Apps Script → team Sheet + email alert   (existing, kept)                       │
 │   ├─▶ job queue → Gupshup Gateway API (WhatsApp templates) with retries/backoff              │
 │   ◀── /v1/webhooks/calcom | /calendly   (signed) → meeting record, confirmation, reminders  │
 │   ◀── /v1/webhooks/gupshup/<token>      inbound messages, STOP/START, delivery status       │
 │   └─▶ GA4 Measurement Protocol (optional): meeting_booked, qualified_lead, deal_won          │
 │ /v1/admin/*  (bearer token) ──▶ inikola.com/admin/  lead list, timeline, funnel, spend, CSV  │
 └──────────────────────────────────────────────────────────────────────────────────────────────┘
```

Why this shape: the site was static with no backend. WhatsApp and booking
webhooks need a server that holds secrets, so the smallest reliable thing was
added on the AWS account the site already uses. No new SaaS subscription.
The Google Sheet stays the team's familiar inbox. The CRM is lightweight
(DynamoDB + `/admin/`), not a product the team has to learn.

| Area | Status |
| --- | --- |
| Backend lead intake, dedupe, scoring, consent, rate limiting, spam rules | Built · Tested (35 unit/integration tests; 41-check browser e2e) |
| WhatsApp send (Gupshup Gateway API), retries, test-mode allow-list, opt-out | Built · Tested against a mock gateway · **Not yet verified live** (wallet 0, templates pending) |
| Booking webhooks (Cal.com HMAC, Calendly signed) → confirmation + reminders + cancel | Built · Tested · Not yet connected to the live scheduler |
| Inbound WhatsApp (Meta v3 + Gupshup v2 formats), STOP/START, delivery status | Built · Tested · Webhook not yet registered (needs deployed URL) |
| Admin dashboard `/admin/` | Built · Tested end-to-end in Chrome against local backend |
| Consent Mode v2 + consent bar, GTM snippet fix, event tracking | Built · Tested in headless Chrome |
| Privacy policy + subprocessor list updated | Built |
| 6 WhatsApp templates (incl. personalised `inikola_enquiry_details`) | **Submitted to Meta via Gupshup, pending approval** |
| Server-side email: team alert + personalised reply to every lead (SMTP) | Built · Tested against a local SMTP server and in the browser e2e · needs `SMTP_*` secrets |
| No mail-app fallback: failed sends are queued in the browser and resent automatically | Built · Tested (server unreachable → message → resent on next visit) |
| Landing-page slot picker shows live Cal.com availability and books the chosen slot (invites to both calendars) | Built · Cal.com API verified live (slots read, unauthenticated booking endpoint) · booking tested against a mock |
| WhatsApp meeting confirmation with time + 24 h / 1 h reminders for auto-booked slots | Built · Tested |
| GA4 / Ads / Pixel / LinkedIn tags in GTM | **Pending** — container is published empty; account owner must add tags (§6) |

---

## 2. Findings from the audit (before this change)

- No backend; leads went straight from the browser to an Apps Script.
- The GTM container `GTM-53ZJRVD7` is **published as version 1 with no tags**:
  no GA4, Ads, Meta or LinkedIn tag fires. No analytics are being collected.
- The main site's GTM snippet loaded `gtm.js` without pushing the `gtm.js`
  event, so "All Pages" triggers would never have fired on the main site
  (campaign pages were fine). **Fixed.**
- Main-site forms, WhatsApp links and Cal.com bookings emitted no conversion
  events (only the campaign pages did). **Fixed.**
- Privacy policy said no advertising trackers and listed no WhatsApp, scheduler
  or consent handling. **Updated** to match what is now implemented.
- `legalName` showed "iNikola Technologies"; now "Inikola (OPC) Private Limited".
- WhatsApp links point to **+91 93050 09726** (personal). Left as is on
  purpose (§7).
- Email DNS (not changed — needs your approval): MX mixes Google
  (`smtp.google.com`, priority 1) with Hostinger (priority 5/10); SPF covers only
  Hostinger; DMARC is `p=none`; no Google DKIM record found. Pick one mail
  provider, then align MX, SPF and DKIM, and move DMARC to `quarantine`.
- Gupshup: Agent Assist had **no WhatsApp account linked**, so inbound chats
  had nowhere to land. Linking it fails on Gupshup's side (HTTP 500 from
  `gupshuptest.assist.gupshup.io` — note the *test* host) → raise with support
  on ticket 290371.

---

## 3. Lead lifecycle and messaging rules

0. **Thank-you page**: main-site forms redirect to `/thank-you?ref=INK-…` (noindex,
   personalised, booking CTA); campaign pages keep `/lp/thank-you/`.
1. **Form submit** → stored (or merged into an existing lead by email, then
   phone), scored, attributed (first touch kept 90 days + last touch), forwarded
   to the Sheet. Response includes a reference like `INK-7F3K2Q`.
1a. **Preferred slot chosen on a landing page** → booked straight into Cal.com
   (event type 7066799). Cal.com emails the calendar invitation to the visitor
   and to you. If the slot was just taken, the visitor is told on the thank-you
   page and in the email, with the booking link. "Call me" requests are not booked.
1b. **Emails (server-side, no mail app)** → personalised reply to the lead (meeting
   time + join link if booked, otherwise next steps and the booking link) and a
   new-lead alert to `LEAD_NOTIFY_EMAIL` with Reply-To set to the lead.
2. **If "I agree" ticked and a phone number given** (one required box on every form; its text covers WhatsApp confirmations and reminders) → one message now: the meeting confirmation
   (with time and join link) when a slot was booked, otherwise
   `inikola_enquiry_details` / `inikola_enquiry_received`.
3. **Booking webhook** → meeting stored and linked (Cal.com `metadata[leadRef]`
   from our embed, else email, else phone). If consented:
   `inikola_meeting_scheduled` now, `inikola_meeting_reminder` at 24 h and 1 h
   before (each skipped if it would fall within 30 min of booking).
4. **Reschedule** → old meeting marked `rescheduled`; old reminders detect they
   are stale and skip themselves; new confirmation + reminders scheduled.
5. **Cancel** (future meeting) → `inikola_meeting_cancelled` with rebooking link.
6. **48 h after first enquiry, no meeting, no reply, marketing consent given**
   → one `inikola_consultation_followup` (marketing), only 10:00–19:00 IST.
7. **Inbound "STOP"** → all automated WhatsApp to that number stops; marketing
   consent withdrawn. **"START"** → explicit re-opt-in.

Safety: `WHATSAPP_TEST_MODE=true` (default) sends **only** to numbers in
`WHATSAPP_TEST_RECIPIENTS`; everyone else is logged as suppressed. Every send is
idempotent (deterministic job id + "sent" claim), so webhook retries or double
submits never double-message. Transient failures (network, 5xx, throttling,
insufficient wallet balance) retry at 2/10/30/120/360 min; permanent rejections
are recorded on the lead timeline.

Template variables (configure the numeric IDs after approval):

| Env var | Template | Category | Variables |
| --- | --- | --- | --- |
| `WA_TPL_ENQUIRY_DETAILED` | inikola_enquiry_details (preferred) | Utility | first name, what they asked about, reference |
| `WA_TPL_ENQUIRY_RECEIVED` | inikola_enquiry_received (fallback) | Utility | first name, reference |
| `WA_TPL_MEETING_SCHEDULED` | inikola_meeting_scheduled | Utility | first name, date/time IST, join link |
| `WA_TPL_MEETING_REMINDER` | inikola_meeting_reminder | Utility | first name, date/time IST, join link |
| `WA_TPL_MEETING_CANCELLED` | inikola_meeting_cancelled | Utility | first name, date/time IST, booking link |
| `WA_TPL_CONSULTATION_FOLLOWUP` | inikola_consultation_followup | Marketing | first name, booking link |

A message type whose template ID is empty is simply skipped.

---

## 4. Tracking plan (dataLayer events)

All events strip personal data (name, email, phone, message, company, role).

| Event | Fires when | Params |
| --- | --- | --- |
| `page_view_virtual` | SPA route change (first view comes from GTM page load) | `page_path`, `page_title` |
| `form_start` | first focus in a form | `form_source` |
| `generate_lead` | backend **accepted** the lead | `form_source`, `lead_interest`, `whatsapp_opt_in` |
| `booking_confirmed` | Cal.com `bookingSuccessfulV2` / Calendly `event_scheduled` | `booking_provider` |
| `whatsapp_click`, `phone_click`, `email_click` | link clicks anywhere | `placement`, `page_path` |
| `brochure_download`, `book_cta_click` | link clicks | `placement`, `link_target` |
| `consent_update` | visitor accepts/declines | `consent_analytics`, `consent_ads` |
| campaign pages: `cta_click`, `form_step`, `slot_selected`, `generate_lead`, `lead_confirmed` | unchanged | — |
| campaign pages: `live_slots_shown`, `meeting_booked`, `lead_delivery_failed` | live calendar shown / slot booked from the form / server unreachable | `days`, `booking_source` |

**Conversions:** use `generate_lead` (primary) and `booking_confirmed`
(secondary) as Google Ads conversions. On campaign pages do **not** also count
`lead_confirmed` (it duplicates `generate_lead`). Server-side, the backend can
send `meeting_booked`, `qualified_lead` and `deal_won` to GA4 via Measurement
Protocol when `GA4_MEASUREMENT_ID` + `GA4_API_SECRET` are set.

---

## 5. Deploy

### Automated deploy (GitHub Actions — `.github/workflows/deploy.yml`)

Every push to `main` runs two jobs:

1. **backend** — `npm ci && npm test`, then `sam deploy` of `backend/` as stack
   `inikola-marketing` in ap-south-1, then a health + CORS check.
2. **site** — builds the website. If the backend job passed its health check,
   forms post to `<ApiUrl>/v1/leads` and `/admin/` talks to `<ApiUrl>`;
   otherwise forms keep posting to the existing `VITE_LEAD_ENDPOINT`
   (Apps Script). A backend failure can never break lead capture.

The backend forwards every lead to the existing Apps Script URL (the
`VITE_LEAD_ENDPOINT` secret), so the team sheet and email alert keep working.

**Repository secrets**: the full list, with where to get each value, is in
[`docs/GITHUB_SECRETS.md`](GITHUB_SECRETS.md). In short:

| Secret | Needed for |
| --- | --- |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` (+ optional `LEAD_NOTIFY_EMAIL`, `MAIL_FROM`, `SMTP_PORT`) | lead reply + team alert emails |
| `INIKOLA_ADMIN_TOKEN` | `/admin/` dashboard |
| `GUPSHUP_TOKEN`, `GUPSHUP_WEBHOOK_TOKEN` | WhatsApp |
| `CALCOM_WEBHOOK_SECRET` | bookings made directly on cal.com, reschedules, cancellations |
| `SHEET_WEBHOOK_SECRET`, `GA4_API_SECRET` | optional |

**Repository variables** (same page → *Variables*, not secret):

| Variable | Value |
| --- | --- |
| `WA_TPL_*` (optional) | override a built-in template ID (Facebook template ID) or `off`. Built in, all approved 11 Dec 2026: enquiry_details 1152193530922447, enquiry_received 2337772063731858, meeting_scheduled 1028614552979108, meeting_reminder 2039553063360361, meeting_cancelled 992315463636693, consultation_followup 1671642301108995 |
| `WHATSAPP_TEST_MODE` | `true` to restrict sends to `WHATSAPP_TEST_RECIPIENTS`; default `false` |
| `CAL_EVENT_TYPE_ID` | defaults to `7066799` (cal.com/amaninikola/30min) |
| `GA4_MEASUREMENT_ID`, `VITE_WHATSAPP_NUMBER`, `GUPSHUP_USER_ID` | optional (user id defaults to `2000280333`) |

After changing secrets or variables, re-run the workflow (Actions → *Build and
deploy* → Run workflow). The AWS key must be allowed to use CloudFormation,
Lambda, API Gateway, DynamoDB, IAM role creation, EventBridge, CloudWatch Logs and
the SAM artifacts bucket — a scoped policy is in `docs/aws-deploy-policy.json`.
If the backend job fails, the site job still deploys, but forms can only deliver
if `VITE_LEAD_ENDPOINT` holds a working Apps Script URL; otherwise enquiries are
kept in the visitor's browser and resent once the backend is live.

Manual alternative: `cd backend && sam build && sam deploy --guided --region ap-south-1`.

### Wire the outside services

1. **Gupshup → WhatsApp → Webhooks → Add Webhook**: URL
   `<ApiUrl>/v1/webhooks/gupshup/<GupshupWebhookToken>`, format **Meta format (v3)**,
   subscribe to message and status events. Keep the existing COMMERCE_ONBOARDING
   webhook as it is.
2. **Cal.com → Settings → Developer → Webhooks → New**: URL `<ApiUrl>/v1/webhooks/calcom`,
   triggers Booking Created / Rescheduled / Cancelled, secret = `CalcomWebhookSecret`.
   Free on Cal.com. In the event type, add a **phone number** booking question
   (`attendeePhoneNumber`) and a consent checkbox if you want WhatsApp for people
   who book without filling a form.
3. **Apps Script**: paste the updated `scripts/lead-endpoint.gs`, set the
   `SHARED_SECRET` script property, **Deploy → Manage deployments → edit → New version**.

### Frontend

Nothing to set by hand: the workflow points the forms at the backend when it is
healthy. Keep `VITE_LEAD_ENDPOINT` as the Apps Script URL (it is the fallback and
the backend's sheet target).

### Go-live checklist

1. Top up the Gupshup wallet (outbound sends fail at 0 credits).
2. After templates are approved, put their IDs in the repository variables above and re-run the workflow.
3. `cd backend && GUPSHUP_USER_ID=… GUPSHUP_TOKEN=… WHATSAPP_TEST_RECIPIENTS=919305009726 npm run whatsapp:test -- <templateId> Aman INK-TEST01`
   → message arrives on your phone = **outbound verified live**.
4. Reply "Hi" from your phone → appears in `/admin/` timeline = **inbound verified live**.
5. Submit the site form with your number + WhatsApp consent → acknowledgement arrives.
6. Book a Cal.com slot → confirmation arrives; cancel it → cancellation arrives.
7. (Only if you enabled test mode) set `WHATSAPP_TEST_MODE=false` and re-run the workflow.

---

## 6. GTM — what the container owner needs to add

The container is published empty and owned by a Google account other than the
one used here. In GTM (no code change needed):

1. **Consent**: Admin → Container settings → enable consent overview. The site
   already sets Consent Mode v2 defaults (denied) and updates on Accept.
2. **GA4**: Google tag with your `G-…` ID, trigger *Initialization – All Pages*.
   GA4 event tags for `generate_lead`, `booking_confirmed`, `whatsapp_click`,
   `form_start`, `page_view_virtual` (Custom Event triggers on those names; map
   the params above as event parameters).
3. **Google Ads** (when campaigns start): Conversion Linker on all pages;
   Ads conversion tags on `generate_lead` and `booking_confirmed`.
4. **LinkedIn Insight Tag**: recommended over Meta for B2B enterprise
   targeting; conversion on `generate_lead`.
5. **Meta Pixel**: optional; only if Meta/Instagram ads are planned.
6. Submit and **Publish** a new version. Verify in Tag Assistant.

Also link Search Console to the GA4 property (two Google site-verification
TXT records already exist on the domain).

---

## 7. Decisions and why

- **Cal.com stays the scheduler.** It is already live, connected to Aman's
  Google Calendar, and its webhooks are signed and free. Calendly is fully
  supported by the backend if you switch (`VITE_BOOKING_URL` + `CalendlySigningKey`).
  Calendly's developer FAQ now says webhooks work on all plans, but its help
  centre still lists Standard and above, so verify before relying on the free tier.
- **WhatsApp chat links stay on +91 93050 09726.** The business number is on the
  API, so it cannot be answered from the WhatsApp app; with Agent Assist not
  linked, chats to it would go unanswered. Switch `VITE_WHATSAPP_NUMBER` to
  `917075730094` only once inbound is visible in `/admin/` or Agent Assist and
  someone is watching it.
- **Agent Assist is optional.** Inbound messages are captured by our own
  webhook regardless; Agent Assist is only needed for replying from a shared
  inbox. Replies inside 24 h are free-form there; the backend itself sends only
  approved templates.
- **No Meta CAPI / Ads offline import yet**: add when paid campaigns start; the
  backend has the hook point (`sendGa4Event` and lead `gclid`/`fbclid`/`li_fat_id`).
- **Turnstile/reCAPTCHA not added**: honeypot, time-to-submit, link-count and
  per-IP/per-email rate limits are in place. Add Cloudflare Turnstile (free) if
  spam appears.

---

## 8. Costs (estimate, Dec 2026)

| Item | Cost |
| --- | --- |
| AWS Lambda + API Gateway + DynamoDB + logs at < 10k requests/month | ≈ ₹0–100/month |
| Gupshup platform fee | ₹0.03 utility/service, ₹0.2869 marketing per message (+18% GST) — from your active rate card RC-04013 |
| Meta fee (India) | ≈ ₹0.115 per utility, ≈ ₹0.8631 per marketing message (Meta's rate card; changes periodically) |
| Per lead with WhatsApp consent + booked meeting | ack + confirmation + 2 reminders ≈ 4 × ₹0.145 ≈ ₹0.60 |
| 100 leads, 30 meetings, 30 marketing follow-ups / month | ≈ ₹100–150 incl. GST |
| Cal.com, GTM, GA4, Apps Script, Search Console | free |

The Gupshup minimum wallet top-up was not visible in the console; check it under **Buy more credits**.

---

## 9. Pending — needs you

1. **Approve and run the backend deploy** (AWS credentials; production infra change).
2. **Top up the Gupshup wallet** (financial).
3. Meta templates: all six approved; IDs are built into `backend/src/config.js`.
4. **Gupshup support (ticket 290371)**: Agent Assist account save returns HTTP 500
   from `gupshuptest.assist.gupshup.io`; channel status widget shows "Unavailable";
   MM Lite status; password-reset emails.
5. **GTM owner** adds GA4 / Ads / LinkedIn tags (§6) — needs the real IDs.
6. **Email DNS** cleanup (§2) — needs approval.
7. Optional: CIN, GSTIN and registered address in `src/data/site.js` (shown in footer).
8. Public contact email on the site stays `contact@inikola.com`; automated emails
   (lead replies and team alerts) are sent from `business@inikola.com`.

---

## 10. Operating it

- **Daily:** open `https://inikola.com/admin/`, paste the admin token (kept for
  the tab only). Sort by grade; update status, owner, next follow-up; add notes.
- **Monthly:** enter spend per channel in the dashboard → CPL, cost per meeting,
  CAC appear per channel and campaign.
- **Campaign links:** always tag ads and outreach with UTMs, e.g.
  `https://inikola.com/lp/generic/?utm_source=linkedin&utm_medium=paid&utm_campaign=ai-agents-q1&ag=agents`.
  WhatsApp/email campaigns: `utm_source=whatsapp|email&utm_medium=broadcast`.
- **Logs:** CloudWatch `/aws/lambda/inikola-marketing-*`. Look for
  `job.failed`, `gupshup.send.rejected`, `sheet.forward.failed`.
- **Export:** CSV button in the dashboard (formula-injection safe).
- **Data requests:** find the lead in the dashboard; mark `whatsappOptOut` or ask
  for deletion (DynamoDB item `LEAD#<id>` + its `ACT#` items + lookups).

### Local development

```sh
cd backend && cp .env.example .env && npm run dev        # http://localhost:8787 (in-memory)
# other terminal, repo root:
VITE_LEAD_ENDPOINT=http://localhost:8787/v1/leads VITE_API_BASE=http://localhost:8787 npm run dev
```
