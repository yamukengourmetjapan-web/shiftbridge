import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { Routes, StaticRouter } from 'react-router-dom'
import { createPublicRouteTree } from './routes/publicRouteTree'
import {
  getPublicSeo,
  PUBLIC_PRERENDER_ROUTES,
} from './config/publicSeo'

export { PUBLIC_PRERENDER_ROUTES }

export function render(url) {
  const seo = getPublicSeo(url)

  if (!seo) {
    throw new Error(`No public SEO configuration exists for ${url}`)
  }

  const routeTree = createPublicRouteTree()

  const appHtml = renderToString(
    createElement(
      StaticRouter,
      { location: url },
      createElement(Routes, null, routeTree),
    ),
  )

  return {
    appHtml,
    seo,
  }
}