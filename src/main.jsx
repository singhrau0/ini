import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles/index.css'

const container = document.getElementById('root')

const tree = (
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
)

/* scripts/postbuild.mjs prerenders every route's markup into #root. That
   markup exists for crawlers, link unfurlers and visitors without JavaScript
   — it is deliberately NOT hydrated.
 *
 * Hydration was tried and rejected: an exact server/client match is not
 * achievable here without ongoing fragility. The page renders an animating
 * canvas, framer-motion initial styles, locale-formatted dates (Node and the
 * browser disagree on ICU output) and code-split routes whose Suspense
 * fallback renders before the real page. React fell back to client rendering
 * anyway (errors #418/#423), so we do it deliberately and predictably instead.
 *
 * The cost is one re-render of markup the browser already painted. The
 * benefit is that no future `motion` prop or date format can silently break
 * the page. Content still paints early, and every element framer-motion
 * starts at opacity:0 is invisible in the prerendered markup too, so the
 * handover is not visible to the user. */
// CloudFront's S3 REST origin does not resolve directory index documents.
// Its error fallback serves this app for campaign folder URLs. Navigate to
// the real object before rendering the route tree, preserving attribution.
const campaignPath = window.location.pathname.replace(/\/+$/, '')
if (['/lp/generic', '/lp/security-focus', '/lp/thank-you', '/admin'].includes(campaignPath)) {
  window.location.replace(`${campaignPath}/index.html${window.location.search}${window.location.hash}`)
} else {
  createRoot(container).render(tree)
}
