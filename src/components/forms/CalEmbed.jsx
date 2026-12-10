import { useEffect, useRef, useState } from 'react'
import { site } from '../../data/site'
import { bookingPrefill, reportBooking } from '../../lib/booking'

/**
 * Cal.com inline scheduler.
 *
 * Uses Cal's official embed script rather than a bare <iframe>. A plain iframe
 * of a cal.com link renders only the page shell — the booker waits for a
 * postMessage handshake from this script — and the script also auto-sizes the
 * embed, so we are not guessing a fixed pixel height that clips on mobile.
 *
 * The script is loaded on mount only, so it never runs during the build-time
 * prerender and never blocks first paint. A direct link is always rendered as
 * a fallback for no-JS visitors and for the case where app.cal.com is blocked
 * on a locked-down corporate network — which, given who this site is aimed at,
 * is a real scenario rather than a theoretical one.
 */

const SCRIPT_SRC = 'https://app.cal.com/embed/embed.js'

/** "https://cal.com/amaninikola/30min?x=1" → "amaninikola/30min" */
export function calLinkFrom(url) {
  try {
    const u = new URL(url)
    if (!u.hostname.endsWith('cal.com')) return null
    const path = u.pathname.replace(/^\/+|\/+$/g, '')
    return path || null
  } catch {
    return null
  }
}

function loadCal() {
  if (window.Cal) return Promise.resolve(window.Cal)

  return new Promise((resolve, reject) => {
    // Cal's documented bootstrap: queue calls until embed.js defines the real API.
    ;(function (C, A) {
      const p = (a, ar) => a.q.push(ar)
      const d = C.document
      C.Cal =
        C.Cal ||
        function () {
          const cal = C.Cal
          const ar = arguments
          if (!cal.loaded) {
            cal.ns = {}
            cal.q = cal.q || []
            const s = d.head.appendChild(d.createElement('script'))
            s.src = A
            s.onerror = () => reject(new Error('cal embed script blocked'))
            cal.loaded = true
          }
          if (ar[0] === 'init') {
            const api = function () {
              p(api, arguments)
            }
            const namespace = ar[1]
            api.q = api.q || []
            if (typeof namespace === 'string') {
              cal.ns[namespace] = cal.ns[namespace] || api
              p(cal.ns[namespace], ar)
              p(cal, ['initNamespace', namespace])
            } else p(cal, ar)
            return
          }
          p(cal, ar)
        }
    })(window, SCRIPT_SRC)

    resolve(window.Cal)
  })
}

export default function CalEmbed({ calLink, className = '' }) {
  const ref = useRef(null)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!calLink) return
    let cancelled = false
    const namespace = calLink.replace(/[^a-zA-Z0-9]/g, '-')

    loadCal()
      .then((Cal) => {
        if (cancelled || !Cal) return
        Cal('init', namespace, { origin: 'https://app.cal.com' })
        const { values, leadRef } = bookingPrefill()
        Cal.ns[namespace]('inline', {
          elementOrSelector: ref.current,
          calLink,
          config: {
            layout: 'month_view',
            theme: 'light',
            ...values,
            // Echoed back in the booking webhook payload → links meeting to lead.
            ...(leadRef ? { 'metadata[leadRef]': leadRef } : {}),
            ...Object.fromEntries(Object.entries(values).filter(([k]) => k.startsWith('utm_')).map(([k, v]) => [`metadata[${k}]`, v])),
          },
        })
        Cal.ns[namespace]('on', { action: 'bookingSuccessfulV2', callback: () => reportBooking('calcom') })
        // Older embed versions emit only the v1 event.
        Cal.ns[namespace]('on', { action: 'bookingSuccessful', callback: () => reportBooking('calcom') })
        Cal.ns[namespace]('ui', {
          hideEventTypeDetails: false,
          cssVarsPerTheme: { light: { 'cal-brand': '#1B3BE8' } },
        })
      })
      .catch(() => !cancelled && setFailed(true))

    /* If nothing has rendered into the container, surface the direct link
       rather than leaving the visitor looking at an empty box. */
    const t = setTimeout(() => {
      if (!cancelled && ref.current && ref.current.childElementCount === 0) setFailed(true)
      else if (!cancelled) setReady(true)
    }, 6000)

    return () => {
      cancelled = true
      clearTimeout(t)
      if (ref.current) ref.current.innerHTML = ''
    }
  }, [calLink])

  return (
    <div className={className}>
      <div
        ref={ref}
        className={`overflow-hidden rounded-2xl ${
          failed ? '' : 'min-h-[620px] border border-ink/[.09] bg-white'
        }`}
        style={{ width: '100%' }}
      />

      {failed && (
        <div className="rounded-2xl border border-ink/[.09] bg-canvas p-8">
          <h3 className="font-display text-[18px] font-medium tracking-tighter2">
            The scheduler could not load here.
          </h3>
          <p className="mt-3 text-[14.5px] leading-relaxed text-ink-60">
            Some corporate networks block third-party embeds. Open the booking
            page directly, or email us and we will send times.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={site.bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-white transition-colors hover:bg-[#1b1d22]"
            >
              Open the booking page
            </a>
            <a
              href={`mailto:${site.email}`}
              className="inline-flex h-11 items-center justify-center rounded-full border border-ink/15 px-5 text-sm font-medium text-ink transition-colors hover:border-ink/40"
            >
              {site.email}
            </a>
          </div>
        </div>
      )}

      {!failed && (
        <p className="mt-4 flex items-start gap-2.5 text-[13.5px] leading-relaxed text-ink-60">
          <svg viewBox="0 0 16 16" fill="none" aria-hidden className="mt-[3px] h-3.5 w-3.5 shrink-0 text-signal">
            <path d="M3 8.5 6.2 11.7 13 4.9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Pick a slot and the calendar invite plus the video link reach your inbox
          straight away — no back-and-forth to confirm a time.
        </p>
      )}

      <noscript>
        <p className="mt-4 rounded-xl border border-ink/[.09] bg-canvas p-5 text-[14px] leading-relaxed text-ink-60">
          The scheduler needs JavaScript. Open{' '}
          <a href={site.bookingUrl} className="text-cobalt link-underline">this booking link</a>{' '}
          directly, or email{' '}
          <a href={`mailto:${site.email}`} className="text-cobalt link-underline">{site.email}</a>.
        </p>
      </noscript>
    </div>
  )
}
