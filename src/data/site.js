/* ↓ Live scheduling. Cal.com is connected to Aman's Google Calendar, so a
   visitor picking a slot gets the calendar invite and the video link issued by
   Cal.com immediately — no manual confirmation step on our side.
   Change this one line to move the booking elsewhere. */
const BOOKING_URL = 'https://cal.com/amaninikola/30min'

/* ↓ WhatsApp chat number for "message us" links (digits, country code first).
   Stays on the number that is answered from a phone today. Switch it to the
   business API number 917075730094 (via VITE_WHATSAPP_NUMBER) only once
   inbound chats are confirmed to arrive in Gupshup Agent Assist and someone
   is watching that inbox — otherwise visitors message into a void. */
const WHATSAPP_NUMBER = import.meta.env?.VITE_WHATSAPP_NUMBER || '919305009726'
const WHATSAPP_TEXT = 'Hi iNikola, I would like to discuss an AI project.'
const pretty = (d) => (d.startsWith('91') && d.length === 12 ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : `+${d}`)

export const site = {
  name: 'iNikola',
  legalName: 'Inikola (OPC) Private Limited',
  domain: 'https://inikola.com',
  tagline: 'Secure Enterprise AI',
  promise: 'From a blocked AI use-case to security-approved production.',
  description:
    'iNikola is an Enterprise AI Engineering and Secure AI Enablement company. We design, build, secure and operate production AI systems — RAG, agents and automation — inside your approved data boundary.',
  email: 'contact@inikola.com',
  phone: pretty(WHATSAPP_NUMBER),
  whatsapp: `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_TEXT)}`,
  location: 'Hyderabad, Telangana, India',
  maps: 'https://maps.app.goo.gl/joPCHKuJnSJF9kez7',
  linkedin: 'https://www.linkedin.com/company/inikola',
  founded: '2024',
  /* Booking.
     Paste your Cal.com or Calendly event link here — that is all that is
     needed. /book then embeds the live scheduler, the visitor picks a slot,
     and Cal/Calendly issues the Google Meet link and the calendar invite to
     both sides (connect your Google Calendar once, inside their dashboard).
     Every "Book a demo" CTA on the site already points at /book.

     Examples:
       https://cal.com/inikola/30min
       https://calendly.com/inikola/30min

     VITE_BOOKING_URL still overrides this, so staging and production can
     differ without a code change. Leave both blank and /book falls back to
     the request form, which also works. */
  bookingUrl: import.meta.env?.VITE_BOOKING_URL || BOOKING_URL,
  brochure: '/brochures/iNikola_Enterprise_AI_Brochure.pdf',

  /* Statutory identifiers shown in the footer and on /security.
     Each renders ONLY when non-empty, so the footer never displays an empty
     label. Paste the real values here — they are standard trust signals in
     Indian B2B and conspicuous by their absence on a governance vendor. */
  legal: {
    cin: '',
    gst: '',
    registeredAddress: '',
  },

  /* Our own compliance posture, surfaced on /security.
     IMPORTANT: `certified` must stay false until a certificate is actually in
     hand. Publishing an unheld certification is the one claim on this site
     that a security questionnaire will catch, and it ends the deal when it
     does. To publish a real one, set certified: true and fill every field —
     a CISO checks the standard, the issuing body and the certificate number. */
  compliance: {
    certified: false,
    standard: '',        // e.g. 'ISO/IEC 27001:2022'
    body: '',            // issuing / certification body
    certNumber: '',
    issued: '',
    expires: '',
    scope: '',
    // Shown when certified is false.
    inProgress: 'ISO/IEC 27001 readiness is underway.',
    roadmapNote:
      'We do not hold a published certificate today. The controls described on this page are the ones we operate now, and we will name the standard, issuing body and certificate number here the moment one is issued rather than before.',
  },

  features: {
    // Flip to true once real, written-approval client quotes exist.
    // See src/data/testimonials.js — nothing here is invented as a real quote.
    testimonials: false,
  },
}

export const nav = [
  { label: 'Solutions', to: '/solutions' },
  { label: 'Products', to: '/products' },
  { label: 'R&D', to: '/rnd' },
  { label: 'Portfolio', to: '/portfolio' },
  { label: 'Security', to: '/security' },
  { label: 'Team', to: '/team' },
  { label: 'FAQ', to: '/faq' },
]

export const footerNav = [
  {
    title: 'Solutions',
    links: [
      { label: 'AI Strategy & Readiness', to: '/solutions/ai-strategy-readiness' },
      { label: 'Enterprise AI Engineering', to: '/solutions/enterprise-ai-engineering' },
      { label: 'Agentic AI & Automation', to: '/solutions/agentic-ai-automation' },
      { label: 'Private & Secure AI', to: '/solutions/private-secure-ai' },
      { label: 'Knowledge & RAG Systems', to: '/solutions/knowledge-rag' },
      { label: 'Managed AI Operations', to: '/solutions/managed-ai-operations' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', to: '/about' },
      { label: 'Security', to: '/security' },
      { label: 'Team', to: '/team' },
      { label: 'Portfolio', to: '/portfolio' },
      { label: 'Careers', to: '/careers' },
      { label: 'Contact', to: '/contact' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Products', to: '/products' },
      { label: 'R&D Lab', to: '/rnd' },
      { label: 'Insights', to: '/insights' },
      { label: 'FAQ', to: '/faq' },
      { label: 'Book a Demo', to: '/book' },
    ],
  },
]

export const stats = [
  { value: '8', label: 'Service pillars, strategy through managed operations' },
  { value: '4', label: 'Weeks from kickoff to a security-reviewed pilot' },
  { value: '5', label: 'Deployment modes — API, VPC, private cloud, on-prem, air-gapped' },
  { value: '0', label: 'Model lock-in. The routing layer is yours to change' },
]
