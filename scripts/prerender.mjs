import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { renderSite } from '../node_modules/.cache/karo-ssr/entry-server.js'
import { defaultSchoolEmail, defaultSchoolPhone, instagramUrl, schoolName, siteDescription, siteTitle } from '../src/site-copy.js'

const project = new URL('../', import.meta.url)
const dist = new URL('dist/', project)
const { SITE_URL, VITE_SCHOOL_EMAIL, VITE_SCHOOL_PHONE } = loadEnv('production', fileURLToPath(project), ['SITE_', 'VITE_SCHOOL_'])
const site = SITE_URL ? new URL(SITE_URL) : null
if (site && (site.protocol !== 'https:' || site.href !== site.origin + '/')) {
  throw new Error('SITE_URL must be the public HTTPS origin, without credentials, a path, query or fragment.')
}

const url = site?.href
const logo = site ? new URL('/branding/karo-logo.png', site).href : undefined
const school = {
  '@type': 'EducationalOrganization',
  '@id': site ? new URL('#szkola', site).href : undefined,
  name: schoolName,
  description: siteDescription,
  url,
  logo,
  areaServed: { '@type': 'City', name: 'Zielona Góra' },
  telephone: (VITE_SCHOOL_PHONE?.trim() || defaultSchoolPhone).replace(/[^0-9+]/g, ''),
  email: VITE_SCHOOL_EMAIL?.trim() || defaultSchoolEmail,
  sameAs: [instagramUrl],
}
const website = {
  '@type': 'WebSite',
  '@id': site ? new URL('#witryna', site).href : undefined,
  name: schoolName,
  url,
  inLanguage: 'pl-PL',
  publisher: { '@id': school['@id'] },
}

function escapeMarkup(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

const structuredData = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': url ? [school, website] : [school],
}).replace(/</g, '\\u003c')

const metadata = [
  `<title>${escapeMarkup(siteTitle)}</title>`,
  `<meta name="description" content="${escapeMarkup(siteDescription)}" />`,
  '<meta property="og:type" content="website" />',
  '<meta property="og:locale" content="pl_PL" />',
  `<meta property="og:site_name" content="${escapeMarkup(schoolName)}" />`,
  `<meta property="og:title" content="${escapeMarkup(siteTitle)}" />`,
  `<meta property="og:description" content="${escapeMarkup(siteDescription)}" />`,
  ...(url ? [
    `<link rel="canonical" href="${escapeMarkup(url)}" />`,
    `<meta property="og:url" content="${escapeMarkup(url)}" />`,
    `<meta property="og:image" content="${escapeMarkup(logo)}" />`,
    '<meta property="og:image:width" content="1881" />',
    '<meta property="og:image:height" content="836" />',
    '<meta property="og:image:alt" content="Logo szkoły jazdy Karo" />',
    '<meta name="twitter:card" content="summary_large_image" />',
  ] : []),
  `<script type="application/ld+json">${structuredData}</script>`,
]

const index = new URL('index.html', dist)
const template = await readFile(index, 'utf8')
const metadataMarker = '<!--site-metadata-->'
const root = '<div id="root"></div>'
if (!template.includes(metadataMarker) || !template.includes(root)) {
  throw new Error('The landing page template is missing its metadata marker or React root.')
}

const sitemapUrl = site ? new URL('/sitemap.xml', site).href : null
const robots = 'User-agent: *\nDisallow:\n' + (sitemapUrl ? `\nSitemap: ${sitemapUrl}\n` : '')
const output = [
  writeFile(index, template
    .replace(metadataMarker, () => metadata.join('\n    '))
    .replace(root, () => `<div id="root">${renderSite()}</div>`)),
  writeFile(new URL('robots.txt', dist), robots),
]
if (url) {
  output.push(writeFile(new URL('sitemap.xml', dist), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${escapeMarkup(url)}</loc></url>`,
    '</urlset>',
    '',
  ].join('\n')))
}
await Promise.all(output)
