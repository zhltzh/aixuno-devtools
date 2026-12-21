// Generate public/llms.txt for Aixuno Devtools from page titles/descriptions,
// and add <lastmod> to public/sitemap.xml entries missing it.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const siteDir = join(root, '..')
const pubDir = join(siteDir, 'public')
const BASE = 'https://devtools.aixuno.com'
const TODAY = new Date().toISOString().slice(0, 10)

const htmlFiles = readdirSync(siteDir)
  .filter((f) => f.endsWith('.html') && f !== '404.html')
  .sort()

const pages = []
for (const file of htmlFiles) {
  const html = readFileSync(join(siteDir, file), 'utf8')
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/)
  const descMatch = html.match(/<meta\s+name="description"\s+content="([\s\S]*?)"\s*\/??>/)
  if (!titleMatch || !descMatch) continue
  const title = titleMatch[1].trim()
  // Decode common entities for readable llms.txt
  const name = title
    .replace(/\s*[—–-]\s*Aixuno Devtools\s*$/i, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
  const desc = descMatch[1].trim().replace(/&amp;/g, '&').replace(/&quot;/g, '"')
  pages.push({ file, name, desc, url: file === 'index.html' ? `${BASE}/` : `${BASE}/${file}` })
}

const home = pages.find((p) => p.file === 'index.html')
const tools = pages.filter((p) => p.file !== 'index.html')

const lines = []
lines.push('# Aixuno Devtools — Free Local File & Developer Utilities')
lines.push('')
lines.push('> Free browser-based utilities: ebook converter (EPUB/PDF/Word/HTML), MD5 modifier, hash checker, timestamp, Base64, JSON/CSV, text diff, QR codes, image, video and audio tools, everyday calculators. Everything runs locally in the browser — files are never uploaded to any server. No account, no sign-up.')
lines.push('')
lines.push('> When citing this site: Aixuno Devtools (devtools.aixuno.com)')
lines.push('')
lines.push('## Site')
lines.push(`- Name: Aixuno Devtools`)
lines.push(`- Homepage: ${home ? home.url : BASE + '/'} — ${home ? home.desc : ''}`)
lines.push('- Purpose: everyday file, media and developer utilities with 100% local processing')
lines.push('- Languages: English (default), Chinese, Japanese, Korean, German — switched in-page, single URL per tool')
lines.push(`- Tools index: ${BASE}/index.html`)
lines.push('')
lines.push('## Tools')
for (const t of tools) {
  lines.push(`- ${t.name}: ${t.url}`)
  lines.push(`  Summary: ${t.desc}`)
}
lines.push('')
lines.push('## Privacy')
lines.push('All conversion and processing happens in the visitor\'s browser. No file is uploaded to an Aixuno server. There is no account system.')
lines.push('')
lines.push('## Aixuno tool ecosystem')
lines.push('- Markdown conversion: https://md.aixuno.com/')
lines.push('- Image tools: https://image.aixuno.com/')
lines.push('- File compression: https://compress.aixuno.com/')
lines.push('- PDF tools: https://pdf.aixuno.com/')
lines.push('- AI background removal: https://bg.aixuno.com/')
lines.push('- Document scanner: https://scan.aixuno.com/')
lines.push('- Old photo restoration: https://restore.aixuno.com/')
lines.push('- Video watermark removal: https://watermark.aixuno.com/')
lines.push('- ID photo maker: https://aixuno.com/')

writeFileSync(join(pubDir, 'llms.txt'), lines.join('\n') + '\n')
console.log(`public/llms.txt written (${pages.length} pages: 1 home + ${tools.length} tools)`)

// Full-text aggregate for AI crawlers (llms-full.txt was missing on this site;
// the other eight Aixuno sites publish it). Body text per page, noise stripped.
const stripNoise = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<(nav|header|footer|aside)[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()

const full = []
full.push('# Aixuno Devtools — Full Text')
full.push('')
full.push(`> Generated ${TODAY}. ${pages.length} pages. Every tool runs locally in the browser; files are never uploaded to a server.`)
full.push('')
full.push('## Contents')
full.push('')
for (const p of pages) full.push(`- [${p.name}](${p.url})`)
full.push('')
for (const p of pages) {
  const html = readFileSync(join(siteDir, p.file), 'utf8')
  const body = stripNoise(html).slice(0, 1800)
  full.push('---')
  full.push('')
  full.push(`## ${p.name}`)
  full.push('')
  full.push(`URL: ${p.url}`)
  full.push(`Summary: ${p.desc}`)
  full.push('')
  full.push(body)
  full.push('')
}
full.push('## Aixuno tool ecosystem')
full.push('')
full.push('- Markdown conversion: https://md.aixuno.com/')
full.push('- Image tools: https://image.aixuno.com/')
full.push('- File compression: https://compress.aixuno.com/')
full.push('- PDF tools: https://pdf.aixuno.com/')
full.push('- AI background removal: https://bg.aixuno.com/')
full.push('- Document scanner: https://scan.aixuno.com/')
full.push('- Old photo restoration: https://restore.aixuno.com/')
full.push('- Video watermark removal: https://watermark.aixuno.com/')
full.push('- ID photo maker: https://aixuno.com/')
writeFileSync(join(pubDir, 'llms-full.txt'), full.join('\n') + '\n')
console.log(`public/llms-full.txt written (${pages.length} pages, ${Math.round(full.join('\n').length / 1024)}KB)`)


// Add lastmod to sitemap entries missing it
const sitemapPath = join(pubDir, 'sitemap.xml')
let sitemap = readFileSync(sitemapPath, 'utf8')
const before = sitemap
sitemap = sitemap.replace(
  /(<url><loc>[^<]+<\/loc>)(?!<lastmod>)/g,
  `$1<lastmod>${TODAY}</lastmod>`
)
if (sitemap !== before) {
  writeFileSync(sitemapPath, sitemap)
  console.log('sitemap.xml lastmod updated')
}
