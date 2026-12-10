# iNikola — website

Corporate site for **iNikola**, repositioned from home automation to
**Enterprise AI Engineering + Secure AI Enablement**.

React 18 · Vite 5 · Tailwind 3 · Framer Motion · React Router 7 — deployed as a
static bundle to S3.

**Marketing & lead system** — lead backend (`backend/`, AWS Lambda + DynamoDB),
WhatsApp automation via Gupshup, Cal.com/Calendly booking webhooks, consent-aware
tracking and the `/admin/` lead dashboard. Architecture, setup, deploy steps,
tracking plan, costs and open items: **[docs/MARKETING_SYSTEM.md](docs/MARKETING_SYSTEM.md)**.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # → dist/ (bundle + prerendered per-route HTML + sitemap + robots)
npm run preview
```

---

## Before you go live — the three things that need your input

Everything else works out of the box. These need a value only you have.

### 1. Where leads go  → `VITE_LEAD_ENDPOINT`

Every form on the site (Contact, Book a demo, the ad landing page) posts JSON to
one URL. Set it in `.env` and rebuild:

```
VITE_LEAD_ENDPOINT=https://…
```

Any of these work — pick whichever your sales team already uses:

| Option | What to paste |
| --- | --- |
| **Marketing backend** (recommended) | `<ApiUrl>/v1/leads` from `backend/` — stores, scores, sends WhatsApp and forwards to the Sheet |
| **Google Sheets** (free, ~3 min) | Deploy `scripts/lead-endpoint.gs` as an Apps Script web app and paste its `/exec` URL. Setup steps are in the file. Writes every lead to a sheet and emails the team. |
| Formspree | `https://formspree.io/f/xxxxxxx` |
| Web3Forms | `https://api.web3forms.com/submit` |
| Zapier / Make | A catch-hook URL that writes into your CRM |
| Your own CRM | Any endpoint accepting a JSON POST |

Each submission carries `name, email, company, role, phone, companySize,
interest, message` plus `submittedAt`, `source` (which form), `page`,
`referrer` and all `utm_*` / `gclid` / `fbclid` parameters, so campaign
attribution works automatically.

**Without this set the forms still work** — the lead is stored in the visitor's
browser and their mail client opens pre-filled to `contact@inikola.com`. Nothing
is lost, but it is a worse experience. Set the variable.

### 2. Demo scheduling  → `VITE_BOOKING_URL` (optional)

Paste a Cal.com or Calendly link and `/book` embeds the live scheduler. Leave it
blank and `/book` shows a request form instead — which also works.

### 3. Testimonials and proof

`src/data/testimonials.js` is **empty on purpose**. The section is built and
styled but hidden. Add real, written-approval client quotes there, then set
`features.testimonials: true` in `src/data/site.js`. Do not ship invented
quotes — a fabricated testimonial is the fastest way to lose an enterprise deal.

The same rule governs `src/data/proof.js` and the `kind: 'client'` entries in
`src/data/portfolio.js`: only engagements that actually happened, anonymised to
sector where there is no written permission to name the client.

### 4. Statutory identifiers and compliance  → `src/data/site.js`

- `site.legal` — CIN, GSTIN and registered address. Each renders in the footer
  only once set, so nothing appears half-filled.
- `site.compliance` — our own posture, shown on `/security`. Keep
  `certified: false` until a certificate is genuinely in hand; publishing an
  unheld certification is the one claim on this site a security questionnaire
  will catch. To publish a real one, set `certified: true` and fill the
  standard, issuing body, certificate number, dates and scope.

---

## Content — where to edit what

All copy lives in plain data files. You will rarely need to touch a component.

| File | Controls |
| --- | --- |
| `src/data/site.js` | Company details, email, phone, nav, footer, feature flags |
| `src/data/solutions.js` | The 8 service pillars, control plane, deployment modes, pilot plan, commercial ladder |
| `src/data/products.js` | **Products — available today only** |
| `src/data/rnd.js` | **R&D — in development only** |
| `src/data/portfolio.js` | Shipped work and reference architectures |
| `src/data/team.js` | People, values, capabilities, open roles |
| `src/data/faq.js` | FAQ (rendered with FAQPage schema) |
| `src/data/insights.js` | Long-form articles |
| `src/data/industries.js` | Sector list |
| `src/data/routes.js` | Per-route title/description — **add new routes here** so they get meta tags and a sitemap entry |

### The Products / R&D rule

Anything a client can buy or deploy **today** lives in `products.js`. Anything
still being built lives in `rnd.js`. They are never rendered in the same listing,
and the R&D page states in-development status on every card. Keep it that way —
it is the single content rule with no exceptions.

---

## SEO and rendering without JavaScript

`npm run build` runs three steps: the client bundle, an SSR bundle
(`src/entry-prerender.jsx` → `dist-ssr/`), and `scripts/postbuild.mjs`, which
**prerenders every route's markup into `#root`**. Services, proof, security
detail and contact info are therefore in the HTML a crawler or a
JavaScript-disabled browser receives — no execution required. The build fails if
any public route prerenders to less than 500 characters of text, so an empty
shell can never ship unnoticed.

Two things make this work, and both matter if you change them:

- **`src/AppRoutes.jsx` is the single route tree.** The client passes lazily
  loaded pages into it; the prerenderer passes eagerly imported ones, because
  `renderToString` cannot suspend on `React.lazy` and would otherwise bake the
  loading spinner into every static page. Add a route in both `AppRoutes.jsx`
  and `src/data/routes.js`.
- **The prerendered markup is deliberately *not* hydrated** (see the comment in
  `src/main.jsx`). An exact server/client match is not achievable here — the
  hero canvas, framer-motion initial styles, locale-formatted dates and
  code-split routes all diverge — so `createRoot` renders over it predictably
  instead of React silently falling back after a hydration error.

Because framer-motion ships `opacity:0` in its initial styles, a `no-js` class
on `<html>` (removed by an inline script before first paint) drives a CSS rule
in `src/styles/index.css` that forces those elements visible when scripting is
genuinely unavailable. Without it the prerendered page would be blank.

- Per-route HTML also carries real `<title>`,
  description, canonical and Open Graph tags, so crawlers and link unfurlers get
  correct metadata without executing JavaScript.
- `sitemap.xml` and `robots.txt` are generated from `src/data/routes.js`.
- Structured data: Organization, FAQPage, Article, Service, SoftwareApplication
  and BreadcrumbList.
- `dist/404.html` and `dist/_redirects` are emitted for SPA fallback.

**S3 setup:** in bucket properties → Static website hosting, set both the index
document and the **error document** to `index.html`. Without the error document,
deep links like `/solutions/private-secure-ai` return 403 on refresh. If the site
sits behind CloudFront, add a custom error response mapping 403 and 404 to
`/index.html` with response code 200.

---

## The unlisted ad-campaign landing page

`/lp/private-ai` — built for paid campaigns:

- not in the navigation, the footer, or `sitemap.xml`
- `noindex, nofollow` in both the app and the prerendered HTML, and disallowed in
  `robots.txt`
- leads route to the same endpoint as everything else, tagged
  `ad-landing-private-ai` plus whatever UTM parameters brought the visitor in

Point ads at `https://inikola.com/lp/private-ai?utm_source=…&utm_campaign=…`.

---

## Brand assets

`node scripts/build-assets.mjs` regenerates, from the HTML sources in
`scripts/assets/`:

- `public/brochures/iNikola_Enterprise_AI_Brochure.pdf` — the 8-page company
  brochure behind the nav Brochure button
- `public/og-cover.png` — link-preview image
- `public/apple-touch-icon.png`

Edit the HTML, re-run, commit the output. Requires Google Chrome installed.

---

## Performance notes

- **No background video anywhere.** The hero is a bespoke canvas animation
  (~6 KB of code, no network request) that pauses off-screen and when the tab is
  hidden, and renders a single static frame under `prefers-reduced-motion`. There
  is no black-screen failure mode because there is nothing to fail to load.
- Every route below the homepage is code-split and lazily loaded.
- Images are lazy-loaded below the fold and served at sensible sizes.
- Smooth scrolling is loaded lazily and skipped entirely on touch devices and
  for reduced-motion visitors.

---

## Deployment

`.github/workflows/` builds on push to `main` and syncs `dist/` to S3.
`node_modules/` and `dist/` are no longer committed — CI installs and builds
them. If you previously cloned this repo, run `rm -rf node_modules && npm install`
once; the old tree contained Windows binaries that break macOS and Linux builds.

### Marketing landing pages

Two standalone Vite entries preserve the supplied campaign designs and page headers:

- `https://inikola.com/lp/generic/`
- `https://inikola.com/lp/security-focus/`

Folder URLs redirect to their explicit `index.html` object when CloudFront serves
the SPA fallback. Query parameters and fragments survive the redirect. These pages are intentionally absent
from public navigation and the sitemap, and include `noindex`. They remain publicly
accessible to anyone with the URL; they are not access-controlled pages.

Both load the existing GTM container `GTM-53ZJRVD7` in the document head.
Query parameter `ag` supports `chatbot`, `agents`, `automation`, `support`, and `hr`.
UTM parameters and ad click IDs accompany lead delivery. The dataLayer includes
`landing_variant` and `ad_group`, plus `cta_click`, `landing_link_click`,
`form_start`, `form_step`, `slot_selected`, and `generate_lead` events.
Clicks identify header/body/footer placement. Personal contact details are not
pushed into these events. Marketing can configure GTM tags/triggers against them;
Google Ads conversion configuration is managed in GTM, not this repository.

Forms use the existing `VITE_LEAD_ENDPOINT` deployment secret. Requested times
are preferences, subject to team confirmation. A successful endpoint response
fires `generate_lead`; missing or failed delivery opens the existing email fallback
and explicitly asks the visitor to send it, without reporting a conversion.
The existing lead-sheet integration receives form answers in its `message` column.

Local regression check (uses mocked lead delivery, no real enquiries):

```sh
npm run build
npm run preview
# In another terminal:
VITE_LEAD_ENDPOINT=http://localhost:3000/__test-leads npm run dev
# In another terminal (Google Chrome installed):
node tests/campaign.mjs
```

Set `PLAYWRIGHT_CHANNEL` to another installed Playwright browser channel if needed.


### Campaign thank-you page and integration status

Both campaign forms redirect to `/lp/thank-you/index.html` only after the lead
endpoint accepts the enquiry. The supplied thank-you design includes the same
GTM container as both landing pages. The page is unlisted, marked noindex/nofollow,
and excluded from the sitemap. Folder URLs also survive the S3 fallback.

The receipt stores only name, requested slot and campaign labels in sessionStorage,
expires after 24 hours, and emits `lead_confirmed` once per stored submission.
`generate_lead` remains the accepted-form event. **Configure only one of these as
the Google Ads conversion** to avoid counting the same enquiry twice. Direct visits
and reloads do not emit `lead_confirmed`. If sessionStorage is blocked, the page
shows a generic scheduling invitation and does not claim a tracked conversion.
Neither contact details nor requested times enter the receipt URL or dataLayer.

The booking button uses `VITE_BOOKING_URL`, falling back to the existing Cal.com
link in `src/data/site.js`. This is a scheduling handoff: a requested slot is not
a calendar booking. Switching to Calendly needs the team's real event URL and
connected host calendar. Automatic booking from form preferences requires a
server-side availability/booking integration with that account; it is not active.

WhatsApp consent is optional and unchecked by default, and is passed to the lead
endpoint with the phone and requested slot. The WhatsApp chat button opens a
visitor-initiated conversation. Automatic confirmations/reminders are implemented
in `backend/` (see docs/MARKETING_SYSTEM.md) and go live once it is deployed and
the Gupshup templates are approved. Activation requires the chosen WhatsApp Business provider, approved
message templates, and server-side credentials. Keep provider tokens out of Vite
variables (those are public). Send meeting times only after a confirmed booking;
use verified provider booking/cancellation webhooks to schedule/cancel reminders,
and skip recipients who have not opted in. Configure and test delivery in the
backend/provider before promising messages to visitors.

Shiwang's mailbox issue needs the exact address, mail provider and failure symptom;
this static frontend repository cannot repair mailbox provisioning or delivery.
