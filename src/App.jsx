import { Suspense, lazy, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import AppRoutes from './AppRoutes'
import Home from './pages/Home'
import { useSmoothScroll } from './hooks/useSmoothScroll'
import { bindClickTracking, captureAttribution, trackPageView } from './lib/analytics'
import { mountConsentBanner } from './lib/consent'

/* Home is eager — it is the most common entry point and the prerendered
   markup we hydrate. Everything else is code-split. */
const P = {
  Home,
  Solutions: lazy(() => import('./pages/Solutions')),
  SolutionDetail: lazy(() => import('./pages/SolutionDetail')),
  Products: lazy(() => import('./pages/Products')),
  ProductDetail: lazy(() => import('./pages/ProductDetail')),
  RnD: lazy(() => import('./pages/RnD')),
  Portfolio: lazy(() => import('./pages/Portfolio')),
  PortfolioDetail: lazy(() => import('./pages/PortfolioDetail')),
  Team: lazy(() => import('./pages/Team')),
  About: lazy(() => import('./pages/About')),
  Faq: lazy(() => import('./pages/Faq')),
  Security: lazy(() => import('./pages/Security')),
  Insights: lazy(() => import('./pages/Insights')),
  InsightDetail: lazy(() => import('./pages/InsightDetail')),
  Contact: lazy(() => import('./pages/Contact')),
  Book: lazy(() => import('./pages/Book')),
  ThankYou: lazy(() => import('./pages/ThankYou')),
  Careers: lazy(() => import('./pages/Careers')),
  Landing: lazy(() => import('./pages/Landing')),
  Legal: lazy(() => import('./pages/Legal')),
  NotFound: lazy(() => import('./pages/NotFound')),
}

const Loading = () => (
  <div className="flex min-h-[70vh] items-center justify-center">
    <div className="h-5 w-5 animate-spin rounded-full border-2 border-ink/15 border-t-ink/60" />
  </div>
)

/* Marketing runtime: attribution, consent bar, delegated click events and a
   virtual page view per client-side route change (the first page view comes
   from GTM's own page-load trigger, so it is not repeated here). */
function useMarketing() {
  const { pathname } = useLocation()
  const first = useRef(true)
  useEffect(() => {
    captureAttribution()
    bindClickTracking()
    // Let the page paint first; the bar is not urgent.
    const t = setTimeout(() => mountConsentBanner(), 1200)
    // An enquiry that could not be delivered earlier is resent quietly.
    let pending = false
    try { pending = (JSON.parse(localStorage.getItem('inikola.leads') || '[]') || []).length > 0 } catch { /* blocked */ }
    if (pending) import('./lib/leads').then((m) => m.resendPending()).catch(() => {})
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    if (first.current) { first.current = false; return }
    // Wait a tick so the route's <Seo> has set document.title.
    const t = setTimeout(() => trackPageView(pathname), 50)
    return () => clearTimeout(t)
  }, [pathname])
}

export default function App() {
  useSmoothScroll()
  useMarketing()

  return (
    <Suspense fallback={<Loading />}>
      <AppRoutes P={P} />
    </Suspense>
  )
}
