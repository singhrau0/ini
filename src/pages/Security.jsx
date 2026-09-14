import { Link } from 'react-router-dom'
import PageHeader from '../components/ui/PageHeader'
import CTA from '../components/ui/CTA'
import { Reveal, SectionHead, Eyebrow, Tag, Button, Arrow } from '../components/ui/Primitives'
import BoundaryDiagram from '../components/security/BoundaryDiagram'
import PermissionGraphic from '../components/security/PermissionGraphic'
import { Seo } from '../lib/seo'
import { site } from '../data/site'
import { deployments } from '../data/solutions'
import {
  dataFlow,
  controlDomains,
  websiteSubprocessors,
  commitments,
  securityFaq,
} from '../data/security'

/* ------------------------------------------------------- Data-flow diagram */

/** The path one question takes, drawn rather than described. */
function FlowDiagram() {
  return (
    <div className="relative">
      {/* Continuous rail behind the step markers */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-[27px] top-6 bottom-6 w-px bg-gradient-to-b from-cobalt/50 via-cobalt/25 to-transparent lg:left-0 lg:right-0 lg:top-[27px] lg:bottom-auto lg:h-px lg:w-auto lg:bg-gradient-to-r"
      />

      <ol className="relative grid gap-8 lg:grid-cols-6 lg:gap-4">
        {dataFlow.map((s, i) => (
          <Reveal key={s.step} delay={i * 0.06}>
            <li className="group relative flex gap-5 lg:flex-col lg:gap-0">
              {/* Marker */}
              <div className="relative z-10 shrink-0">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-ink/[.12] bg-white font-mono text-[12px] tracking-[.1em] text-cobalt shadow-[0_2px_10px_-4px_rgba(11,12,14,.18)] transition-all duration-300 group-hover:border-cobalt/40 group-hover:shadow-[0_4px_18px_-6px_rgba(27,59,232,.45)]">
                  {s.step}
                </span>
              </div>

              <div className="lg:mt-7 lg:pr-4">
                <h3 className="font-display text-[17px] font-medium tracking-tighter2 text-ink">
                  {s.title}
                </h3>
                <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-60">{s.body}</p>
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {s.controls.map((c) => (
                    <li
                      key={c}
                      className="rounded-md border border-ink/[.08] bg-canvas px-2 py-1 font-mono text-[10px] uppercase tracking-[.1em] text-ink-60"
                    >
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          </Reveal>
        ))}
      </ol>
    </div>
  )
}

/* ---------------------------------------------------- Compliance posture */

function CompliancePosture() {
  const c = site.compliance

  return (
    <div className="rounded-2xl border border-ink/[.09] bg-white p-8 md:p-10">
      <div className="flex flex-wrap items-center gap-3">
        <Eyebrow>Our own posture</Eyebrow>
        {c.certified ? (
          <Tag tone="live">Certified</Tag>
        ) : (
          <Tag tone="dev">In progress</Tag>
        )}
      </div>

      <h3 className="display mt-6 text-[clamp(1.5rem,1.6vw+1.1rem,2rem)]">
        {c.certified ? (
          <>We hold {c.standard}.</>
        ) : (
          <>
            Are we certified? <span className="em-serif text-ink-40">Not yet.</span>
          </>
        )}
      </h3>

      {c.certified ? (
        <>
          <dl className="mt-8 grid gap-px overflow-hidden rounded-xl border border-ink/[.09] bg-ink/[.09] sm:grid-cols-2">
            {[
              ['Standard', c.standard],
              ['Issuing body', c.body],
              ['Certificate number', c.certNumber],
              ['Issued', c.issued],
              ['Valid until', c.expires],
              ['Scope', c.scope],
            ]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="bg-white p-5">
                  <dt className="font-mono text-2xs uppercase tracking-[.12em] text-ink-40">{k}</dt>
                  <dd className="mt-2 text-[14.5px] text-ink">{v}</dd>
                </div>
              ))}
          </dl>
          <p className="mt-6 text-[14px] leading-relaxed text-ink-60">
            Ask us for the certificate and we will send it. We will also complete
            your own security questionnaire rather than deferring it to a call.
          </p>
        </>
      ) : (
        <>
          <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-ink-80">{c.roadmapNote}</p>
          {c.inProgress && (
            <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-ink-60">{c.inProgress}</p>
          )}
          <p className="mt-6 max-w-2xl border-t border-ink/[.07] pt-6 text-[14px] leading-relaxed text-ink-60">
            We would rather tell you this directly than have you discover it in a
            questionnaire. The controls below are the ones we operate today, and
            they are the ones we will be audited against.
          </p>
        </>
      )}

      <div className="mt-8 flex flex-wrap gap-3">
        <Button href={`mailto:${site.email}?subject=${encodeURIComponent('Security questionnaire / DPA request')}`} variant="outline" size="sm">
          Request our DPA <Arrow />
        </Button>
        <Button to="/book" variant="outline" size="sm">
          Talk to an engineer
        </Button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Page */

export default function Security() {
  return (
    <>
      <Seo />
      <PageHeader
        eyebrow="Security & governance"
        title={
          <>
            How we secure <span className="em-serif text-ink-40">this.</span>
          </>
        }
        sub="The data path, the controls, the subprocessors and our own compliance posture — in one place, so your security team can assess us before the first call rather than after the third."
        trail={[{ name: 'Home', path: '/' }, { name: 'Security', path: '/security' }]}
        aside={
          <div className="rounded-xl border border-ink/[.09] bg-white/70 p-5 backdrop-blur">
            <div className="font-mono text-2xs uppercase tracking-[.12em] text-ink-40">
              For security reviewers
            </div>
            <p className="mt-3 text-[13.5px] leading-relaxed text-ink-60">
              Need a completed questionnaire or a DPA? Email{' '}
              <a href={`mailto:${site.email}`} className="text-cobalt link-underline">
                {site.email}
              </a>{' '}
              and we will return it filled in.
            </p>
          </div>
        }
      />

      {/* ---------------------------------------------------- Data flow */}
      <section className="relative bg-white">
        <div className="wrap py-20 md:py-28">
          <Reveal>
            <SectionHead
              eyebrow="Data flow"
              title={
                <>
                  What happens to <span className="em-serif text-ink-40">one question.</span>
                </>
              }
              sub="Every system we deliver follows this path. What changes between deployments is where step 04 executes — not whether the other five exist."
            />
          </Reveal>

          <Reveal delay={0.05}>
            <BoundaryDiagram className="mt-14" />
          </Reveal>

          <div className="mt-20">
            <FlowDiagram />
          </div>

          <Reveal delay={0.05}>
            <div className="mt-24 border-t border-ink/[.09] pt-16">
              <SectionHead
                eyebrow="Step 03, in detail"
                title={<>The same question, <span className="em-serif text-ink-40">a different answer.</span></>}
                sub="Permission-aware retrieval is the control most demos skip. It is the one your security team will press hardest on."
              />
              <PermissionGraphic className="mt-12" />
            </div>
          </Reveal>
        </div>
      </section>

      {/* -------------------------------------------- Where inference runs */}
      <section className="relative bg-ink text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[.06]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.6) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.6) 1px,transparent 1px)',
            backgroundSize: '80px 80px',
          }}
        />
        <div className="pointer-events-none absolute left-[-10%] bottom-[-30%] h-[460px] w-[460px] rounded-full bg-cobalt/25 blur-[130px]" />

        <div className="wrap relative py-20 md:py-28">
          <Reveal>
            <SectionHead
              tone="dark"
              eyebrow="Boundary"
              title={
                <>
                  Private means <span className="em-serif text-white/55">the boundary your policy already allows.</span>
                </>
              }
              sub="Not automatically on-premise. We pick the least expensive boundary that satisfies your policy for that data class — and say so when a cheaper one would pass review."
            />
          </Reveal>

          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 md:grid-cols-5">
            {deployments.map((d, i) => (
              <Reveal key={d.name} delay={i * 0.06} className="bg-ink">
                <div className="group h-full p-6 transition-colors duration-300 hover:bg-white/[.04]">
                  <span className="font-mono text-2xs tracking-[.14em] text-cobalt-400">
                    0{i + 1}
                  </span>
                  <h3 className="mt-4 font-display text-[16px] font-medium leading-snug tracking-tighter2 text-white">
                    {d.name}
                  </h3>
                  <p className="mt-3 text-[13px] leading-relaxed text-white/50">{d.fit}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- Controls */}
      <section className="relative bg-canvas">
        <div className="wrap py-20 md:py-28">
          <Reveal>
            <SectionHead
              eyebrow="Controls"
              title={
                <>
                  What we build in, <span className="em-serif text-ink-40">every time.</span>
                </>
              }
              sub="These are design requirements on every engagement, not a premium tier."
            />
          </Reveal>

          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] md:grid-cols-2">
            {controlDomains.map((d, i) => (
              <Reveal key={d.domain} delay={i * 0.06} className="bg-white">
                <div className="h-full p-8">
                  <h3 className="font-display text-[18px] font-medium tracking-tighter2 text-ink">
                    {d.domain}
                  </h3>
                  <ul className="mt-6 space-y-3.5">
                    {d.items.map((item) => (
                      <li key={item} className="flex gap-3 text-[14px] leading-relaxed text-ink-60">
                        <svg viewBox="0 0 16 16" className="mt-[5px] h-3.5 w-3.5 shrink-0 text-cobalt" fill="none" aria-hidden>
                          <path d="M3 8.5l3.2 3.2L13 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* --------------------------------------------- Compliance posture */}
      <section className="relative bg-white">
        <div className="wrap py-20 md:py-28">
          <div className="grid gap-10 lg:grid-cols-[1.15fr_.85fr] lg:gap-14">
            <Reveal>
              <CompliancePosture />
            </Reveal>

            <Reveal delay={0.08}>
              <div className="h-full rounded-2xl border border-ink/[.09] bg-canvas p-8 md:p-10">
                <Eyebrow>Commitments</Eyebrow>
                <ul className="mt-8 space-y-7">
                  {commitments.map((c) => (
                    <li key={c.t}>
                      <div className="text-[15px] font-medium tracking-[-.015em] text-ink">{c.t}</div>
                      <p className="mt-2 text-[13.5px] leading-relaxed text-ink-60">{c.d}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------- Subprocessors */}
      <section className="relative bg-canvas">
        <div className="wrap py-20 md:py-28">
          <Reveal>
            <SectionHead
              eyebrow="Subprocessors"
              title={
                <>
                  Who else touches <span className="em-serif text-ink-40">the data.</span>
                </>
              }
              sub="This table covers this website. Engagement subprocessors are defined in the contract — and in most deployments we operate inside your infrastructure, which introduces none at all."
            />
          </Reveal>

          <Reveal delay={0.06}>
            <div className="mt-14 overflow-x-auto rounded-2xl border border-ink/[.09] bg-white">
              <table className="w-full min-w-[42rem] border-collapse text-left">
                <thead>
                  <tr className="border-b border-ink/[.09]">
                    {['Subprocessor', 'Purpose', 'Data involved', 'Region'].map((h) => (
                      <th key={h} className="px-6 py-4 font-mono text-2xs uppercase tracking-[.12em] text-ink-40">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {websiteSubprocessors.map((s) => (
                    <tr key={s.name} className="border-b border-ink/[.06] last:border-0 transition-colors hover:bg-canvas">
                      <td className="px-6 py-5 text-[14.5px] font-medium tracking-[-.01em] text-ink">{s.name}</td>
                      <td className="px-6 py-5 text-[13.5px] leading-relaxed text-ink-60">{s.purpose}</td>
                      <td className="px-6 py-5 text-[13.5px] leading-relaxed text-ink-60">{s.data}</td>
                      <td className="px-6 py-5 text-[13.5px] text-ink-60">{s.region}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <p className="mt-6 text-[13.5px] leading-relaxed text-ink-40">
              See the{' '}
              <Link to="/privacy" className="text-cobalt link-underline">privacy policy</Link>{' '}
              for what we collect through this site and how long we keep it.
            </p>
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------------------- FAQ */}
      <section className="relative bg-white">
        <div className="wrap py-20 md:py-28">
          <Reveal>
            <SectionHead
              eyebrow="Questionnaire, answered early"
              title={
                <>
                  The questions your security team <span className="em-serif text-ink-40">will ask.</span>
                </>
              }
            />
          </Reveal>

          <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] md:grid-cols-2">
            {securityFaq.map((f, i) => (
              <Reveal key={f.q} delay={i * 0.05} className="bg-white">
                <div className="h-full p-8">
                  <h3 className="font-display text-[16.5px] font-medium leading-snug tracking-tighter2 text-ink">
                    {f.q}
                  </h3>
                  <p className="mt-4 text-[14px] leading-relaxed text-ink-60">{f.a}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <CTA
        eyebrow="Security review"
        title={
          <>
            Send us your questionnaire{' '}
            <span className="em-serif text-white/70">before the first call.</span>
          </>
        }
        body="We will return it completed. If there is a control you need that we do not have, you will hear that too — it is cheaper for both of us than finding out in week six."
        primary={{ label: 'Book an architecture review', to: '/book' }}
        secondary={{ label: 'Send us the details', to: '/contact' }}
      />
    </>
  )
}
