import { PUBLIC_BRAND } from '../../config/brand'
import { getPublicSeo } from '../../config/publicSeo'

function PageMeta({
  title,
  description,
  path = '/',
  robots = 'index,follow',
}) {
  const configured = getPublicSeo(path)

  const effectiveTitle = configured?.title || title
  const effectiveDescription = configured?.description || description
  const effectiveRobots = configured?.robots || robots

  const canonicalUrl = PUBLIC_BRAND.canonicalBaseUrl
    ? new URL(path, PUBLIC_BRAND.canonicalBaseUrl).toString()
    : ''

  return (
    <>
      <title>{effectiveTitle}</title>

      <meta
        name="description"
        content={effectiveDescription}
      />

      <meta
        name="robots"
        content={effectiveRobots}
      />

      <meta property="og:type" content="website" />
      <meta property="og:title" content={effectiveTitle} />
      <meta
        property="og:description"
        content={effectiveDescription}
      />
      <meta
        property="og:site_name"
        content={PUBLIC_BRAND.name}
      />

      <meta name="twitter:card" content="summary" />
      <meta
        name="twitter:title"
        content={effectiveTitle}
      />
      <meta
        name="twitter:description"
        content={effectiveDescription}
      />

      {canonicalUrl ? (
        <>
          <link rel="canonical" href={canonicalUrl} />
          <meta property="og:url" content={canonicalUrl} />
        </>
      ) : null}
    </>
  )
}

export default PageMeta