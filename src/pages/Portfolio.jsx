import { Link } from 'react-router-dom'
import PageHeader from '../components/ui/PageHeader'
import { Reveal, Arrow, Tag, Button } from '../components/ui/Primitives'
import CTA from '../components/ui/CTA'
import { Seo, breadcrumbLd } from '../lib/seo'
import { portfolio } from '../data/portfolio'

export default function Portfolio() {
  const clients = portfolio.filter((p) => p.kind === 'client')
  const shipped = portfolio.filter((p) => p.kind === 'shipped')
  const blueprints = portfolio.filter((p) => p.kind === 'blueprint')

  const kindLabel = { client: 'Client engagement', shipped: 'Shipped', blueprint: 'Reference architecture' }
  const kindTone = { client: 'live', shipped: 'live', blueprint: 'accent' }

  const Card = ({ p, i }) => (
    <Reveal delay={(i % 2) * 0.07} className="bg-white">
      <Link to={`/portfolio/${p.slug}`} className="group flex h-full flex-col p-8 transition-colors duration-300 hover:bg-canvas">
        <div className="flex flex-wrap items-center gap-2.5">
          <Tag tone={kindTone[p.kind]}>{kindLabel[p.kind]}</Tag>
          <Tag>{p.tag}</Tag>
        </div>
        <h3 className="mt-6 font-display text-[24px] font-medium leading-[1.15] tracking-tighter2">{p.title}</h3>
        <p className="mt-2.5 text-[14px] text-ink-40">{p.subtitle}</p>
        <p className="mt-5 text-[15px] leading-relaxed text-ink-60">{p.challenge}</p>
        <span className="mt-auto inline-flex items-center gap-1.5 pt-8 font-mono text-2xs uppercase tracking-[.12em] text-ink-40 transition-colors group-hover:text-cobalt">
          How it is built <Arrow className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-1" />
        </span>
      </Link>
    </Reveal>
  )

  return (
    <>
      <Seo jsonLd={breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Portfolio', path: '/portfolio' }])} />
      <PageHeader
        eyebrow="Portfolio"
        title={<>What we build, <span className="em-serif text-ink-40">and how.</span></>}
        sub="Platforms we have shipped and run ourselves, plus the reference architectures we deliver into client environments. Client-specific references are shared on request."
      />

      {clients.length > 0 && (
        <section className="relative overflow-hidden bg-ink text-white">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[.06]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,.6) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.6) 1px,transparent 1px)',
              backgroundSize: '80px 80px',
            }}
          />
          <div className="pointer-events-none absolute right-[-12%] top-[-35%] h-[520px] w-[520px] rounded-full bg-cobalt/25 blur-[140px]" />

          <div className="wrap relative py-20 md:py-24">
            <div className="eyebrow flex items-center gap-2.5 !text-white/50">
              <span className="inline-block h-[5px] w-[5px] rounded-full bg-cobalt-400" />
              Client engagements
            </div>
            <h2 className="display mt-4 text-[clamp(1.6rem,2.4vw+.8rem,2.4rem)] text-white">
              Delivered for clients
            </h2>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-white/55">
              Real engagements, anonymised to sector where we do not hold written
              permission to name the client. Named references are available on request.
            </p>

            <div className="mt-12 space-y-6">
              {clients.map((p, i) => (
                <Reveal key={p.slug} delay={i * 0.07}>
                  <Link
                    to={`/portfolio/${p.slug}`}
                    className="group block rounded-2xl border border-white/12 bg-white/[.03] p-8 transition-all duration-300 hover:border-white/25 hover:bg-white/[.06] md:p-10"
                  >
                    <div className="grid gap-10 lg:grid-cols-[1.15fr_.85fr] lg:gap-14">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Tag tone="dark">{p.sector}</Tag>
                          <Tag tone="dark">{p.tag}</Tag>
                        </div>
                        <h3 className="mt-6 font-display text-[clamp(1.4rem,1.8vw+1rem,2rem)] font-medium leading-[1.12] tracking-tighter2 text-white">
                          {p.title}
                        </h3>
                        <p className="mt-3 text-[14px] text-white/45">{p.subtitle}</p>
                        <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-white/60">
                          {p.challenge}
                        </p>
                        <span className="mt-8 inline-flex items-center gap-1.5 font-mono text-2xs uppercase tracking-[.12em] text-white/50 transition-colors group-hover:text-white">
                          Read the case study
                          <Arrow className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-1" />
                        </span>
                      </div>

                      {p.outcomes && (
                        <div className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-3 lg:grid-cols-1">
                          {p.outcomes.map((o) => (
                            <div key={o.label} className="bg-ink p-5">
                              <div className="font-display text-[26px] font-medium tracking-tightest text-white">
                                {o.metric}
                              </div>
                              <div className="mt-1.5 text-[12.5px] leading-snug text-white/45">
                                {o.label}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="bg-white">
        <div className="wrap py-20 md:py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <div className="eyebrow flex items-center gap-2.5">
                <span className="inline-block h-[5px] w-[5px] rounded-full bg-signal" />
                Shipped and running
              </div>
              <h2 className="display mt-4 text-[clamp(1.6rem,2.4vw+.8rem,2.4rem)]">Our own platforms</h2>
              <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-60">
                Products we built, deployed and operate. The fastest way to judge
                how we engineer is to look at systems we had to live with.
              </p>
            </div>
          </div>

          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] md:grid-cols-2">
            {shipped.map((p, i) => <Card key={p.slug} p={p} i={i} />)}
          </div>
        </div>
      </section>

      <section className="bg-canvas">
        <div className="wrap py-20 md:py-24">
          <div className="eyebrow flex items-center gap-2.5">
            <span className="inline-block h-[5px] w-[5px] rounded-full bg-cobalt" />
            Delivery blueprints
          </div>
          <h2 className="display mt-4 text-[clamp(1.6rem,2.4vw+.8rem,2.4rem)]">
            Reference architectures we deploy
          </h2>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-60">
            These describe the patterns and the engineering decisions behind them,
            not named client engagements. Where a client has approved a case study,
            it appears here under their name.
          </p>

          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] md:grid-cols-2">
            {blueprints.map((p, i) => <Card key={p.slug} p={p} i={i} />)}
          </div>

          <Reveal delay={0.1}>
            <div className="mt-12 rounded-2xl border border-ink/[.09] bg-white p-8">
              <h3 className="font-display text-[19px] font-medium tracking-tighter2">
                Evaluating us for a specific project?
              </h3>
              <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-60">
                We will walk your team through the architecture, the control
                matrix and the evaluation approach for a workflow like yours —
                and put you in touch with references where the client has agreed
                to it.
              </p>
              <Button to="/contact" variant="outline" className="mt-6">
                Request references <Arrow />
              </Button>
            </div>
          </Reveal>
        </div>
      </section>

      <CTA />
    </>
  )
}
