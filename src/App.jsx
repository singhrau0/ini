import { Suspense, lazy } from 'react'
import AppRoutes from './AppRoutes'
import Home from './pages/Home'
import { useSmoothScroll } from './hooks/useSmoothScroll'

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

export default function App() {
  useSmoothScroll()

  return (
    <Suspense fallback={<Loading />}>
      <AppRoutes P={P} />
    </Suspense>
  )
}
