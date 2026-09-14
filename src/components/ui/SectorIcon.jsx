/**
 * Line icons for the eight sectors on the homepage.
 *
 * Drawn on a shared 24x24 grid with a 1.5 stroke so they sit together as one
 * set. Keyed by the `icon` field in src/data/industries.js; an unknown key
 * falls back to a neutral mark rather than rendering nothing.
 */
const paths = {
  lending: (
    <>
      <path d="M3 9.5 12 4l9 5.5" />
      <path d="M5 10v9h14v-9" />
      <path d="M9 19v-5h6v5" />
    </>
  ),
  wealth: (
    <>
      <path d="M4 19V5" />
      <path d="M4 19h16" />
      <path d="m8 15 3.5-4 3 2.5L20 8" />
    </>
  ),
  insurance: (
    <>
      <path d="M12 3.5 5 6.2v5.1c0 4.1 2.8 7.9 7 9.2 4.2-1.3 7-5.1 7-9.2V6.2Z" />
      <path d="m9 12 2.2 2.2L15.5 10" />
    </>
  ),
  gcc: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17" />
      <path d="M12 3.5c2.2 2.4 3.4 5.4 3.4 8.5S14.2 18.1 12 20.5c-2.2-2.4-3.4-5.4-3.4-8.5S9.8 5.9 12 3.5Z" />
    </>
  ),
  payments: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2.5" />
      <path d="M3 10.5h18" />
      <path d="M7 14.5h3" />
    </>
  ),
  pharma: (
    <>
      <path d="M9 3h6" />
      <path d="M10 3v5.2L5.8 17A2.6 2.6 0 0 0 8.1 21h7.8a2.6 2.6 0 0 0 2.3-4L14 8.2V3" />
      <path d="M7.6 14h8.8" />
    </>
  ),
  itservices: (
    <>
      <path d="m8.5 9-3.5 3 3.5 3" />
      <path d="m15.5 9 3.5 3-3.5 3" />
      <path d="m13.5 6-3 12" />
    </>
  ),
  manufacturing: (
    <>
      <path d="M3 20V10l5 3.2V10l5 3.2V10l5 3.2V20Z" />
      <path d="M6.5 4h3l.4 6" />
    </>
  ),
}

export default function SectorIcon({ name, className = '' }) {
  const d = paths[name]
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      {d || <circle cx="12" cy="12" r="8.5" />}
    </svg>
  )
}
