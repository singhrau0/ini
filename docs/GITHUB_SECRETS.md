# GitHub secrets for the marketing system

Where: **github.com/singhrau0/ini → Settings → Secrets and variables → Actions →
New repository secret**. Name exactly as below; paste the value; Save.
After adding or changing any of them, push to `main` or run **Actions →
Build and deploy → Run workflow**.

Never paste these values into chat, code, screenshots or the website.

## Already there (do not change)

`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (used to deploy the site and now the
backend), `VITE_LEAD_ENDPOINT` (optional Apps Script URL, kept as a fallback),
`VITE_BOOKING_URL`.

## 1. Needed for email (team alert + reply to every lead)

| Secret | Value | Where to get it |
| --- | --- | --- |
| `SMTP_HOST` | `smtp.gmail.com` **or** `smtp.hostinger.com` | Depends on where the sending mailbox lives (see below) |
| `SMTP_USER` | the full mailbox, e.g. `business@inikola.com` | The mailbox you log in to |
| `SMTP_PASS` | Google: a 16-letter **app password**. Hostinger: the mailbox password | See below |
| `LEAD_NOTIFY_EMAIL` (optional) | team inbox(es), comma separated, e.g. `business@inikola.com,contact@inikola.com` | Defaults to `SMTP_USER` |
| `MAIL_FROM` (optional) | `iNikola <business@inikola.com>` | Defaults to `iNikola <SMTP_USER>`; must be the same mailbox |

`SMTP_PORT` is 465 by default; only add it if your provider says otherwise.

**Which provider?** inikola.com's MX record points first to Google
(`smtp.google.com`), so mailboxes are most likely in **Google Workspace**:

- Google Workspace: sign in as that mailbox → myaccount.google.com → Security →
  turn on **2-Step Verification** → search **App passwords** → create one named
  "iNikola website" → copy the 16 letters (no spaces) into `SMTP_PASS`.
  `SMTP_HOST` = `smtp.gmail.com`. If "App passwords" is missing, the Workspace
  admin must allow it (Admin console → Security → Less secure apps / app passwords).
  Recommended: add `include:_spf.google.com` to the SPF TXT record so these
  emails do not land in spam (DNS change: do it when you are ready).
- Hostinger email: hPanel → Emails → your domain → the mailbox → password (reset
  it there if unknown). `SMTP_HOST` = `smtp.hostinger.com`. SPF already
  includes Hostinger.

## 2. Needed for the lead dashboard `/admin/`

| Secret | Value | Where to get it |
| --- | --- | --- |
| `INIKOLA_ADMIN_TOKEN` | 64 random characters | Terminal: `openssl rand -hex 32`. You type this on `https://inikola.com/admin/` to log in |

## 3. Needed for WhatsApp

| Secret | Value | Where to get it |
| --- | --- | --- |
| `GUPSHUP_TOKEN` | the API secret | Gupshup Conversation Cloud → **Integrations → APIs → WhatsApp API** → *Secret token* (copy) |
| `GUPSHUP_WEBHOOK_TOKEN` | 48 random characters | Terminal: `openssl rand -hex 24` (you also put it in the Gupshup webhook URL) |

The Client ID (`2000280333`) is already the default. WhatsApp only sends once the
Gupshup wallet has credit **and** Meta has approved the templates; then add the
template IDs as repository **Variables** (same page → *Variables* tab):
`WA_TPL_ENQUIRY_DETAILED`, `WA_TPL_ENQUIRY_RECEIVED`, `WA_TPL_MEETING_SCHEDULED`,
`WA_TPL_MEETING_REMINDER`, `WA_TPL_MEETING_CANCELLED`, `WA_TPL_CONSULTATION_FOLLOWUP`
(Gupshup → WhatsApp → Templates → the numeric ID next to each approved template).

## 4. Recommended: Cal.com webhook

| Secret | Value | Where to get it |
| --- | --- | --- |
| `CALCOM_WEBHOOK_SECRET` | 64 random characters | `openssl rand -hex 32`; paste the same value in Cal.com → Settings → Developer → Webhooks → New (URL from the workflow summary: `<ApiUrl>/v1/webhooks/calcom`, triggers Booking Created / Rescheduled / Cancelled) |

Bookings made from the landing-page form are handled without it. The webhook
adds bookings made directly on cal.com, reschedules and cancellations (so
reminders move or stop).

Auto-booking needs **no** Cal.com key: the public event
`cal.com/amaninikola/30min` (event type `7066799`) accepts bookings. Make sure
your Google Calendar is connected in Cal.com → Settings → Calendars so bookings
also land there and block your busy times.

## 5. Optional

| Secret | Use |
| --- | --- |
| `SHEET_WEBHOOK_SECRET` | if you keep the Google Sheet: same value as the Apps Script `SHARED_SECRET` property |
| `GA4_API_SECRET` + variable `GA4_MEASUREMENT_ID` | server-side "meeting booked" event in GA4 (GA4 → Admin → Data streams → Measurement Protocol API secrets) |

## AWS permission (one time)

The backend deploy uses the existing AWS key. If the **backend** job fails with
`AccessDenied`, attach `docs/aws-deploy-policy.json` to that IAM user:
AWS console → IAM → Users → (the deploy user) → Add permissions → Create inline
policy → JSON → paste → Save. Then re-run the workflow. While the backend cannot
deploy, the site still deploys.
