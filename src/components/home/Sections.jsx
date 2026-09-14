import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Reveal, Eyebrow, SectionHead, Button, Arrow, Tag } from '../ui/Primitives'
import ControlPlane from './ControlPlane'
import BoundaryDiagram from '../security/BoundaryDiagram'
import SectorIcon from '../ui/SectorIcon'
import { solutions, deployments, process, ladder } from '../../data/solutions'
import { industries } from '../../data/industries'
import { products } from '../../data/products'
import { insights } from '../../data/insights'
import { faqGroups } from '../../data/faq'
import { stats } from '../../data/site'
import { caseStudies, shippedProof } from '../../data/proof'

/* ------------------------------------------------------- The problem we solve */

export function Positioning() {
  const rows = [
    { from: 'Blocked use case', to: 'Approved data path', note: 'Security and legal can sign off on where the data goes.' },
    { from: 'Shadow AI', to: 'Governed access', note: 'One gateway under company identity, policy and audit.' },
    { from: 'No audit trail', to: 'Per-query evidence', note: 'Who asked what, of which model, over which documents.' },
    { from: 'Permission leakage', to: 'ACL-aware retrieval', note: 'Retrieval inherits the permissions the source already carries.' },
    { from: 'Model sprawl', to: 'Policy-based routing', note: 'Different data classes, different models, one control plane.' },
    { from: 'Stalled proof-of-concept', to: 'Production system', note: 'Owned, monitored, evaluated and supported after launch.' },
  ]

  return (
    <section className="relative bg-canvas">
      <div className="wrap py-24 md:py-32">
        <div className="grid gap-14 lg:grid-cols-[1fr_1.15fr] lg:gap-20">
          <Reveal>
            <Eyebrow>The real bottleneck</Eyebrow>
            <h2 className="display mt-5 text-[clamp(1.9rem,3.2vw+.8rem,3.25rem)]">
              AI adoption is not the hard part.{' '}
              <span className="em-serif text-ink-40">Approval is.</span>
            </h2>
            <p className="lede mt-7">
              Enterprise AI projects rarely fail because a model cannot generate
              text. They stall when the organisation has to answer where the
              data goes, who is allowed to see what came back, and who owns the
              system on the day it breaks.
            </p>
            <p className="lede mt-5">
              That layer — identity, permissions, integration, governance and
              production ownership — is what we build.
            </p>
            <Button to="/insights/why-enterprise-ai-projects-stall-before-production" variant="outline" className="mt-9">
              Read the breakdown <Arrow />
            </Button>
          </Reveal>

          <div className="lg:pt-2">
            {rows.map((r, i) => (
              <Reveal key={r.from} delay={i * 0.05}>
                <div className="group grid grid-cols-[1fr_auto_1.25fr] items-start gap-3 border-b border-ink/[.08] py-5 md:gap-6">
                  <div className="pt-px text-[14px] text-ink-40 line-through decoration-ink-20 md:text-[15px]">
                    {r.from}
                  </div>
                  <Arrow className="mt-1.5 h-3.5 w-3.5 shrink-0 text-ink-20 transition-colors group-hover:text-cobalt" />
                  <div>
                    <div className="text-[14px] font-medium tracking-[-.015em] text-ink md:text-[15px]">{r.to}</div>
                    <div className="mt-1 text-[12.5px] leading-snug text-ink-60">{r.note}</div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/* --------------------------------------------------------------- Capabilities */

export function Capabilities() {
  return (
    <section id="capabilities" className="relative bg-canvas">
      <div className="wrap py-24 md:py-32">
        <Reveal>
          <SectionHead
            eyebrow="What we do"
            title={<>End to end, and <span className="em-serif text-ink-40">secure at every step.</span></>}
            sub="Eight pillars covering the whole path from an idea nobody has approved yet to a system your team runs in production."
          />
        </Reveal>

        <div className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] sm:grid-cols-2 lg:grid-cols-4">
          {solutions.map((s, i) => (
            <Link
              key={s.slug}
              to={`/solutions/${s.slug}`}
              className="group relative flex flex-col bg-white p-7 transition-colors duration-300 hover:bg-cobalt-50"
            >
              <motion.div
                className="flex flex-1 flex-col"
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.55, delay: (i % 4) * 0.06 }}
              >
                <span className="font-mono text-2xs tracking-[.14em] text-ink-40 transition-colors group-hover:text-cobalt">
                  {s.n}
                </span>
                <h3 className="mt-5 font-display text-[19px] font-medium leading-[1.2] tracking-tighter2 text-ink">
                  {s.title}
                </h3>
                <p className="mt-3 text-[14px] leading-relaxed text-ink-60">{s.short}</p>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-8 font-mono text-2xs uppercase tracking-[.12em] text-ink-40 transition-colors group-hover:text-cobalt">
                  Explore <Arrow className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </motion.div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------- Architecture */

export function Architecture() {
  return (
    <section className="relative overflow-hidden bg-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-ink/[.08]" />
      <div className="wrap py-24 md:py-32">
        <div className="grid gap-14 lg:grid-cols-[.9fr_1.1fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Reveal>
              <Eyebrow>Reference architecture</Eyebrow>
              <h2 className="display mt-5 text-[clamp(1.9rem,3.2vw+.8rem,3.25rem)]">
                The secure AI <span className="em-serif text-cobalt">control plane.</span>
              </h2>
              <p className="lede mt-7">
                We separate enterprise control from the model deliberately. The
                model will change — probably several times. Your identity,
                policy, permission and audit requirements will not.
              </p>
              <div className="mt-8 rounded-xl border border-ink/[.09] bg-canvas p-6">
                <p className="text-[15px] leading-relaxed text-ink-80">
                  <span className="font-medium text-ink">The model becomes replaceable.</span>{' '}
                  Governance, integration, permissions and security become the
                  part that compounds.
                </p>
              </div>
              <Button to="/solutions/private-secure-ai" variant="outline" className="mt-8">
                How it is built <Arrow />
              </Button>
            </Reveal>
          </div>

          <Reveal delay={0.1}>
            <ControlPlane />
          </Reveal>
        </div>
      </div>
    </section>
  )
}

/* ----------------------------------------------------------------- Flagship */

export function Flagship() {
  const p = products.find((x) => x.flagship)
  if (!p) return null

  return (
    <section className="relative bg-canvas">
      <div className="wrap py-24 md:py-32">
        <div className="overflow-hidden rounded-3xl border border-ink/[.09] bg-white">
          <div className="grid lg:grid-cols-[1.1fr_.9fr]">
            <div className="p-8 md:p-14">
              <Reveal>
                <div className="flex flex-wrap items-center gap-3">
                  <Tag tone="accent">Flagship solution</Tag>
                  <Tag tone="live">Available now</Tag>
                </div>
                <h2 className="display mt-7 text-[clamp(1.9rem,3vw+.8rem,3rem)]">{p.name}</h2>
                <p className="lede mt-5">{p.tagline}</p>
                <p className="mt-6 text-[15.5px] leading-relaxed text-ink-60">{p.description}</p>

                <ul className="mt-9 space-y-3.5">
                  {p.features.slice(0, 4).map((f) => (
                    <li key={f} className="flex gap-3.5 text-[14.5px] leading-relaxed text-ink-80">
                      <svg viewBox="0 0 16 16" fill="none" className="mt-1 h-3.5 w-3.5 shrink-0 text-cobalt">
                        <path d="M3 8.5 6.2 11.7 13 4.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      {f}
                    </li>
                  ))}
                </ul>

                <div className="mt-10 flex flex-col gap-3 sm:flex-row">
                  <Button to={`/products/${p.slug}`}>
                    Explore the copilot <Arrow />
                  </Button>
                  <Button to="/book" variant="outline">Book a demo</Button>
                </div>
              </Reveal>
            </div>

            <div className="relative border-t border-ink/[.09] bg-canvas p-8 md:p-14 lg:border-l lg:border-t-0">
              <Reveal delay={0.1}>
                <div className="eyebrow">Deployed per vertical</div>
                <div className="mt-6 space-y-px overflow-hidden rounded-xl border border-ink/[.09] bg-ink/[.09]">
                  {p.verticals.map((v) => (
                    <div key={v.sector} className="group flex items-baseline justify-between gap-4 bg-white px-4 py-3.5 transition-colors hover:bg-cobalt-50">
                      <span className="text-[13.5px] font-medium tracking-[-.01em] text-ink">{v.sector}</span>
                      <span className="text-right text-[12.5px] leading-snug text-ink-60">{v.use}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-6 text-[13px] leading-relaxed text-ink-40">
                  Same control plane underneath. The vertical decides the corpus,
                  the evaluation set and the permission model — not the architecture.
                </p>
              </Reveal>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ----------------------------------------------------------------- Process */

export function Process() {
  return (
    <section className="relative bg-white">
      <div className="wrap py-24 md:py-32">
        <Reveal>
          <SectionHead
            eyebrow="How it works"
            title={<>Five stages. <span className="em-serif text-ink-40">One control plane.</span></>}
            sub="Every system we deliver follows the same spine, whatever the workflow sitting on top of it."
          />
        </Reveal>

        <div className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] md:grid-cols-5">
          {process.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.07} className="bg-white">
              <div className="group relative h-full p-7">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-2xs tracking-[.14em] text-cobalt">0{i + 1}</span>
                  <span className="h-px flex-1 bg-ink/[.09] transition-colors group-hover:bg-cobalt/30" />
                </div>
                <h3 className="mt-5 font-display text-[18px] font-medium tracking-tighter2">{s.title}</h3>
                <p className="mt-3 text-[13.5px] leading-relaxed text-ink-60">{s.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* -------------------------------------------------------------- Deployment */

export function Deployment() {
  return (
    <section className="relative bg-ink text-white">
      <div className="wrap py-24 md:py-32">
        <Reveal>
          <SectionHead
            tone="dark"
            eyebrow="Deployment"
            title={<>Private does not <span className="em-serif text-white/45">have to mean on-premise.</span></>}
            sub="We use the minimum architecture your risk profile actually requires — then design so the boundary can move later without rebuilding the application."
          />
        </Reveal>

        <div className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 lg:grid-cols-5">
          {deployments.map((d, i) => (
            <Reveal key={d.name} delay={i * 0.06} className="bg-ink">
              <div className="group flex h-full flex-col p-7 transition-colors duration-300 hover:bg-white/[.04]">
                <span className="font-mono text-2xs tracking-[.14em] text-white/35">0{i + 1}</span>
                <h3 className="mt-5 font-display text-[17px] font-medium leading-[1.25] tracking-tighter2 text-white">
                  {d.name}
                </h3>
                <p className="mt-4 text-[13px] leading-relaxed text-white/50">{d.fit}</p>
                <div className="mt-auto border-t border-white/10 pt-4 text-[13px] leading-relaxed text-white/70">
                  {d.role}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* -------------------------------------------------------------- Industries */

export function Industries() {
  return (
    <section className="relative bg-canvas">
      <div className="wrap py-24 md:py-32">
        <div className="grid gap-14 lg:grid-cols-[.85fr_1.15fr] lg:gap-20">
          <Reveal>
            <Eyebrow>Where we work</Eyebrow>
            <h2 className="display mt-5 text-[clamp(1.9rem,3.2vw+.8rem,3.25rem)]">
              Regulated and <span className="em-serif text-ink-40">IP-sensitive.</span>
            </h2>
            <p className="lede mt-7">
              Organisations with real AI ambition and real constraints — where
              the data genuinely matters and the security question genuinely
              has to be answered.
            </p>
            <div className="mt-9 rounded-xl border border-ink/[.09] bg-white p-6">
              <p className="text-[14px] leading-relaxed text-ink-60">
                Sector not listed? The constraint we solve — sensitive data that
                cannot leave an approved boundary — is not unique to these.
              </p>
              <Button to="/contact" variant="outline" size="sm" className="mt-5">
                Tell us your constraint <Arrow />
              </Button>
            </div>
          </Reveal>

          <div className="grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] sm:grid-cols-2">
            {industries.map((ind, i) => (
              <Reveal key={ind.name} delay={(i % 2) * 0.06} className="bg-white">
                <div className="group h-full p-6 transition-colors duration-300 hover:bg-cobalt-50">
                  <span className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-ink/[.09] bg-canvas text-ink-60 transition-colors duration-300 group-hover:border-cobalt/30 group-hover:bg-white group-hover:text-cobalt">
                    <SectorIcon name={ind.icon} className="h-[22px] w-[22px]" />
                  </span>
                  <h3 className="font-display text-[16px] font-medium tracking-tighter2 text-ink">{ind.name}</h3>
                  <p className="mt-2.5 font-mono text-2xs uppercase tracking-[.1em] text-cobalt">{ind.workflow}</p>
                  <p className="mt-3.5 text-[13px] leading-relaxed text-ink-60">{ind.detail}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Stats */

export function Stats() {
  return (
    <section className="relative bg-white">
      <div className="wrap border-y border-ink/[.09] py-16">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((s, i) => (
            <Reveal key={s.label} delay={i * 0.07}>
              <div className="flex gap-4">
                <span className="display tnum text-[44px] leading-none text-cobalt">{s.value}</span>
                <p className="max-w-[22ch] pt-1 text-[13.5px] leading-snug text-ink-60">{s.label}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------- Products & accelerators */

export function ProductsStrip() {
  const shown = products.filter((p) => !p.flagship).slice(0, 5)
  return (
    <section className="relative bg-white">
      <div className="wrap py-24 md:py-32">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHead
              eyebrow="Products & accelerators"
              title={<>Proof, not the <span className="em-serif text-ink-40">whole story.</span></>}
              sub="Products we have built and run ourselves. They shorten delivery on client work and demonstrate the patterns we deploy inside enterprises."
            />
            <Button to="/products" variant="outline">
              All products <Arrow />
            </Button>
          </div>
        </Reveal>

        <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p, i) => (
            <Reveal key={p.slug} delay={(i % 3) * 0.06} className="bg-white">
              <Link to={`/products/${p.slug}`} className="group flex h-full flex-col p-7 transition-colors duration-300 hover:bg-canvas">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[19px] font-medium tracking-tighter2">{p.name}</span>
                  <Tag tone="live">{p.status}</Tag>
                </div>
                <p className="mt-3.5 text-[14px] leading-relaxed text-ink-60">{p.tagline}</p>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-7 font-mono text-2xs uppercase tracking-[.12em] text-ink-40 transition-colors group-hover:text-cobalt">
                  Details <Arrow className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </Link>
            </Reveal>
          ))}

          <Reveal delay={0.2} className="bg-canvas">
            <Link to="/rnd" className="group flex h-full flex-col justify-between p-7 transition-colors duration-300 hover:bg-cobalt-50">
              <div>
                <Tag tone="dev">In development</Tag>
                <p className="mt-5 font-display text-[19px] font-medium leading-[1.2] tracking-tighter2">
                  R&amp;D Lab
                </p>
                <p className="mt-3 text-[14px] leading-relaxed text-ink-60">
                  What we are building next. Research and in-progress work, kept
                  strictly separate from anything you can deploy today.
                </p>
              </div>
              <span className="mt-7 inline-flex items-center gap-1.5 font-mono text-2xs uppercase tracking-[.12em] text-cobalt">
                Enter the lab <Arrow className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-0.5" />
              </span>
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------- FAQ preview */

export function FaqPreview() {
  const picked = [faqGroups[1].items[1], faqGroups[1].items[2], faqGroups[0].items[1], faqGroups[3].items[1]]
  return (
    <section className="relative bg-canvas">
      <div className="wrap py-24 md:py-32">
        <div className="grid gap-14 lg:grid-cols-[.8fr_1.2fr] lg:gap-20">
          <Reveal>
            <Eyebrow>Questions we get</Eyebrow>
            <h2 className="display mt-5 text-[clamp(1.9rem,3.2vw+.8rem,3.25rem)]">
              Straight <span className="em-serif text-ink-40">answers.</span>
            </h2>
            <p className="lede mt-7">
              The questions security teams, platform leads and business owners
              actually ask us in the first meeting.
            </p>
            <Button to="/faq" variant="outline" className="mt-8">
              Read all 24 <Arrow />
            </Button>
          </Reveal>

          <div className="divide-y divide-ink/[.09] border-y border-ink/[.09]">
            {picked.map((f, i) => (
              <Reveal key={f.q} delay={i * 0.05}>
                <div className="py-7">
                  <h3 className="font-display text-[17px] font-medium leading-snug tracking-tighter2 text-ink">{f.q}</h3>
                  <p className="mt-3 text-[14.5px] leading-relaxed text-ink-60">{f.a}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/* -------------------------------------------------------------- Insights */

export function InsightsStrip() {
  return (
    <section className="relative bg-white">
      <div className="wrap py-24 md:py-32">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHead
              eyebrow="Insights"
              title={<>Writing from the <span className="em-serif text-ink-40">delivery floor.</span></>}
            />
            <Button to="/insights" variant="outline">
              All insights <Arrow />
            </Button>
          </div>
        </Reveal>

        <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] md:grid-cols-3">
          {insights.slice(0, 3).map((a, i) => (
            <Reveal key={a.slug} delay={i * 0.07} className="bg-white">
              <Link to={`/insights/${a.slug}`} className="group flex h-full flex-col p-7 transition-colors duration-300 hover:bg-canvas">
                <div className="flex items-center gap-3 font-mono text-2xs uppercase tracking-[.12em] text-ink-40">
                  <span className="text-cobalt">{a.topic}</span>
                  <span>·</span>
                  <span>{a.read}</span>
                </div>
                <h3 className="mt-5 font-display text-[19px] font-medium leading-[1.25] tracking-tighter2 text-ink">
                  {a.title}
                </h3>
                <p className="mt-3.5 text-[14px] leading-relaxed text-ink-60">{a.dek}</p>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-7 font-mono text-2xs uppercase tracking-[.12em] text-ink-40 transition-colors group-hover:text-cobalt">
                  Read <Arrow className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Proof */

/** Real delivered work, high on the page. Sourced from src/data/proof.js —
    see the rules at the top of that file before adding anything here. */
export function Proof() {
  const cs = caseStudies[0]
  if (!cs) return null

  return (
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
      <div className="pointer-events-none absolute right-[-12%] top-[-30%] h-[560px] w-[560px] rounded-full bg-cobalt/25 blur-[140px]" />
      <div className="pointer-events-none absolute left-[-10%] bottom-[-35%] h-[420px] w-[420px] rounded-full bg-cobalt/15 blur-[130px]" />

      <div className="wrap relative py-24 md:py-32">
        <Reveal>
          <SectionHead
            tone="dark"
            eyebrow="Proof"
            title={<>Not a deck. <span className="em-serif text-white/55">A deployment.</span></>}
            sub="The most recent one, anonymised to sector at the client’s preference."
          />
        </Reveal>

        <div className="mt-16 grid gap-10 lg:grid-cols-[1.1fr_.9fr] lg:gap-16">
          <Reveal>
            <div className="flex flex-wrap items-center gap-2.5">
              <Tag tone="dark">{cs.sector}</Tag>
              <Tag tone="dark">{cs.tag}</Tag>
            </div>

            <h3 className="display mt-7 text-[clamp(1.75rem,2.6vw+.9rem,2.75rem)] text-white">
              {cs.headline}
            </h3>

            <p className="mt-7 max-w-xl text-[16px] leading-relaxed text-white/60">{cs.challenge}</p>

            <ul className="mt-9 space-y-3.5">
              {cs.highlights.map((h) => (
                <li key={h} className="flex gap-3.5 text-[14.5px] leading-relaxed text-white/70">
                  <svg viewBox="0 0 16 16" fill="none" aria-hidden className="mt-[5px] h-3.5 w-3.5 shrink-0 text-cobalt-400">
                    <path d="M3 8.5 6.2 11.7 13 4.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {h}
                </li>
              ))}
            </ul>

            <div className="mt-10 flex flex-wrap gap-3">
              <Button to={`/portfolio/${cs.slug}`} variant="light" size="md">
                Read the case study <Arrow />
              </Button>
              <Button to="/portfolio" variant="onDark" size="md">
                All work
              </Button>
            </div>
          </Reveal>

          <div className="space-y-6">
            <Reveal delay={0.08}>
              <div className="grid gap-px overflow-hidden rounded-2xl border border-white/12 bg-white/10 sm:grid-cols-3 lg:grid-cols-1">
                {cs.outcomes.map((o) => (
                  <div key={o.label} className="bg-ink p-6 transition-colors duration-300 hover:bg-white/[.04]">
                    <div className="display text-[clamp(1.75rem,2vw+1rem,2.25rem)] text-white">{o.metric}</div>
                    <div className="mt-2 text-[13px] leading-snug text-white/45">{o.label}</div>
                  </div>
                ))}
              </div>
            </Reveal>

            <Reveal delay={0.12}>
              <div className="rounded-2xl border border-white/12 p-6">
                <div className="eyebrow !text-white/40">Also shipped and running</div>
                <ul className="mt-5 space-y-3">
                  {shippedProof.map((s) => (
                    <li key={s.name}>
                      <Link
                        to={s.to}
                        className="group flex items-baseline justify-between gap-4 border-b border-white/[.07] pb-3 last:border-0 last:pb-0"
                      >
                        <span className="text-[14.5px] font-medium tracking-[-.01em] text-white/85 transition-colors group-hover:text-white">
                          {s.name}
                        </span>
                        <span className="text-right text-[12.5px] leading-snug text-white/40">{s.what}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  )
}

/* --------------------------------------------------------- Commercial ladder */

/** The Discovery → Operate path, visible so a visitor self-qualifies before
    they ever get on a call. Data lives in src/data/solutions.js. */
export function Ladder() {
  return (
    <section className="relative bg-canvas">
      <div className="wrap py-24 md:py-32">
        <Reveal>
          <SectionHead
            eyebrow="How we engage"
            title={<>Start small. <span className="em-serif text-ink-40">Escalate only if it works.</span></>}
            sub="Six steps, each one a decision point you control. Nobody is asked to commit to a platform before a single workflow has proven it can be approved."
          />
        </Reveal>

        <div className="mt-16">
          {/* Progress rail */}
          <div aria-hidden className="relative mb-10 hidden h-px bg-ink/[.1] lg:block">
            <div className="absolute inset-y-0 left-0 w-1/6 bg-cobalt" />
            {ladder.map((_, i) => (
              <span
                key={i}
                className={`absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full ${
                  i === 0 ? 'bg-cobalt' : 'bg-ink/15'
                }`}
                style={{ left: `calc(${(i / (ladder.length - 1)) * 100}% - 4px)` }}
              />
            ))}
          </div>

          <ol className="grid gap-px overflow-hidden rounded-2xl border border-ink/[.09] bg-ink/[.09] sm:grid-cols-2 lg:grid-cols-6">
            {ladder.map((l, i) => (
              <Reveal key={l.stage} delay={i * 0.05} className="bg-white">
                <li className="group relative flex h-full flex-col p-6 transition-colors duration-300 hover:bg-cobalt-50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-2xs tracking-[.14em] text-cobalt">0{i + 1}</span>
                    {i === 0 && <Tag tone="accent">Free</Tag>}
                  </div>

                  <h3 className="mt-5 font-display text-[17px] font-medium tracking-tighter2 text-ink">
                    {l.stage}
                  </h3>
                  <p className="mt-2 text-[13px] font-medium leading-snug text-ink-80">{l.offer}</p>
                  <p className="mt-3 text-[12.5px] leading-relaxed text-ink-60">{l.detail}</p>

                  <div className="mt-auto pt-6">
                    <span className="font-mono text-2xs uppercase tracking-[.12em] text-ink-40">
                      {l.price}
                    </span>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>

        <Reveal delay={0.1}>
          <div className="mt-10 flex flex-col items-start justify-between gap-6 rounded-2xl border border-ink/[.09] bg-white p-8 sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-[19px] font-medium tracking-tighter2">
                Step one costs nothing and takes thirty minutes.
              </h3>
              <p className="mt-2 max-w-xl text-[14.5px] leading-relaxed text-ink-60">
                One blocked workflow, mapped end to end. You leave with the
                architecture and the approval path whether or not you work with us.
              </p>
            </div>
            <Button to="/book" size="md" className="shrink-0">
              Book the review <Arrow />
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/* --------------------------------------------------------------- Security */

/** Sits directly below the hero: a CISO reading this site should hit the data
    boundary before the marketing. The diagram is the same one on /security. */
export function SecurityStrip() {
  const pills = [
    { t: 'Permission-aware retrieval', d: 'Inherits the ACLs your documents already carry' },
    { t: 'Controlled egress', d: 'You can enumerate every place a prompt can go' },
    { t: 'Per-query audit trail', d: 'Who asked, which model, which documents' },
    { t: 'No training on your data', d: 'Never used to train a model for anyone else' },
  ]

  return (
    <section className="relative bg-white">
      <div className="wrap py-24 md:py-32">
        <div className="grid gap-10 lg:grid-cols-[1fr_.9fr] lg:items-end lg:gap-16">
          <Reveal>
            <Eyebrow>Security first</Eyebrow>
            <h2 className="display mt-5 text-[clamp(1.9rem,3.2vw+.8rem,3.25rem)]">
              Your data never leaves{' '}
              <span className="em-serif text-ink-40">the boundary you approved.</span>
            </h2>
            <p className="lede mt-7 max-w-xl">
              The question that stops enterprise AI is not whether the model is
              good. It is where the data goes, who can see what came back, and
              whether you can prove it afterwards. So that is what we design first.
            </p>
          </Reveal>

          <Reveal delay={0.06}>
            <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {pills.map((p) => (
                <div key={p.t} className="border-t border-ink/[.09] pt-4">
                  <dt className="flex items-start gap-2.5 text-[14px] font-medium tracking-[-.015em] text-ink">
                    <svg viewBox="0 0 16 16" fill="none" aria-hidden className="mt-[3px] h-3.5 w-3.5 shrink-0 text-cobalt">
                      <path d="M3 8.5 6.2 11.7 13 4.9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {p.t}
                  </dt>
                  <dd className="mt-1.5 pl-6 text-[12.5px] leading-relaxed text-ink-60">{p.d}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>

        {/* Full width: the diagram needs the room to read properly. */}
        <Reveal delay={0.1}>
          <BoundaryDiagram className="mt-14" />
        </Reveal>

        <Reveal delay={0.14}>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button to="/security" size="md">
              How we secure this <Arrow />
            </Button>
            <Button to="/book" variant="outline" size="md">
              Book a review
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
