import { PUBLIC_BRAND } from './brand'

function canonical(path) {
  if (!PUBLIC_BRAND.canonicalBaseUrl) return ''

  return new URL(path, PUBLIC_BRAND.canonicalBaseUrl).toString()
}

function page(path, title, description) {
  return Object.freeze({
    path,
    title,
    description,
    robots: 'index,follow',
    siteName: PUBLIC_BRAND.name,
    canonicalUrl: canonical(path),
  })
}

export const PUBLIC_SEO = Object.freeze({
  '/': page(
    '/',
    `${PUBLIC_BRAND.name} | Digital Shift Handover & Operational Logbook`,
    'Structured digital shift handovers, outstanding-action continuity, safety and equipment context, reporting, and multi-workspace visibility for industrial teams.',
  ),

  '/shift-handover-software': page(
    '/shift-handover-software',
    `Shift Handover Software for Industrial Operations | ${PUBLIC_BRAND.name}`,
    'Digital shift handover software for structured handovers, outstanding actions, safety and equipment context, reporting and operational continuity.',
  ),

  '/industries/mining': page(
    '/industries/mining',
    `Mining Shift Handover Software | ${PUBLIC_BRAND.name}`,
    'Structured digital shift handovers for mining and quarry operations, including open actions, safety and site context, equipment status and reporting.',
  ),

  '/industries/manufacturing': page(
    '/industries/manufacturing',
    `Manufacturing Shift Handover Software | ${PUBLIC_BRAND.name}`,
    'Digital shift handover for manufacturing teams covering production status, quality issues, equipment and maintenance context, materials, safety and carry-over actions.',
  ),

  '/templates/manufacturing-shift-handover-checklist': page(
    '/templates/manufacturing-shift-handover-checklist',
    `Free Manufacturing Shift Handover Checklist | ${PUBLIC_BRAND.name}`,
    'Download a free manufacturing shift handover checklist for production status, quality holds, equipment faults, maintenance, changeovers, materials, safety and open actions.',
  ),

  '/templates/shift-handover-template': page(
    '/templates/shift-handover-template',
    `Free Industrial Shift Handover Template | ${PUBLIC_BRAND.name}`,
    'A practical industrial shift handover structure covering operating state, safety, equipment, outstanding actions, ownership, next-shift instructions and acknowledgment.',
  ),

  '/guides/shift-handover-best-practices': page(
    '/guides/shift-handover-best-practices',
    `Shift Handover Best Practices for Industrial Teams | ${PUBLIC_BRAND.name}`,
    'Practical shift handover principles for preparation, information exchange, cross-checking, unfinished-work ownership and operational continuity.',
  ),

  '/guides/excel-vs-digital-shift-handover': page(
    '/guides/excel-vs-digital-shift-handover',
    `Excel vs Digital Shift Handover Software | ${PUBLIC_BRAND.name}`,
    'Compare Excel shift handover templates with live digital handover software, including when spreadsheets are enough and when operational continuity needs more structure.',
  ),

  '/tools/shift-handover-readiness-score': page(
    '/tools/shift-handover-readiness-score',
    `Free Shift Handover Readiness Score | ${PUBLIC_BRAND.name}`,
    'Assess ten practical shift-handover continuity controls covering written records, cross-checking, outstanding work, ownership, safety, equipment and searchable history.',
  ),

  '/security': page(
    '/security',
    `Security & Access Controls | ${PUBLIC_BRAND.name}`,
    'Learn about tenant isolation, role-based access, authenticated invitation acceptance, viewer read-only controls and workspace separation.',
  ),

  '/about': page(
    '/about',
    `About ${PUBLIC_BRAND.name} | Operational Continuity Software`,
    `Learn why ${PUBLIC_BRAND.name} is being built: clearer, more structured industrial shift transitions without enterprise implementation complexity.`,
  ),
})

export const PUBLIC_PRERENDER_ROUTES = Object.freeze(
  Object.keys(PUBLIC_SEO),
)

export function getPublicSeo(path) {
  return PUBLIC_SEO[path] || null
}