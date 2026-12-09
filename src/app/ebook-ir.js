import JSZip from 'jszip';
import { marked } from 'marked';

const CONTAINER_TAGS = new Set([
  'DIV', 'SECTION', 'ARTICLE', 'ASIDE', 'MAIN', 'HEADER', 'FOOTER', 'FIGURE',
  'FIGCAPTION', 'DETAILS', 'SUMMARY', 'DL', 'BODY', 'SPAN', 'FONT', 'CENTER',
]);

function resolvePath(base, rel) {
  let clean = String(rel);
  try {
    clean = decodeURIComponent(clean);
  } catch (err) {
    // keep raw
  }
  clean = clean.split('#')[0].split('?')[0];
  const parts = String(base || '').split('/');
  if (parts.length > 1) parts.pop();
  const stack = parts.filter(Boolean);
  for (const part of clean.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return stack.join('/');
}

function extOf(path) {
  const m = /\.([a-z0-9]+)$/i.exec(String(path));
  return m ? m[1].toLowerCase() : '';
}

function stripExt(name) {
  return String(name).replace(/\.[a-z0-9]+$/i, '');
}

function dataUriToBlob(uri) {
  if (!/^data:/i.test(uri)) return null;
  const comma = uri.indexOf(',');
  if (comma < 0) return null;
  const head = uri.slice(5, comma);
  const body = uri.slice(comma + 1);
  const mime = head.split(';')[0] || 'application/octet-stream';
  let u8;
  if (/;base64$/i.test(head)) {
    const bin = atob(body);
    u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  } else {
    u8 = new TextEncoder().encode(decodeURIComponent(body));
  }
  return new Blob([u8], { type: mime });
}

function detectLang(text) {
  const sample = text.slice(0, 20000);
  if (!sample) return 'en';
  const kana = (sample.match(/[\u3040-\u30ff]/g) || []).length;
  const han = (sample.match(/[\u4e00-\u9fff]/g) || []).length;
  if (kana > 0 && kana >= han * 0.2) return 'ja';
  if (han > 0 && han / sample.length > 0.08) return 'zh';
  return 'en';
}

function pushImage(img, ctx, list) {
  const src =
    img.getAttribute('src') ||
    img.getAttribute('xlink:href') ||
    img.getAttribute('href') ||
    '';
  if (!src) return;
  const alt = img.getAttribute('alt') || '';
  const key = ctx.resolveImage(src);
  if (key) list.push({ t: 'img', path: key, alt });
  else ctx.skipped += 1;
}

function pushElementBlocks(el, ctx, list) {
  const tag = (el.tagName || '').toUpperCase();

  if (/^H[1-6]$/.test(tag)) {
    const text = el.textContent.trim();
    if (text) list.push({ t: 'h', lvl: Number(tag[1]), text });
    return;
  }

  if (tag === 'P') {
    const text = el.textContent.trim();
    if (text) list.push({ t: 'p', text });
    for (const img of el.querySelectorAll('img, image')) pushImage(img, ctx, list);
    return;
  }

  if (tag === 'IMG' || tag === 'IMAGE') {
    pushImage(el, ctx, list);
    return;
  }

  if (tag === 'UL' || tag === 'OL') {
    for (const li of el.children) {
      if ((li.tagName || '').toUpperCase() !== 'LI') continue;
      const text = li.textContent.trim();
      if (text) list.push({ t: 'li', text });
      for (const img of li.querySelectorAll('img, image')) pushImage(img, ctx, list);
    }
    return;
  }

  if (tag === 'BLOCKQUOTE') {
    const complex = el.querySelector('ul,ol,table,pre,h1,h2,h3,h4,h5,h6,blockquote');
    if (complex) {
      extractBlocks(el, ctx, list);
      return;
    }
    const paras = [...el.querySelectorAll('p')].map((p) => p.textContent.trim()).filter(Boolean);
    const text = paras.length ? paras.join('\n\n') : el.textContent.trim();
    if (text) list.push({ t: 'quote', text });
    return;
  }

  if (tag === 'PRE') {
    const text = el.textContent.replace(/\n+$/, '');
    if (text.trim()) list.push({ t: 'pre', text });
    return;
  }

  if (tag === 'HR') {
    list.push({ t: 'hr' });
    return;
  }

  if (tag === 'TABLE') {
    for (const row of el.querySelectorAll('tr')) {
      const cells = [...row.children].map((c) => c.textContent.trim()).filter(Boolean);
      if (cells.length) list.push({ t: 'p', text: cells.join('  |  ') });
    }
    for (const img of el.querySelectorAll('img, image')) pushImage(img, ctx, list);
    return;
  }

  extractBlocks(el, ctx, list);
}

function extractBlocks(root, ctx, list) {
  for (const node of root.childNodes) {
    if (node.nodeType === 3) {
      const text = node.textContent.trim();
      if (text) list.push({ t: 'p', text });
      continue;
    }
    if (node.nodeType !== 1) continue;
    const tag = (node.tagName || '').toUpperCase();
    if (CONTAINER_TAGS.has(tag) && tag !== 'TABLE') {
      extractBlocks(node, ctx, list);
    } else {
      pushElementBlocks(node, ctx, list);
    }
  }
}

function collectImgPaths(ir) {
  const paths = [];
  if (ir.cover && ir.cover.key) paths.push(ir.cover.key);
  for (const ch of ir.chapters) {
    for (const b of ch.blocks) {
      if (b.t === 'img') paths.push(b.path);
    }
  }
  return paths;
}

function pruneImages(ir) {
  for (const ch of ir.chapters) {
    ch.blocks = ch.blocks.filter((b) => b.t !== 'img' || ir.resources.has(b.path));
  }
}

function makeZipCtx(chapterPath) {
  return {
    base: chapterPath,
    skipped: 0,
    resolveImage(src) {
      if (/^(https?|ftp|mailto):/i.test(src)) return null;
      if (/^data:/i.test(src)) return src;
      return resolvePath(this.base, src);
    },
  };
}

function makeLocalCtx() {
  return {
    skipped: 0,
    resolveImage(src) {
      if (/^data:/i.test(src)) return src;
      return null;
    },
  };
}

function xmlAll(root, localName) {
  return [...root.getElementsByTagName('*')].filter((e) => e.localName === localName);
}

function xmlText(root, localName, ns) {
  for (const el of root.getElementsByTagNameNS(ns, localName)) {
    const v = (el.textContent || '').trim();
    if (v) return v;
  }
  return '';
}

function parseXmlOrHtml(raw) {
  let doc = null;
  try {
    doc = new DOMParser().parseFromString(raw, 'application/xhtml+xml');
  } catch (err) {
    doc = null;
  }
  if (!doc || doc.getElementsByTagName('parsererror').length) {
    doc = new DOMParser().parseFromString(raw, 'text/html');
  }
  return doc;
}

function chapterTitleFrom(doc, blocks) {
  let title = '';
  const titleEl = doc.getElementsByTagName('title')[0];
  if (titleEl) title = (titleEl.textContent || '').trim();
  const firstH = blocks.find((b) => b.t === 'h');
  if (firstH) {
    if (blocks[0] === firstH && (!title || title === firstH.text)) blocks.shift();
    title = firstH.text;
  }
  return title;
}

export async function parseEpub(file) {
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch (err) {
    throw new Error('bad-zip');
  }
  const containerEntry = zip.file('META-INF/container.xml');
  if (!containerEntry) throw new Error('bad-epub');
  const containerDoc = new DOMParser().parseFromString(await containerEntry.async('string'), 'application/xml');
  const rootfileEl = xmlAll(containerDoc, 'rootfile')[0];
  const opfPath = rootfileEl && rootfileEl.getAttribute('full-path');
  const opfEntry = opfPath && zip.file(opfPath);
  if (!opfEntry) throw new Error('bad-epub');
  const opfDoc = new DOMParser().parseFromString(await opfEntry.async('string'), 'application/xml');
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';

  const title = xmlText(opfDoc, 'title', 'http://purl.org/dc/elements/1.1/');
  const author = xmlText(opfDoc, 'creator', 'http://purl.org/dc/elements/1.1/');
  const lang = xmlText(opfDoc, 'language', 'http://purl.org/dc/elements/1.1/') || 'en';

  const manifest = new Map();
  for (const item of xmlAll(opfDoc, 'item')) {
    const id = item.getAttribute('id');
    if (!id) continue;
    manifest.set(id, {
      href: item.getAttribute('href') || '',
      type: (item.getAttribute('media-type') || '').toLowerCase(),
      props: item.getAttribute('properties') || '',
    });
  }

  let coverKey = null;
  for (const [id, it] of manifest) {
    if (it.props.split(/\s+/).includes('cover-image')) coverKey = resolvePath(opfDir, it.href);
  }
  if (!coverKey) {
    const metaCover = xmlAll(opfDoc, 'meta').find((m) => m.getAttribute('name') === 'cover');
    const cid = metaCover && metaCover.getAttribute('content');
    if (cid && manifest.has(cid)) coverKey = resolvePath(opfDir, manifest.get(cid).href);
  }

  const spineIds = xmlAll(opfDoc, 'itemref')
    .map((e) => e.getAttribute('idref'))
    .filter(Boolean);

  const chapters = [];
  let skipped = 0;
  for (const id of spineIds) {
    const item = manifest.get(id);
    if (!item) continue;
    if (item.props.split(/\s+/).includes('nav')) continue;
    if (!/(xhtml|html)/.test(item.type) && !/\.x?html?$/i.test(item.href)) continue;
    const path = resolvePath(opfDir, item.href);
    const entry = zip.file(path);
    if (!entry) continue;
    const raw = await entry.async('string');
    const doc = parseXmlOrHtml(raw);
    const body = doc.getElementsByTagName('body')[0];
    if (!body) continue;
    const ctx = makeZipCtx(path);
    const blocks = [];
    extractBlocks(body, ctx, blocks);
    if (!blocks.length) continue;
    const chTitle = chapterTitleFrom(doc, blocks);
    skipped += ctx.skipped;
    chapters.push({ title: chTitle, blocks });
  }
  if (!chapters.length) throw new Error('bad-epub');

  const resources = new Map();
  const cover = coverKey && zip.file(coverKey) ? { key: coverKey, ext: extOf(coverKey) } : null;
  const uniquePaths = [...new Set(collectImgPaths({ cover, chapters }))];
  const entries = new Map();
  for (const p of uniquePaths) {
    if (resources.has(p) || entries.has(p)) continue;
    if (/^data:/i.test(p)) {
      const blob = dataUriToBlob(p);
      if (blob) entries.set(p, [blob, (blob.type.split('/')[1] || 'png').toLowerCase()]);
    } else {
      const entry = zip.file(p);
      if (entry) entries.set(p, [entry.async('blob'), extOf(p)]);
    }
  }
  await Promise.all(
    [...entries].map(async ([key, [blobOrPromise, ext]]) => {
      try {
        const blob = await blobOrPromise;
        if (blob) resources.set(key, { blob, ext });
      } catch (err) {
        // skip broken resource
      }
    })
  );

  const ir = { title: title || 'Ebook', author, lang, cover, chapters, resources, skipped };
  pruneImages(ir);
  return ir;
}

function splitChapters(blocks, fallbackTitle) {
  const count = (lvl) => blocks.filter((b) => b.t === 'h' && b.lvl === lvl).length;
  let split = 0;
  if (count(1) >= 2) split = 1;
  else if (count(1) === 0 && count(2) >= 2) split = 2;
  const chapters = [];
  if (!split) return [{ title: fallbackTitle, blocks }];
  let cur = { title: '', blocks: [] };
  chapters.push(cur);
  for (const b of blocks) {
    if (b.t === 'h' && b.lvl === split) {
      cur = { title: b.text, blocks: [] };
      chapters.push(cur);
      continue;
    }
    cur.blocks.push(b);
  }
  return chapters.filter((c) => c.blocks.length || c.title);
}

async function fromHtmlString(html, fileName) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const ctx = makeLocalCtx();
  const blocks = [];
  extractBlocks(doc.body, ctx, blocks);
  if (!blocks.length) throw new Error('empty');
  const fallbackTitle = stripExt(fileName || 'Document');
  const docTitle = (doc.title || '').trim();
  const chapters = splitChapters(blocks, docTitle || fallbackTitle);
  const bookTitle = docTitle || chapters.find((c) => c.title)?.title || fallbackTitle;
  const sample = blocks
    .filter((b) => b.t === 'p' || b.t === 'h' || b.t === 'quote' || b.t === 'li')
    .map((b) => b.text)
    .join(' ');
  const ir = {
    title: bookTitle,
    author: '',
    lang: detectLang(sample),
    cover: null,
    chapters,
    resources: new Map(),
    skipped: ctx.skipped,
  };
  const keys = new Set();
  for (const ch of ir.chapters) {
    for (const b of ch.blocks) {
      if (b.t === 'img') keys.add(b.path);
    }
  }
  await Promise.all(
    [...keys].map(async (k) => {
      if (!/^data:/i.test(k)) return;
      const blob = dataUriToBlob(k);
      if (blob) ir.resources.set(k, { blob, ext: (blob.type.split('/')[1] || 'png').toLowerCase() });
    })
  );
  pruneImages(ir);
  return ir;
}

export async function parseMarkdown(file) {
  const md = await file.text();
  const html = marked.parse(String(md), { async: false, gfm: true });
  return fromHtmlString(html, file.name);
}

export async function parseHtmlFile(file) {
  const html = await file.text();
  return fromHtmlString(html, file.name);
}

export function chapterDisplayTitle(ch, index, t) {
  if (ch.title) return ch.title;
  return t('eb_ch_fallback', { n: index + 1 });
}
