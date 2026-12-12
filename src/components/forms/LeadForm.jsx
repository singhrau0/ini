import { useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { Button, Arrow } from '../ui/Primitives'
import { submitLead } from '../../lib/leads'
import { track } from '../../lib/analytics'
import { site } from '../../data/site'

// One agreement covers being contacted about this enquiry, including WhatsApp
// confirmations and reminders. Stored with the lead as the consent record.
const AGREE_TEXT =
  'I agree to iNikola contacting me about this enquiry by email, phone and WhatsApp, including meeting confirmations and reminders (reply STOP on WhatsApp at any time), and to the privacy policy.'

const field =
  'w-full rounded-lg border border-ink/12 bg-white px-4 py-3 text-[15px] text-ink placeholder:text-ink-40 transition-colors focus:border-cobalt focus:outline-none focus:ring-2 focus:ring-cobalt/15'

const Label = ({ htmlFor, children, optional }) => (
  <label htmlFor={htmlFor} className="mb-2 block font-mono text-2xs uppercase tracking-[.12em] text-ink-60">
    {children}
    {optional && <span className="ml-1.5 normal-case tracking-normal text-ink-40">(optional)</span>}
  </label>
)

const INTERESTS = [
  'Private knowledge copilot',
  'Secure RAG / enterprise search',
  'AI agents & workflow automation',
  'AI security & governance review',
  'Readiness & architecture assessment',
  'Something else',
]

const SIZES = ['Under 200', '200 – 1,000', '1,000 – 5,000', '5,000+']

export default function LeadForm({
  source = 'contact',
  variant = 'full',
  heading = 'Tell us about the workflow',
  note,
  submitLabel = 'Send enquiry',
}) {
  const [state, setState] = useState('idle') // idle | sending | done | error
  const [delivery, setDelivery] = useState('')
  const [errors, setErrors] = useState({})
  const [ref, setRef] = useState('')
  const startedAt = useRef(0)
  const navigate = useNavigate()

  const onFirstInteraction = () => {
    if (startedAt.current) return
    startedAt.current = Date.now()
    track('form_start', { form_source: source })
  }

  const validate = (data) => {
    const e = {}
    if (!data.name?.trim()) e.name = 'Please tell us your name'
    if (!data.email?.trim()) e.email = 'We need an email to reply to'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) e.email = 'That email does not look right'
    if (variant === 'full' && !data.message?.trim()) e.message = 'A sentence or two is plenty'
    if (!data.agree) e.agree = 'Please tick "I agree" so we can reply to you'
    return e
  }

  const onSubmit = async (ev) => {
    ev.preventDefault()
    const form = ev.currentTarget
    const data = Object.fromEntries(new FormData(form).entries())

    // Honeypot: bots fill hidden fields, people do not.
    if (data.website) return
    if (data.agree) {
      data.consentText = AGREE_TEXT
      if (data.phone?.trim()) data.whatsapp_consent = 'yes'
    }

    const found = validate(data)
    setErrors(found)
    if (Object.keys(found).length) {
      const first = form.querySelector(`[name="${Object.keys(found)[0]}"]`)
      first?.focus()
      return
    }

    delete data.website
    setState('sending')
    const res = await submitLead(data, source, { formStartedAt: startedAt.current || undefined })
    if (res.delivery === 'rejected') {
      setState('idle')
      setErrors(Object.fromEntries(Object.keys(res.errors).map((k) => [k, k === 'phone' ? 'Please check the number, including the country code' : 'Please check this field'])))
      return
    }
    setDelivery(res.delivery)
    setRef(res.ref || '')
    setState(res.ok ? 'done' : 'error')
    // A conversion only when the enquiry actually reached us.
    if (res.delivery === 'endpoint') {
      track('generate_lead', { form_source: source, lead_interest: data.interest, whatsapp_opt_in: data.whatsapp_consent ? 'yes' : 'no' })
      form.reset()
      navigate(`/thank-you${res.ref ? `?ref=${encodeURIComponent(res.ref)}` : ''}`)
      return
    }
    if (res.ok) form.reset()
  }

  if (state === 'done') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-ink/[.09] bg-white p-8 md:p-10"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-signal/10">
          <svg viewBox="0 0 20 20" fill="none" className="h-5 w-5 text-signal">
            <path d="M4 10.5 8 14.5 16 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h3 className="display mt-6 text-2xl">Thank you — that has reached us.</h3>
        <p className="mt-4 text-[15px] leading-relaxed text-ink-60">
          We read every enquiry ourselves and reply within one working day, usually with a question or two about the workflow before we suggest anything.
        </p>
        {ref && (
          <p className="mt-4 font-mono text-2xs uppercase tracking-[.12em] text-ink-40">Reference · {ref}</p>
        )}
        {delivery === 'endpoint' && (
          <a href="/book" className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-[#1b1d22]">
            Skip the wait — pick a time now
          </a>
        )}
        <button onClick={() => setState('idle')} className="mt-7 block text-[14px] font-medium text-cobalt hover:underline">
          Send another
        </button>
      </motion.div>
    )
  }

  return (
    <form onSubmit={onSubmit} onFocus={onFirstInteraction} noValidate className="rounded-2xl border border-ink/[.09] bg-white p-7 md:p-9">
      {heading && <h3 className="display text-[26px] tracking-tighter2">{heading}</h3>}
      {note && <p className="mt-3 text-[14.5px] leading-relaxed text-ink-60">{note}</p>}

      <div className={`${heading || note ? 'mt-8' : ''} grid gap-5 sm:grid-cols-2`}>
        <div>
          <Label htmlFor="lf-name">Name</Label>
          <input id="lf-name" name="name" className={field} placeholder="Your full name" autoComplete="name" />
          {errors.name && <p className="mt-1.5 text-[13px] text-red-600">{errors.name}</p>}
        </div>
        <div>
          <Label htmlFor="lf-email">Work email</Label>
          <input id="lf-email" name="email" type="email" className={field} placeholder="you@company.com" autoComplete="email" />
          {errors.email && <p className="mt-1.5 text-[13px] text-red-600">{errors.email}</p>}
        </div>
        <div>
          <Label htmlFor="lf-company" optional={variant !== 'full'}>Company</Label>
          <input id="lf-company" name="company" className={field} placeholder="Organisation" autoComplete="organization" />
        </div>
        <div>
          <Label htmlFor="lf-role" optional>Role</Label>
          <input id="lf-role" name="role" className={field} placeholder="e.g. Head of Data / CISO" autoComplete="organization-title" />
        </div>

        {variant === 'full' && (
          <>
            <div>
              <Label htmlFor="lf-phone" optional>Phone / WhatsApp</Label>
              <input id="lf-phone" name="phone" type="tel" className={field} placeholder="+91 …" autoComplete="tel" />
              {errors.phone && <p className="mt-1.5 text-[13px] text-red-600">{errors.phone}</p>}
            </div>
            <div>
              <Label htmlFor="lf-size" optional>Organisation size</Label>
              <select id="lf-size" name="companySize" className={field} defaultValue="">
                <option value="" disabled>Select…</option>
                {SIZES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </>
        )}

        <div className="sm:col-span-2">
          <Label htmlFor="lf-interest">What are you exploring?</Label>
          <select id="lf-interest" name="interest" className={field} defaultValue={INTERESTS[0]}>
            {INTERESTS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>

        <div className="sm:col-span-2">
          <Label htmlFor="lf-message" optional={variant !== 'full'}>
            The workflow you want to deploy
          </Label>
          <textarea
            id="lf-message"
            name="message"
            rows={variant === 'full' ? 5 : 3}
            className={`${field} resize-y`}
            placeholder="What should it do, whose data does it touch, and what is currently stopping it from going live?"
          />
          {errors.message && <p className="mt-1.5 text-[13px] text-red-600">{errors.message}</p>}
        </div>
      </div>

      <div className="mt-6 space-y-3">
        <label className="flex items-start gap-3 text-ink-60">
          <input
            type="checkbox"
            name="agree"
            value="yes"
            aria-invalid={Boolean(errors.agree)}
            className="mt-[3px] h-4 w-4 shrink-0 accent-[#1B3BE8]"
          />
          <span className="leading-snug">
            <span className="text-[14px] font-medium text-ink">I agree</span>{' '}
            <span className="text-[12px] leading-relaxed text-ink-40">
              to iNikola contacting me about this enquiry by email, phone and WhatsApp, including meeting
              confirmations and reminders (reply STOP on WhatsApp at any time), and to the{' '}
              <a href="/privacy" className="underline">privacy policy</a>.
            </span>
          </span>
        </label>
        {errors.agree && <p className="text-[13px] text-red-600">{errors.agree}</p>}
      </div>

      {/* honeypot */}
      <div aria-hidden className="absolute h-0 w-0 overflow-hidden opacity-0">
        <label htmlFor="lf-website">Do not fill this in</label>
        <input id="lf-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
        <Button type="submit" size="lg" disabled={state === 'sending'} className="disabled:opacity-60">
          {state === 'sending' ? 'Sending…' : submitLabel}
          {state !== 'sending' && <Arrow />}
        </Button>
        <p className="text-[12.5px] leading-relaxed text-ink-40 sm:max-w-[30ch]">
          We reply within one working day. Your details are never sold. See our <a href="/privacy" className="underline">privacy policy</a>.
        </p>
      </div>

      <AnimatePresence>
        {state === 'error' && (
          <motion.div role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[14px] leading-relaxed text-red-700">
            {delivery === 'rate_limited' ? (
              <p>We already have your recent enquiries, so there is no need to send it again. We will reply within one working day.</p>
            ) : (
              <>
                <p>
                  We could not send this just now, but your details are saved on this device and will be sent automatically.
                  Press <b>{submitLabel}</b> again to retry, or reach us directly:
                </p>
                <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-medium">
                  <a href={site.whatsapp} target="_blank" rel="noopener" className="underline" onClick={() => track('whatsapp_click', { placement: 'form_error' })}>WhatsApp us</a>
                  <a href={`mailto:${site.email}`} className="underline">{site.email}</a>
                </p>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </form>
  )
}
