// Generate translated language variants (zh/ja/ko/de) of every dist page,
// plus a 5-language sitemap with hreflang alternates.
// Root = English (default); variants live under /{lang}/ directories.
// Run after `vite build`, before Pages upload.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STRINGS } from '../src/i18n.js'
import { META_DESC } from './meta-descriptions.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const dist = join(root, '..', 'dist')
const BASE = 'https://devtools.aixuno.com'
const LANGS = { zh: 'zh-CN', ja: 'ja-JP', ko: 'ko-KR', de: 'de-DE', fr: 'fr-FR' }

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const pages = readdirSync(dist).filter((f) => f.endsWith('.html') && f !== '404.html')
console.log(`dist pages: ${pages.length}`)

for (const file of pages) {
  const html = readFileSync(join(dist, file), 'utf8')

  // page-level keys: title key (home uses home_page_title) and lead/desc key
  const isHome = file === 'index.html'
  const titleKey = isHome
    ? 'home_page_title'
    : html.match(/data-i18n="([^"]*_h1)"/)?.[1]
  const leadKey = isHome
    ? 'home_lead'
    : html.match(/data-i18n="([^"]*(?:_lead|_desc))"/)?.[1]

  for (const [lang, htmlLang] of Object.entries(LANGS)) {
    const S = STRINGS[lang] || {}
    let out = html

    // 1. html lang
    out = out.replace(/<html lang="[^"]*"/, `<html lang="${htmlLang}"`)

    // 2. visible text bound to data-i18n
    out = out.replace(/(data-i18n="([^"]+)">)([^<]*)(<)/g, (m, pre, key, _old, post) => {
      const v = S[key]
      return v != null ? `${pre}${esc(v)}${post}` : m
    })

    // 3. placeholders
    out = out.replace(
      /(<[^>]*data-i18n-placeholder="([^"]+)"[^>]*placeholder=")([^"]*)(")/g,
      (m, pre, key, _old, post) => {
        const v = S[key]
        return v != null ? `${pre}${esc(v)}${post}` : m
      }
    )

    // 4. title
    if (titleKey && S[titleKey]) {
      const titleText = isHome ? S[titleKey] : `${S[titleKey]} — Aixuno Devtools`
      out = out.replace(
        /<title>[^<]*<\/title>/,
        `<title>${esc(titleText)}</title>`
      )
      out = out.replace(
        /(property="og:title" content=")[^"]*(")/,
        `$1${esc(titleText)}$2`
      )
      out = out.replace(/(name="twitter:title" content=")[^"]*(")/, `$1${esc(titleText)}$2`)
    }

    // 5. meta description — prefer the dedicated SEO table (proper 75-120
    // char descriptions); fall back to the visible lead string for pages
    // that have no entry there.
    const metaDesc = META_DESC[lang]?.[file] || (leadKey && S[leadKey])
    if (metaDesc) {
      out = out.replace(
        /(<meta\s+name="description"\s+content=")[^"]*(")/,
        `$1${esc(metaDesc)}$2`
      )
      out = out.replace(/(property="og:description" content=")[^"]*(")/, `$1${esc(metaDesc)}$2`)
      out = out.replace(/(name="twitter:description" content=")[^"]*(")/, `$1${esc(metaDesc)}$2`)
    }

    // 6. canonical + og:url
    const enUrl = file === 'index.html' ? `${BASE}/` : `${BASE}/${file}`
    const langUrl = file === 'index.html' ? `${BASE}/${lang}/` : `${BASE}/${lang}/${file}`
    out = out.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${langUrl}$2`)
    out = out.replace(/(property="og:url" content=")[^"]*(")/, `$1${langUrl}$2`)

    // 7. hreflang block after canonical
    const hreflangs = [
      `<link rel="alternate" hreflang="en" href="${enUrl}" />`,
      `<link rel="alternate" hreflang="zh-CN" href="${BASE}/zh/${file === 'index.html' ? '' : file}" />`,
      `<link rel="alternate" hreflang="ja" href="${BASE}/ja/${file === 'index.html' ? '' : file}" />`,
      `<link rel="alternate" hreflang="ko" href="${BASE}/ko/${file === 'index.html' ? '' : file}" />`,
`<link rel="alternate" hreflang="de" href="${BASE}/de/${file === 'index.html' ? '' : file}" />`,
`<link rel="alternate" hreflang="fr" href="${BASE}/fr/${file === 'index.html' ? '' : file}" />`,
`<link rel="alternate" hreflang="x-default" href="${enUrl}" />`,
    ].join('\n    ')
    out = out.replace(
      /(<link rel="canonical" href="[^"]*" \/>\s*\r?\n?)/,
      `$1    ${hreflangs}\n    `
    )

    const dir = join(dist, lang)
    if (!existsSync(dir)) mkdirSync(dir)
    writeFileSync(join(dir, file), out)
  }
}
console.log(`language variants written: ${pages.length} pages × ${Object.keys(LANGS).length} langs`)

// 8. sitemap: 5 languages with hreflang — normalize any previous run back to base URLs first
const smPath = join(dist, 'sitemap.xml')
const sm = readFileSync(smPath, 'utf8')
const allLocs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim())
const baseUrls = [
  ...new Set(
    allLocs.map((u) => {
      const path = u.slice(BASE.length)
      const m = path.match(/^\/(zh|ja|ko|de|fr)(?=\/|$)/)
      return m ? BASE + path.slice(m[1].length + 1) : u
    })
  ),
]
const items = []
for (const u of baseUrls) {
  const file = u.endsWith('/') ? 'index.html' : u.slice(u.lastIndexOf('/') + 1)
  const variants = { en: u }
  for (const lang of Object.keys(LANGS)) {
    variants[lang] = file === 'index.html' ? `${BASE}/${lang}/` : `${BASE}/${lang}/${file}`
  }
  const alt = Object.entries(variants)
    .map(([l, href]) => `<xhtml:link rel="alternate" hreflang="${l === 'en' ? 'en' : LANGS[l]}" href="${href}" />`)
    .join('')
  items.push(`<url><loc>${u}</loc>${alt}<xhtml:link rel="alternate" hreflang="x-default" href="${u}" /></url>`)
  for (const lang of Object.keys(LANGS)) {
    items.push(`<url><loc>${variants[lang]}</loc>${alt}<xhtml:link rel="alternate" hreflang="x-default" href="${u}" /></url>`)
  }
}
const newSm = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${items.join('\n')}\n</urlset>\n`
writeFileSync(smPath, newSm)
console.log(`sitemap rewritten: ${items.length} URLs from ${baseUrls.length} base pages (5 languages)`)
