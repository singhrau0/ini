/**
 * Build-time prerenderer.
 *
 * Renders each public route to static HTML so that services, proof and contact
 * details are present in the document a crawler or a JavaScript-disabled
 * browser receives — the app then hydrates on top of it.
 *
 * Every page is imported eagerly here on purpose: renderToString cannot
 * suspend on React.lazy, so lazy pages would emit the loading spinner into the
 * static markup instead of their content.
 */
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router'
import AppRoutes from './AppRoutes'

import Home from './pages/Home'
import Solutions from './pages/Solutions'
import SolutionDetail from './pages/SolutionDetail'
import Products from './pages/Products'
import ProductDetail from './pages/ProductDetail'
import RnD from './pages/RnD'
import Portfolio from './pages/Portfolio'
import PortfolioDetail from './pages/PortfolioDetail'
import Team from './pages/Team'
import About from './pages/About'
import Faq from './pages/Faq'
import Security from './pages/Security'
import Insights from './pages/Insights'
import InsightDetail from './pages/InsightDetail'
import Contact from './pages/Contact'
import Book from './pages/Book'
import ThankYou from './pages/ThankYou'
import Careers from './pages/Careers'
import Landing from './pages/Landing'
import Legal from './pages/Legal'
import NotFound from './pages/NotFound'

const P = {
  Home, Solutions, SolutionDetail, Products, ProductDetail, RnD, Portfolio,
  PortfolioDetail, Team, About, Faq, Security, Insights, InsightDetail,
  Contact, Book, ThankYou, Careers, Landing, Legal, NotFound,
}

export function render(url) {
  return renderToString(
    <StaticRouter location={url}>
      <AppRoutes P={P} />
    </StaticRouter>
  )
}
