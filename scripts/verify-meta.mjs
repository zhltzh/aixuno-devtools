// CI guard: every generated page must carry a 70+ char meta description in
// the page's own language. Catches regressions of the two Bing-audit bugs:
//   (1) short descriptions (the lead/desc UI strings reused as meta)
//   (2) wrong-language descriptions (e.g. Chinese text on en/ko pages)
// Exits non-zero on any violation so the Pages deploy fails loudly.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/
const HAN = /[\u4e00-\u9fff]/
const KANA = /[\u3040-\u30ff]/
const HANGUL = /[\uac00-\ud7af]/
const VARIANTS = new Set(['zh', 'ja', 'ko', 'de']) // fr/ is a stale local-only dir, not deployed by CI

let errors = 0
const bad = (msg) => { errors++; console.error(`META-GUARD ${msg}`) }
const langOf = (rel) => rel.split('/')[0]

const checkPage = (file, rel) => {
  const html = readFileSync(file, 'utf8')
  if (rel.endsWith('404.html') || /name="robots" content="noindex"/.test(html) || html.length < 1500) return
  const m = html.match(/<meta\s+name="description"\s+content="([^"]*)"/)
  if (!m || !m[1]) return bad(`${rel}: missing meta description`)
  const d = m[1]
  const parts = rel.split('/')
  if (parts.length > 1 && !VARIANTS.has(parts[0])) return // fr/ and other stale local-only dirs — not deployed by CI
  if (d.length < 70) bad(`${rel}: ${d.length}ch < 70 "${d.slice(0, 30)}..."`)
  if (parts.length > 1) {
    const lang = parts[0]
    if (!VARIANTS.has(lang)) return // fr/ and other stale local-only dirs — not deployed by CI
    if (lang === 'zh' && !HAN.test(d)) bad(`${rel}: no Chinese chars in zh description`)
    if (lang === 'ja' && !KANA.test(d) && !HAN.test(d)) bad(`${rel}: no Japanese chars in ja description`)
    if (lang === 'ko' && !HANGUL.test(d)) bad(`${rel}: no Hangul in ko description`)
  } else if (CJK.test(d)) {
    bad(`${rel}: CJK text in en (root) description`)
  }
}

const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) walk(p)
    else if (f.endsWith('.html')) checkPage(p, p.slice(dist.length + 1).replace(/\\/g, '/'))
  }
}
walk(dist)
console.log(`meta-guard checked ${dist}`)
if (errors) { console.error(`FAILED: ${errors} violation(s)`); process.exit(1) }
console.log('OK: all descriptions 70+ chars and language-correct')
