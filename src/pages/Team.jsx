import { useState } from 'react'
import PageHeader from '../components/ui/PageHeader'
import { Reveal, Eyebrow, Button, Arrow } from '../components/ui/Primitives'
import CTA from '../components/ui/CTA'
import { Seo, breadcrumbLd } from '../lib/seo'
import { site } from '../data/site'
import { leadership, team, values, capabilities } from '../data/team'

const initials = (name) =>
  name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

function Avatar({ member }) {
  const [failed, setFailed] = useState(false)
  const show = member.image && !failed
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-ink-5">
      {show ? (
        <img
          src={member.image}
          alt={member.name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-center grayscale transition-all duration-700 group-hover:scale-[1.03] group-hover:grayscale-0"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-ink-5 to-ink-10">
          <span className="display text-3xl text-ink-40">{initials(member.name)}</span>
        </div>
      )}
    </div>
  )
}

export default function Team() {
  /* Leadership gets its own spotlight above, so keep them out of the grid. */
  const leadNames = new Set(leadership.map((l) => l.name))
  const rest = team.filter((m) => !leadNames.has(m.name))

  return (
    <>
      <Seo jsonLd={breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Team', path: '/team' }])} />
      <PageHeader
        eyebrow="Team"
        title={<>The people who <span className="em-serif text-ink-40">actually build it.</span></>}
        sub="AI, platform, security and edge engineers. Engagement teams are formed around the architecture a project needs, not around whoever is on the bench."
      />

      {/* Named leadership — real face, real profile link. A governance pitch
          from an anonymous-feeling site is a contradiction. */}
      <section className="bg-white">
        <div className="wrap py-20 md:py-24">
          <Reveal>
            <Eyebrow>Leadership</Eyebrow>
          </Reveal>

          <div className="mt-10 space-y-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09]">
            {leadership.map((m) => (
              <Reveal key={m.name}>
                <div className="grid gap-8 bg-white p-8 md:grid-cols-[minmax(0,15rem)_1fr] md:gap-12 md:p-10">
                  <div className="group max-w-[15rem]">
                    <Avatar member={m} />
                  </div>

                  <div className="flex flex-col justify-center">
                    <h2 className="display text-[clamp(1.6rem,2.2vw+.9rem,2.25rem)]">{m.name}</h2>
                    <p className="mt-2 text-[15px] font-medium text-cobalt">{m.role}</p>
                    <p className="mt-1 text-[14px] text-ink-40">{m.focus}</p>
                    {m.bio && (
                      <p className="mt-6 max-w-xl text-[15.5px] leading-relaxed text-ink-60">{m.bio}</p>
                    )}

                    <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-3">
                      {m.linkedin && (
                        <a
                          href={m.linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 font-mono text-2xs uppercase tracking-[.12em] text-ink-60 transition-colors hover:text-cobalt"
                        >
                          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="h-3.5 w-3.5">
                            <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm7 0h3.8v1.7h.05c.53-.95 1.83-1.95 3.77-1.95 4.03 0 4.78 2.5 4.78 5.76V21h-4v-5.6c0-1.34-.03-3.06-1.9-3.06-1.9 0-2.2 1.46-2.2 2.96V21h-4V9Z" />
                          </svg>
                          LinkedIn
                        </a>
                      )}
                      <a
                        href={`mailto:${site.email}`}
                        className="inline-flex items-center gap-2 font-mono text-2xs uppercase tracking-[.12em] text-ink-60 transition-colors hover:text-cobalt"
                      >
                        {site.email} <Arrow className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="wrap pb-20 md:pb-24">
          <Reveal>
            <Eyebrow>The team</Eyebrow>
          </Reveal>
          <div className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {rest.map((m, i) => (
              <Reveal key={m.name} delay={(i % 4) * 0.05}>
                <div className="group">
                  <Avatar member={m} />
                  <h3 className="mt-5 font-display text-[17px] font-medium tracking-tighter2">{m.name}</h3>
                  <p className="mt-1 text-[13.5px] text-cobalt">{m.role}</p>
                  <p className="mt-2 text-[13px] leading-relaxed text-ink-60">{m.focus}</p>
                  {m.linkedin && (
                    <a
                      href={m.linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 font-mono text-2xs uppercase tracking-[.12em] text-ink-40 transition-colors hover:text-ink"
                    >
                      LinkedIn <Arrow className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-canvas">
        <div className="wrap py-20 md:py-24">
          <div className="grid gap-14 lg:grid-cols-[.8fr_1.2fr] lg:gap-20">
            <Reveal>
              <Eyebrow>How we work</Eyebrow>
              <h2 className="display mt-5 text-[clamp(1.8rem,3vw+.8rem,2.8rem)]">
                Four things we <span className="em-serif text-ink-40">do not compromise on.</span>
              </h2>
            </Reveal>
            <div className="divide-y divide-ink/[.09] border-y border-ink/[.09]">
              {values.map((v, i) => (
                <Reveal key={v.title} delay={i * 0.05}>
                  <div className="py-7">
                    <h3 className="font-display text-[18px] font-medium tracking-tighter2">{v.title}</h3>
                    <p className="mt-3 text-[15px] leading-relaxed text-ink-60">{v.body}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="wrap py-20 md:py-24">
          <Reveal>
            <Eyebrow>Capabilities in-house</Eyebrow>
            <h2 className="display mt-5 max-w-2xl text-[clamp(1.8rem,3vw+.8rem,2.8rem)]">
              What the team actually works with.
            </h2>
          </Reveal>
          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(capabilities).map(([group, items], i) => (
              <Reveal key={group} delay={(i % 4) * 0.05} className="bg-white">
                <div className="h-full p-6">
                  <div className="font-mono text-2xs uppercase tracking-[.12em] text-cobalt">{group}</div>
                  <ul className="mt-4 space-y-2">
                    {items.map((it) => (
                      <li key={it} className="text-[13.5px] text-ink-60">{it}</li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={0.1}>
            <div className="mt-12">
              <Button to="/careers" variant="outline">
                We are hiring <Arrow />
              </Button>
            </div>
          </Reveal>
        </div>
      </section>

      <CTA />
    </>
  )
}
