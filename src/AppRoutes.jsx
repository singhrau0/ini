import { Routes, Route } from 'react-router-dom'
import Layout from './components/layout/Layout'

/**
 * The single route tree, shared by the client app and the build-time
 * prerenderer.
 *
 * `P` is a map of page components. The client (src/App.jsx) passes lazily
 * loaded ones so the bundle stays split; the prerenderer
 * (src/entry-prerender.jsx) passes eagerly imported ones, because
 * renderToString cannot suspend on React.lazy and would otherwise emit the
 * loading spinner into every static page.
 *
 * Keep this in sync with src/data/routes.js — scripts/postbuild.mjs fails the
 * build if a public route prerenders to an empty shell.
 */
export default function AppRoutes({ P }) {
  return (
    <Routes>
      {/* Unlisted paid-campaign landing page — outside the main layout,
          no navigation, no footer links, noindex. */}
      <Route path="/lp/private-ai" element={<P.Landing />} />

      <Route element={<Layout />}>
        <Route index element={<P.Home />} />
        <Route path="solutions" element={<P.Solutions />} />
        <Route path="solutions/:slug" element={<P.SolutionDetail />} />
        <Route path="products" element={<P.Products />} />
        <Route path="products/:slug" element={<P.ProductDetail />} />
        <Route path="rnd" element={<P.RnD />} />
        <Route path="portfolio" element={<P.Portfolio />} />
        <Route path="portfolio/:slug" element={<P.PortfolioDetail />} />
        <Route path="team" element={<P.Team />} />
        <Route path="about" element={<P.About />} />
        <Route path="faq" element={<P.Faq />} />
        <Route path="security" element={<P.Security />} />
        <Route path="insights" element={<P.Insights />} />
        <Route path="insights/:slug" element={<P.InsightDetail />} />
        <Route path="contact" element={<P.Contact />} />
        <Route path="book" element={<P.Book />} />
        <Route path="thank-you" element={<P.ThankYou />} />
        <Route path="careers" element={<P.Careers />} />
        <Route path="privacy" element={<P.Legal kind="privacy" />} />
        <Route path="terms" element={<P.Legal kind="terms" />} />
        <Route path="*" element={<P.NotFound />} />
      </Route>
    </Routes>
  )
}
