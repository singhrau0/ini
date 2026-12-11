import { useEffect, useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button, Arrow, Eyebrow } from '../components/ui/Primitives'
import { Seo } from '../lib/seo'
import { site } from '../data/site'
import { track } from '../lib/analytics'
import { lastContact } from '../lib/leads'

/* Shown after a main-site form is ACCEPTED by the lead endpoint.
   Unlisted, noindex. The reference comes from the URL (not personal data);
   the first name and WhatsApp choice come from this browser's session only. */
export default function ThankYou() {
  const { search } = useLocation()
  const ref = useMemo(() => {
    const r = new URLSearchParams(search).get('ref') || ''
    return /^INK-[A-Z0-9]{6}$/.test(r) ? r : ''
  }, [search])
  const contact = (typeof window !== 'undefined' && lastContact()) || {}
  const first = String(contact.name || '').trim().split(/\s+/)[0]
  const wa = Boolean(contact.whatsapp)

  useEffect(() => {
    // One view event per reference; reloads and direct visits do not repeat it.
    const key = `inikola.ty.${ref || 'none'}`
    try {
      if (!ref || sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch { /* storage blocked */ }
    track('lead_thankyou_view', { has_whatsapp_opt_in: wa ? 'yes' : 'no' })
  }, [ref, wa])

  const steps = [
    {
      t: wa ? 'Confirmation by email and WhatsApp' : 'A confirmation email is on its way',
      d: (contact.email ? `Check ${contact.email} for a note with your reference number` : 'You will get an email with your reference number')
        + (wa ? ', and a WhatsApp message from iNikola. Reply STOP on WhatsApp at any time to stop updates.' : '. It can take a minute or two to arrive.'),
    },
    { t: 'An engineer reads it', d: 'Not a sales queue. Someone who builds these systems reads your brief and replies within one working day — usually with a question or two.' },
    { t: 'We meet if it is useful', d: 'Thirty minutes on the workflow, the data path and what is blocking approval. You leave with a view on the architecture either way.' },
  ]

  return (
    <>
      <Seo title="Thank you — iNikola" description="Your enquiry has reached the iNikola team." noindex />
      <section className="bg-canvas pt-[var(--nav-h)]">
        <div className="wrap py-20 md:py-28">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-signal/10">
            <svg viewBox="0 0 20 20" fill="none" className="h-6 w-6 text-signal" aria-hidden>
              <path d="M4 10.5 8 14.5 16 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h1 className="display mt-8 max-w-[18ch] text-[clamp(2.2rem,5vw,4rem)]">
            {first ? `Thank you, ${first}.` : 'Thank you.'} <span className="em-serif text-ink-40">It has reached us.</span>
          </h1>
          {ref && (
            <p className="mt-6 font-mono text-2xs uppercase tracking-[.14em] text-ink-60">
              Your reference · <span className="text-ink">{ref}</span>
            </p>
          )}

          <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.t} className="bg-white p-7">
                <span className="font-mono text-2xs tracking-[.14em] text-cobalt">0{i + 1}</span>
                <div className="mt-3 text-[16px] font-medium tracking-[-.01em] text-ink">{s.t}</div>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-60">{s.d}</p>
              </li>
            ))}
          </ol>

          <div className="mt-12 grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
            <div className="rounded-2xl border border-ink/[.09] bg-ink p-8 text-white">
              <Eyebrow className="!text-white/50">Skip the wait</Eyebrow>
              <h2 className="mt-4 font-display text-[22px] font-medium tracking-tighter2">Pick a 30-minute slot now</h2>
              <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-white/60">
                Your details carry over to the scheduler, and the calendar invite with the video link arrives straight away.
              </p>
              <Button to="/book" variant="light" size="sm" className="mt-6">Book the session <Arrow /></Button>
            </div>
            <div className="rounded-2xl border border-ink/[.09] bg-white p-8">
              <Eyebrow>Meanwhile</Eyebrow>
              <ul className="mt-5 space-y-4 text-[14.5px]">
                <li><a href={site.brochure} className="link-underline text-ink" data-placement="thank-you">Download the company brochure</a></li>
                <li><a href={site.whatsapp} target="_blank" rel="noopener noreferrer" className="link-underline text-ink" data-placement="thank-you">Message us on WhatsApp</a></li>
                <li><Link to="/security" className="link-underline text-ink">How we handle security and data</Link></li>
                <li><Link to="/insights" className="link-underline text-ink">Read our engineering notes</Link></li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
