import {
  mkdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const distDir = path.join(root, 'dist')
const temporaryDir = path.join(root, '.prerender')
const serverEntry = path.join(
  temporaryDir,
  'server',
  'entry-server.js',
)

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function stripPageMetadata(html) {
  return html
    .replace(
      /<title(?:\s[^>]*)?>[\s\S]*?<\/title>/gi,
      '',
    )
    .replace(
      /<meta\b[^>]*(?:name|property)=["'](?:description|robots|og:type|og:title|og:description|og:site_name|og:url|twitter:card|twitter:title|twitter:description)["'][^>]*\/?>/gi,
      '',
    )
    .replace(
      /<link\b[^>]*rel=["']canonical["'][^>]*\/?>/gi,
      '',
    )
}

function removeExistingManagedHead(html) {
  return html
    .replace(
      /<title(?:\s[^>]*)?>[\s\S]*?<\/title>/gi,
      '',
    )
    .replace(
      /<meta\b[^>]*(?:name|property)=["'](?:description|robots|og:type|og:title|og:description|og:site_name|og:url|twitter:card|twitter:title|twitter:description)["'][^>]*\/?>/gi,
      '',
    )
    .replace(
      /<link\b[^>]*rel=["']canonical["'][^>]*\/?>/gi,
      '',
    )
}

function makeHead(seo) {
  const tags = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}">`,
    `<meta name="robots" content="${escapeHtml(seo.robots)}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${escapeHtml(seo.title)}">`,
    `<meta property="og:description" content="${escapeHtml(seo.description)}">`,
    `<meta property="og:site_name" content="${escapeHtml(seo.siteName)}">`,
    '<meta name="twitter:card" content="summary">',
    `<meta name="twitter:title" content="${escapeHtml(seo.title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(seo.description)}">`,
  ]

  if (seo.canonicalUrl) {
    tags.push(
      `<link rel="canonical" href="${escapeHtml(seo.canonicalUrl)}">`,
      `<meta property="og:url" content="${escapeHtml(seo.canonicalUrl)}">`,
    )
  }

  return `\n    ${tags.join('\n    ')}\n  `
}

function injectHead(template, seo) {
  const cleaned = removeExistingManagedHead(template)

  if (!cleaned.includes('</head>')) {
    throw new Error('Client template is missing </head>')
  }

  return cleaned.replace(
    '</head>',
    `${makeHead(seo)}</head>`,
  )
}

function injectRoot(template, appHtml) {
  const emptyRoot =
    /<div\s+id=["']root["']\s*>\s*<\/div>/i

  if (!emptyRoot.test(template)) {
    throw new Error(
      'Client template does not contain an empty #root element',
    )
  }

  return template.replace(
    emptyRoot,
    `<div id="root">${stripPageMetadata(appHtml)}</div>`,
  )
}

function outputFileForRoute(route) {
  if (route === '/') {
    return path.join(distDir, 'index.html')
  }

  const segments = route
    .split('/')
    .filter(Boolean)

  return path.join(
    distDir,
    ...segments,
    'index.html',
  )
}

function makePrivateShell(template) {
  let shell = removeExistingManagedHead(template)

  shell = shell.replace(
    '</head>',
    [
      '    <title>ShiftBridge Web</title>',
      '    <meta name="robots" content="noindex,nofollow">',
      '  </head>',
    ].join('\n'),
  )

  return shell
}

function buildSitemap(pages) {
  const urls = pages
    .filter(
      ({ seo }) =>
        seo.robots.includes('index') &&
        !seo.robots.includes('noindex') &&
        seo.canonicalUrl,
    )
    .map(
      ({ seo }) =>
        `  <url><loc>${escapeXml(seo.canonicalUrl)}</loc></url>`,
    )
    .join('\n')

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urls,
    '</urlset>',
    '',
  ].join('\n')
}

function buildRobots(siteBaseUrl) {
  const lines = [
    'User-agent: *',
    'Allow: /',
    '',
  ]

  if (siteBaseUrl) {
    lines.push(
      `Sitemap: ${new URL('/sitemap.xml', siteBaseUrl).toString()}`,
      '',
    )
  } else {
    lines.push(
      '# Sitemap intentionally omitted until VITE_PUBLIC_SITE_URL is locked.',
      '',
    )
  }

  return lines.join('\n')
}

async function main() {
  const baseTemplate = await readFile(
    path.join(distDir, 'index.html'),
    'utf8',
  )

  const serverUrl = pathToFileURL(serverEntry)

  serverUrl.searchParams.set(
    'build',
    String(Date.now()),
  )

  const {
    render,
    PUBLIC_PRERENDER_ROUTES,
  } = await import(serverUrl.href)

  const privateShell = makePrivateShell(baseTemplate)

  await writeFile(
    path.join(distDir, 'app-shell.html'),
    privateShell,
    'utf8',
  )

  console.log('PRIVATE APP SHELL : PASS')

  const renderedPages = []

  for (const route of PUBLIC_PRERENDER_ROUTES) {
    const { appHtml, seo } = render(route)

    let html = injectHead(
      baseTemplate,
      seo,
    )

    html = injectRoot(
      html,
      appHtml,
    )

    const output = outputFileForRoute(route)

    await mkdir(
      path.dirname(output),
      {
        recursive: true,
      },
    )

    await writeFile(
      output,
      html,
      'utf8',
    )

    renderedPages.push({
      route,
      seo,
    })

    console.log(
      `PRERENDER PASS    : ${route} -> ${path.relative(root, output)}`,
    )
  }

  const rootPage = renderedPages.find(
    ({ route }) => route === '/',
  )

  const siteBaseUrl =
    rootPage?.seo?.canonicalUrl || ''

  await writeFile(
    path.join(distDir, 'robots.txt'),
    buildRobots(siteBaseUrl),
    'utf8',
  )

  if (siteBaseUrl) {
    await writeFile(
      path.join(distDir, 'sitemap.xml'),
      buildSitemap(renderedPages),
      'utf8',
    )

    console.log('CANONICAL MODE     : ACTIVE')
    console.log('SITEMAP            : GENERATED')
  } else {
    await rm(
      path.join(distDir, 'sitemap.xml'),
      {
        force: true,
      },
    )

    console.log('CANONICAL MODE     : DEFERRED')
    console.log('SITEMAP            : DEFERRED')
  }

  console.log('ROBOTS BUILD       : PASS')
}

try {
  await main()
} finally {
  await rm(
    temporaryDir,
    {
      recursive: true,
      force: true,
    },
  )
}