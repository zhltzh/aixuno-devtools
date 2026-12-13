// Inject full Open Graph + Twitter Card blocks into every page of Aixuno Devtools.
// Idempotent: removes existing og:/twitter: meta tags first, then inserts a unified block.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const siteDir = join(root, '..')
const BASE = 'https://devtools.aixuno.com'
const OG_IMAGE = `${BASE}/og.png`
const SITE_NAME = 'Aixuno Devtools'

const htmlFiles = readdirSync(siteDir).filter((f) => f.endsWith('.html'))
let changed = 0

for (const file of htmlFiles) {
  const path = join(siteDir, file)
  let html = readFileSync(path, 'utf8')

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/)
  const descMatch = html.match(/<meta\s+name="description"\s+content="([\s\S]*?)"\s*\/??>/)
  if (!titleMatch || !descMatch) {
    console.log(`skip (no title/desc): ${file}`)
    continue
  }
  const title = titleMatch[1].trim()
  const desc = descMatch[1].trim()
  const url = file === 'index.html' ? `${BASE}/` : `${BASE}/${file}`

  // Remove existing og:/twitter: meta lines (any order, multiline)
  const before = html
  html = html.replace(/^\s*<meta\s+(?:property|name)="(?:og:|twitter:)[^"]*"[^>]*\/?>\s*\r?\n?/gm, '')

  const block = [
    '    <meta property="og:type" content="website" />',
    `    <meta property="og:site_name" content="${SITE_NAME}" />`,
    `    <meta property="og:title" content="${title}" />`,
    `    <meta property="og:description" content="${desc}" />`,
    `    <meta property="og:url" content="${url}" />`,
    `    <meta property="og:image" content="${OG_IMAGE}" />`,
    '    <meta property="og:image:width" content="1200" />',
    '    <meta property="og:image:height" content="630" />',
    '    <meta name="twitter:card" content="summary_large_image" />',
    `    <meta name="twitter:title" content="${title}" />`,
    `    <meta name="twitter:description" content="${desc}" />`,
    `    <meta name="twitter:image" content="${OG_IMAGE}" />`,
  ].join('\n')

  // Insert right after the description meta line
  const descLine = html.match(/^[ \t]*<meta\s+name="description"[^>]*\/??>/m)
  if (descLine) {
    html = html.replace(descLine[0], `${descLine[0]}\n${block}`)
  } else {
    html = html.replace('</head>', `${block}\n  </head>`)
  }

  if (html !== before) {
    writeFileSync(path, html)
    changed++
  }
}
console.log(`social cards injected into ${changed}/${htmlFiles.length} pages`)
