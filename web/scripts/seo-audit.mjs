import { loadEnv } from 'vite'
import {
  access,
  readFile,
} from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const dist = path.join(root, 'dist')

const loadedViteEnv = loadEnv(
  'production',
  root,
  'VITE_',
)

const siteUrl = (
  process.env.VITE_PUBLIC_SITE_URL ||
  loadedViteEnv.VITE_PUBLIC_SITE_URL ||
  ''
).trim()

const expectedRoutes = [
  '/',
  '/shift-handover-software',
  '/industries/mining',
  '/industries/manufacturing',
  '/templates/shift-handover-template',
  '/templates/manufacturing-shift-handover-checklist',
  '/guides/shift-handover-best-practices',
  '/guides/excel-vs-digital-shift-handover',
  '/tools/shift-handover-readiness-score',
  '/security',
  '/about',
]

function routeFile(route) {
  if (route === '/') {
    return path.join(dist, 'index.html')
  }

  return path.join(
    dist,
    ...route.split('/').filter(Boolean),
    'index.html',
  )
}

function countMatches(text, expression) {
  return [...text.matchAll(expression)].length
}

function extractAnchorLinks(html) {
  return [
    ...html.matchAll(
      /<a\b[^>]*href="([^"]+)"/gi,
    ),
  ].map((match) => match[1])
}

async function exists(file) {
  try {
    await access(file)
    return true
  } catch {
    return false
  }
}

const failures = []

function pass(message) {
  console.log(`PASS : ${message}`)
}

function fail(message) {
  failures.push(message)
  console.log(`FAIL : ${message}`)
}

const publicHtml = new Map()

for (const route of expectedRoutes) {
  const file = routeFile(route)

  if (!(await exists(file))) {
    fail(`${route} prerender file missing`)
    continue
  }

  const html = await readFile(
    file,
    'utf8',
  )

  publicHtml.set(
    route,
    html,
  )

  const titleCount = countMatches(
    html,
    /<title\b[^>]*>[\s\S]*?<\/title>/gi,
  )

  const descriptionCount = countMatches(
    html,
    /<meta\b[^>]*name="description"[^>]*>/gi,
  )

  const h1Count = countMatches(
    html,
    /<h1\b[^>]*>/gi,
  )

  const canonicalCount = countMatches(
    html,
    /<link\b[^>]*rel="canonical"[^>]*>/gi,
  )

  const hasIndexFollow =
    /<meta\b[^>]*name="robots"[^>]*content="index,follow"[^>]*>/i
      .test(html)

  const hasNoIndex =
    /<meta\b[^>]*name="robots"[^>]*content="[^"]*noindex/i
      .test(html)

  if (titleCount === 1) {
    pass(`${route} unique title`)
  } else {
    fail(`${route} title count ${titleCount}`)
  }

  if (descriptionCount === 1) {
    pass(`${route} unique meta description`)
  } else {
    fail(`${route} description count ${descriptionCount}`)
  }

  if (h1Count === 1) {
    pass(`${route} single H1`)
  } else {
    fail(`${route} H1 count ${h1Count}`)
  }

  if (hasIndexFollow && !hasNoIndex) {
    pass(`${route} indexable metadata`)
  } else {
    fail(`${route} indexability metadata`)
  }


  if (siteUrl) {
    const expectedCanonical =
      new URL(route, siteUrl).toString()

    if (
      canonicalCount === 1 &&
      html.includes(
        `rel="canonical" href="${expectedCanonical}"`,
      )
    ) {
      pass(`${route} self canonical`)
    } else {
      fail(`${route} canonical mismatch`)
    }
  } else if (canonicalCount === 0) {
    pass(`${route} canonical safely deferred`)
  } else {
    fail(`${route} unexpected canonical before hostname lock`)
  }
}

const knownRoutes =
  new Set(expectedRoutes)

for (const [route, html] of publicHtml) {
  const links = extractAnchorLinks(html)

  for (const href of links) {
    if (
      href.startsWith('http://') ||
      href.startsWith('https://') ||
      href.startsWith('mailto:') ||
      href.startsWith('#')
    ) {
      continue
    }

    const clean = href.split('?')[0].split('#')[0]

    if (
      clean === '/login' ||
      clean === '/app' ||
      clean.startsWith('/app/')
    ) {
      continue
    }

    if (clean.startsWith('/downloads/')) {
      const downloadFile = path.join(
        dist,
        clean.replace(/^\//, ''),
      )

      if (await exists(downloadFile)) {
        pass(`${route} download exists -> ${clean}`)
      } else {
        fail(`${route} broken download -> ${clean}`)
      }

      continue
    }

    if (knownRoutes.has(clean)) {
      continue
    }

    fail(`${route} unknown internal link -> ${clean}`)
  }
}

const appShell = await readFile(
  path.join(dist, 'app-shell.html'),
  'utf8',
)

if (
  appShell.includes(
    'name="robots" content="noindex,nofollow"',
  )
) {
  pass('private app shell noindex')
} else {
  fail('private app shell noindex missing')
}

const headers = await readFile(
  path.join(dist, '_headers'),
  'utf8',
)

for (const privatePath of [
  '/login',
  '/app',
  '/app/*',
]) {
  if (
    headers.includes(privatePath) &&
    headers.includes('X-Robots-Tag: noindex, nofollow')
  ) {
    pass(`${privatePath} X-Robots-Tag configured`)
  } else {
    fail(`${privatePath} X-Robots-Tag missing`)
  }
}

if (
  headers.includes('/downloads/*') &&
  headers.includes('X-Robots-Tag: noindex')
) {
  pass('download landing consolidation header')
} else {
  fail('download noindex header missing')
}

const robots = await readFile(
  path.join(dist, 'robots.txt'),
  'utf8',
)

if (
  robots.includes('User-agent: *') &&
  robots.includes('Allow: /') &&
  !robots.includes('Disallow: /app') &&
  !robots.includes('Disallow: /login')
) {
  pass('robots crawl policy')
} else {
  fail('robots crawl policy')
}


const sitemapFile = path.join(
  dist,
  'sitemap.xml',
)

if (siteUrl) {
  if (!(await exists(sitemapFile))) {
    fail('sitemap missing in launch mode')
  } else {
    const sitemap = await readFile(
      sitemapFile,
      'utf8',
    )

    for (const route of expectedRoutes) {
      const expected =
        new URL(route, siteUrl).toString()

      if (
        sitemap.includes(
          `<loc>${expected}</loc>`,
        )
      ) {
        pass(`sitemap route ${route}`)
      } else {
        fail(`sitemap missing ${route}`)
      }
    }
  }

  const sitemapUrl =
    new URL(
      '/sitemap.xml',
      siteUrl,
    ).toString()

  if (
    robots.includes(
      `Sitemap: ${sitemapUrl}`,
    )
  ) {
    pass('robots sitemap declaration')
  } else {
    fail('robots sitemap declaration missing')
  }
} else {

  if (!(await exists(sitemapFile))) {
    pass('sitemap safely deferred')
  } else {
    fail('sitemap exists before hostname lock')
  }

  if (!robots.includes('Sitemap: http')) {
    pass('robots sitemap safely deferred')
  } else {
    fail('robots contains premature sitemap URL')
  }
}

const notFound = await readFile(
  path.join(dist, '404.html'),
  'utf8',
)

if (
  notFound.includes(
    'name="robots" content="noindex,nofollow"',
  ) &&
  notFound.includes('<h1>Page not found</h1>')
) {
  pass('404 noindex page')
} else {
  fail('404 hardening')
}

const redirects = await readFile(
  path.join(dist, '_redirects'),
  'utf8',
)

if (
  redirects.includes(
    '/app                 /app-shell.html   200',
  ) &&
  redirects.includes(
    '/app/*               /app-shell.html   200',
  ) &&
  redirects.includes(
    '/login               /app-shell.html   200',
  ) &&
  redirects.includes(
    '/*                   /404.html         404',
  )
) {
  pass('Netlify route architecture')
} else {
  fail('Netlify redirects architecture')
}

console.log('')
console.log('============================================')
console.log(' TECHNICAL SEO AUDIT')
console.log('============================================')
console.log(`PUBLIC ROUTES : ${expectedRoutes.length}`)
console.log(`FAILURES      : ${failures.length}`)

if (siteUrl) {
  console.log(`LAUNCH MODE   : ACTIVE`)
  console.log(`PUBLIC URL    : ${siteUrl}`)
} else {
  console.log('LAUNCH MODE   : DEFERRED / SAFE')
  console.log('PUBLIC URL    : NOT LOCKED')
}

if (failures.length > 0) {
  console.log('')
  failures.forEach(
    (failure) =>
      console.log(` - ${failure}`),
  )

  process.exit(1)
}

console.log('AUDIT         : PASS')