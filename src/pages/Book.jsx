import PageHeader from '../components/ui/PageHeader'
import LeadForm from '../components/forms/LeadForm'
import CalEmbed, { calLinkFrom } from '../components/forms/CalEmbed'
import { Reveal, Eyebrow } from '../components/ui/Primitives'
import { Seo } from '../lib/seo'
import { useEffect, useMemo } from 'react'
import { site } from '../data/site'
import { calendlyUrl, listenForCalendly } from '../lib/booking'

const agenda = [
  { t: 'The workflow', d: 'What you want the system to do, and who needs it.' },
  { t: 'The data path', d: 'What it touches, how sensitive it is, and where it is allowed to be processed.' },
  { t: 'The blockers', d: 'What is actually stopping approval — and who has to sign it off.' },
  { t: 'The architecture', d: 'The least expensive boundary that clears the blockers, with a rough shape and timeline.' },
]

/* Cal.com and Calendly both accept an `embed` flag that strips their own site
   chrome so the scheduler sits inside our page rather than looking like a
   second website. Built with URL so a link that already carries query params
   (a Cal.com team link, say) is not corrupted. */
function embedUrl(raw) {
  try {
    const u = new URL(raw)
    if (u.hostname.includes('calendly.com')) {
      u.searchParams.set('hide_gdpr_banner', '1')
      u.searchParams.set('background_color', 'ffffff')
      u.searchParams.set('primary_color', '1b3be8')
    } else {
      u.searchParams.set('embed', 'true')
      if (!u.searchParams.has('layout')) u.searchParams.set('layout', 'month_view')
      u.searchParams.set('theme', 'light')
    }
    return u.toString()
  } catch {
    return raw
  }
}

export default function Book() {
  const hasScheduler = Boolean(site.bookingUrl)
  const calLink = calLinkFrom(site.bookingUrl)
  const isCalendly = /calendly\.com/.test(site.bookingUrl || '')
  useEffect(() => (isCalendly ? listenForCalendly() : undefined), [isCalendly])
  const iframeSrc = useMemo(() => {
    if (!hasScheduler || calLink) return ''
    if (!isCalendly || typeof window === 'undefined') return embedUrl(site.bookingUrl)
    try { return embedUrl(calendlyUrl(site.bookingUrl)) } catch { return embedUrl(site.bookingUrl) }
  }, [hasScheduler, calLink, isCalendly])

  return (
    <>
      <Seo />
      <PageHeader
        eyebrow="Book a session"
        title={<>Thirty minutes on one <span className="em-serif text-ink-40">blocked workflow.</span></>}
        sub="A working session with an engineer, not a sales call. You leave with a view on the architecture and the approval path, whether or not you work with us."
      />

      <section className="bg-white">
        <div className="wrap py-16 md:py-24">
          <div className="grid gap-12 lg:grid-cols-[1.25fr_.75fr] lg:gap-16">
            <Reveal>
              {hasScheduler ? (
                calLink ? (
                  <CalEmbed calLink={calLink} />
                ) : (
                  /* A non-Cal.com scheduler (Calendly etc.) still embeds fine
                     as a plain iframe — only Cal.com needs its own script. */
                  <div>
                    <div className="overflow-hidden rounded-2xl border border-ink/[.09] bg-white">
                      <iframe
                        title="Book a session with iNikola"
                        src={iframeSrc || embedUrl(site.bookingUrl)}
                        className="h-[1180px] w-full sm:h-[900px]"
                        style={{ border: 0 }}
                        allow="camera; microphone; fullscreen; clipboard-write"
                      />
                    </div>
                    <p className="mt-4 text-[13.5px] leading-relaxed text-ink-60">
                      Pick a slot and the calendar invite plus the video link reach
                      your inbox straight away.
                    </p>
                  </div>
                )
              ) : (
                <LeadForm
                  source="demo-request"
                  variant="full"
                  heading="Request a session"
                  note="Send this and we will come back with two or three times within one working day. Tell us the workflow you have in mind — it makes the session far more useful."
                  submitLabel="Request a time"
                />
              )}
            </Reveal>

            <div className="space-y-8">
              <Reveal delay={0.08}>
                <div className="rounded-2xl border border-ink/[.09] bg-canvas p-7">
                  <Eyebrow>What we cover</Eyebrow>
                  <ol className="mt-6 space-y-5">
                    {agenda.map((a, i) => (
                      <li key={a.t} className="flex gap-4">
                        <span className="mt-0.5 font-mono text-2xs tracking-[.14em] text-cobalt">0{i + 1}</span>
                        <div>
                          <div className="text-[14.5px] font-medium tracking-[-.01em] text-ink">{a.t}</div>
                          <p className="mt-1 text-[13px] leading-relaxed text-ink-60">{a.d}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </Reveal>

              <Reveal delay={0.12}>
                <div className="rounded-2xl border border-ink/[.09] p-7">
                  <Eyebrow>What it is not</Eyebrow>
                  <ul className="mt-5 space-y-3 text-[14px] leading-relaxed text-ink-60">
                    <li>A capability deck.</li>
                    <li>A pitch for a platform you did not ask about.</li>
                    <li>An hour of discovery questions with nothing given back.</li>
                  </ul>
                  <p className="mt-5 border-t border-ink/[.07] pt-5 text-[13.5px] leading-relaxed text-ink-40">
                    If the honest answer is that your existing setup already covers
                    it, that is what you will hear.
                  </p>
                </div>
              </Reveal>

              <Reveal delay={0.16}>
                <a
                  href={`mailto:${site.email}`}
                  className="block rounded-2xl border border-ink/[.09] bg-ink p-7 text-white transition-colors hover:bg-[#16181c]"
                >
                  <Eyebrow className="!text-white/50">Rather just email?</Eyebrow>
                  <div className="mt-4 text-[16px] font-medium">{site.email}</div>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-white/50">
                    Straight to the team. Replied within a working day.
                  </p>
                </a>
              </Reveal>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
