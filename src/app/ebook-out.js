import JSZip from 'jszip';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
} from 'docx';

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extToMime(ext) {
  const e = String(ext).toLowerCase();
  if (e === 'png') return 'image/png';
  if (e === 'gif') return 'image/gif';
  if (e === 'bmp') return 'image/bmp';
  if (e === 'svg') return 'image/svg+xml';
  if (e === 'webp') return 'image/webp';
  return 'image/jpeg';
}

function nowStamp() {
  return new Date().toISOString().replace(/\.\d+Z$/, 'Z');
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const EPUB_CSS = `body{margin:5% 6%;line-height:1.75;font-family:serif}
h1,h2,h3,h4,h5,h6{line-height:1.3;margin:1.4em 0 .6em}
h1.chapter-title{font-size:1.6em;margin:.2em 0 1em;border-bottom:1px solid #ddd;padding-bottom:.4em}
p{margin:.6em 0;text-indent:0}
blockquote{margin:.8em 1.2em;padding-left:1em;border-left:3px solid #bbb;color:#444;font-style:italic}
pre{background:#f4f4f4;padding:.7em 1em;font-family:monospace;font-size:.85em;overflow-x:auto;border-radius:6px}
img{max-width:100%;height:auto}
figure{margin:1em 0;text-align:center}
hr{border:none;border-top:1px solid #ccc;margin:1.5em 0}
nav ol{line-height:2}
.cover-page{text-align:center;margin:0}
.cover-page img{max-height:95vh;margin:0 auto}`;

function blocksToXhtml(blocks, nameMap) {
  const out = [];
  let listOpen = false;
  for (const b of blocks) {
    if (b.t !== 'li' && listOpen) {
      out.push('</ul>');
      listOpen = false;
    }
    if (b.t === 'h') {
      const lvl = Math.min(6, Math.max(1, b.lvl));
      out.push(`<h${lvl + 1}>${esc(b.text)}</h${lvl + 1}>`);
    } else if (b.t === 'p') {
      out.push(`<p>${esc(b.text)}</p>`);
    } else if (b.t === 'quote') {
      const paras = b.text.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join('');
      out.push(`<blockquote>${paras}</blockquote>`);
    } else if (b.t === 'li') {
      if (!listOpen) {
        out.push('<ul>');
        listOpen = true;
      }
      out.push(`<li>${esc(b.text)}</li>`);
    } else if (b.t === 'pre') {
      out.push(`<pre>${esc(b.text)}</pre>`);
    } else if (b.t === 'hr') {
      out.push('<hr />');
    } else if (b.t === 'img') {
      const name = nameMap.get(b.path);
      if (name) out.push(`<div><img src="${esc(name)}" alt="${esc(b.alt || '')}" /></div>`);
    }
  }
  if (listOpen) out.push('</ul>');
  return out.join('\n');
}

function chapterXhtml(lang, title, blocks, nameMap) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="${esc(lang)}" xml:lang="${esc(lang)}">
<head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<link rel="stylesheet" type="text/css" href="style.css" />
</head>
<body>
${title ? `<h1 class="chapter-title">${esc(title)}</h1>` : ''}
${blocksToXhtml(blocks, nameMap)}
</body>
</html>`;
}

function navXhtml(ir, files) {
  const items = files
    .map((f) => `<li><a href="${esc(f.href)}">${esc(f.title)}</a></li>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${esc(ir.lang)}" xml:lang="${esc(ir.lang)}">
<head>
<meta charset="utf-8" />
<title>${esc(ir.title)}</title>
<link rel="stylesheet" type="text/css" href="style.css" />
</head>
<body>
<nav epub:type="toc" id="toc">
<h1>${esc(ir.title)}</h1>
<ol>
${items}
</ol>
</nav>
</body>
</html>`;
}

function opfXml(ir, chapterFiles, nameMap, coverEntry) {
  const manifestItems = [];
  manifestItems.push('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>');
  manifestItems.push('<item id="css" href="style.css" media-type="text/css"/>');
  if (coverEntry) {
    manifestItems.push(
      `<item id="cover-img" href="${esc(coverEntry.name)}" media-type="${extToMime(coverEntry.ext)}" properties="cover-image"/>`
    );
  }
  let imgIdx = 1;
  for (const [key, entry] of nameMap) {
    const [name, ext] = entry;
    if (coverEntry && coverEntry.key === key) continue;
    manifestItems.push(`<item id="img${imgIdx}" href="${esc(name)}" media-type="${extToMime(ext)}"/>`);
    imgIdx += 1;
  }
  for (const f of chapterFiles) {
    manifestItems.push(`<item id="${f.id}" href="${esc(f.href)}" media-type="application/xhtml+xml"/>`);
  }
  const spineItems = chapterFiles.map((f) => `<itemref idref="${f.id}"/>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="pub-id" xml:lang="${esc(ir.lang)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="pub-id">urn:uuid:${crypto.randomUUID()}</dc:identifier>
<dc:title>${esc(ir.title)}</dc:title>
${ir.author ? `<dc:creator>${esc(ir.author)}</dc:creator>` : ''}
<dc:language>${esc(ir.lang)}</dc:language>
<meta property="dcterms:modified">${nowStamp()}</meta>
${coverEntry ? '<meta name="cover" content="cover-img"/>' : ''}
</metadata>
<manifest>
${manifestItems.join('\n')}
</manifest>
<spine>
<itemref idref="nav"/>
${spineItems}
</spine>
</package>`;
}

export async function buildEpub(ir) {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
  );

  const nameMap = new Map();
  let idx = 1;
  for (const [key, res] of ir.resources) {
    const ext = res.ext === 'jpeg' ? 'jpg' : res.ext || 'png';
    const name = `images/img-${idx}.${ext}`;
    nameMap.set(key, [name, ext]);
    zip.file(`OEBPS/${name}`, res.blob);
    idx += 1;
  }
  let coverEntry = null;
  if (ir.cover && nameMap.has(ir.cover.key)) {
    const [name, ext] = nameMap.get(ir.cover.key);
    coverEntry = { key: ir.cover.key, name, ext };
  }

  const chapterFiles = [];
  ir.chapters.forEach((ch, i) => {
    if (!ch.blocks.length && !ch.title) return;
    const href = `ch-${i + 1}.xhtml`;
    chapterFiles.push({ id: `ch${i + 1}`, href, title: ch.title || `${i + 1}` });
    zip.file(`OEBPS/${href}`, chapterXhtml(ir.lang, ch.title || '', ch.blocks, new Map([...nameMap].map(([k, v]) => [k, v[0]]))));
  });
  if (!chapterFiles.length) throw new Error('empty');

  zip.file('OEBPS/nav.xhtml', navXhtml(ir, chapterFiles));
  zip.file('OEBPS/style.css', EPUB_CSS);
  zip.file('OEBPS/content.opf', opfXml(ir, chapterFiles, nameMap, coverEntry));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip', compression: 'DEFLATE' });
}

const DOCX_HEADINGS = {
  1: HeadingLevel.HEADING_1,
  2: HeadingLevel.HEADING_2,
  3: HeadingLevel.HEADING_3,
  4: HeadingLevel.HEADING_4,
  5: HeadingLevel.HEADING_5,
  6: HeadingLevel.HEADING_6,
};

async function imageForDocx(res) {
  let blob = res.blob;
  let ext = (res.ext || '').toLowerCase();

  if (ext === 'webp' || ext === 'svg') {
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext('2d').drawImage(bmp, 0, 0);
    const converted = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!converted) throw new Error('convert');
    blob = converted;
    ext = 'png';
  }

  const type = ext === 'gif' ? 'gif' : ext === 'bmp' ? 'bmp' : ext === 'jpg' || ext === 'jpeg' ? 'jpg' : 'png';
  let width = 480;
  let height = 320;
  try {
    const bmp = await createImageBitmap(blob);
    if (bmp.width > 0 && bmp.height > 0) {
      const scale = Math.min(1, 480 / bmp.width);
      width = Math.max(1, Math.round(bmp.width * scale));
      height = Math.max(1, Math.round(bmp.height * scale));
    }
  } catch (err) {
    // undecodable image: fall back to default display size, keep original bytes
  }
  const data = new Uint8Array(await blob.arrayBuffer());
  return { data, type, width, height };
}

function blocksToDocx(blocks, ir) {
  const out = [];
  let listOpen = false;
  for (const b of blocks) {
    if (b.t !== 'li' && listOpen) {
      listOpen = false;
    }
    if (b.t === 'h') {
      out.push(
        new Paragraph({
          heading: DOCX_HEADINGS[Math.min(6, Math.max(1, b.lvl))],
          children: [new TextRun(b.text)],
        })
      );
    } else if (b.t === 'p') {
      out.push(
        new Paragraph({ spacing: { after: 120 }, children: [new TextRun(b.text)] })
      );
    } else if (b.t === 'quote') {
      out.push(
        new Paragraph({
          indent: { left: 720 },
          spacing: { after: 120 },
          children: [new TextRun({ text: b.text, italics: true, color: '555555' })],
        })
      );
    } else if (b.t === 'li') {
      listOpen = true;
      out.push(
        new Paragraph({ bullet: { level: 0 }, children: [new TextRun(b.text)] })
      );
    } else if (b.t === 'pre') {
      out.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [new TextRun({ text: b.text, font: 'Consolas', size: 20 })],
        })
      );
    } else if (b.t === 'hr') {
      out.push(
        new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'BBBBBB' } },
          spacing: { after: 200 },
          children: [],
        })
      );
    } else if (b.t === 'img') {
      const res = ir.resources.get(b.path);
      if (!res) continue;
      out.push({ __img: true, res });
    }
  }
  return out;
}

export async function buildDocx(ir) {
  const children = [];
  children.push(
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(ir.title)] })
  );
  if (ir.author) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: ir.author, italics: true, color: '666666' })],
      })
    );
  }

  for (const ch of ir.chapters) {
    if (!ch.blocks.length && !ch.title) continue;
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        children: [new TextRun(ch.title)],
      })
    );
    for (const el of blocksToDocx(ch.blocks, ir)) {
      children.push(el);
    }
  }

  const doc = new Document({
    title: ir.title,
    creator: ir.author || 'Aixuno Devtools',
    description: 'Converted with Aixuno Devtools',
    sections: [{ children: await resolveImages(children) }],
  });
  return Packer.toBlob(doc);
}

async function resolveImages(children) {
  const out = [];
  for (const child of children) {
    if (child && child.__img) {
      try {
        const img = await imageForDocx(child.res);
        out.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new ImageRun({ type: img.type, data: img.data, transformation: { width: img.width, height: img.height } })],
          })
        );
      } catch (err) {
        console.warn('ebook-convert: skipped unsupported image', err);
      }
      continue;
    }
    out.push(child);
  }
  return out;
}

const READ_CSS = `body{margin:0;background:#f6f6f4;color:#1c1c1c;font:16px/1.75 Georgia,'Times New Roman','Songti SC','SimSun',serif}
main{max-width:720px;margin:0 auto;padding:40px 20px 80px}
.book-head{text-align:center;margin:0 0 12px}
h1.book-title{font-size:2em;margin:.2em 0}
p.book-author{color:#777;font-style:italic;margin:.2em 0 1.5em}
.toc{background:#fff;border:1px solid #e3e0da;border-radius:10px;padding:18px 28px;margin:8px 0 28px}
.toc h2{font-size:1em;color:#888;margin:0 0 8px}
.toc ol{margin:0;padding-left:1.4em}
.toc a{color:#2563eb;text-decoration:none}
section.chapter{background:#fff;border:1px solid #e3e0da;border-radius:10px;padding:30px 36px;margin:20px 0}
h1.chapter-title{font-size:1.55em;border-bottom:1px solid #eee;padding-bottom:.3em;margin:.2em 0 .8em}
img{max-width:100%;height:auto;display:block;margin:1em auto;border-radius:4px}
blockquote{margin:1em 0;padding:.2em 1em;border-left:3px solid #d8d4cc;color:#555;font-style:italic;background:#faf9f7}
pre{background:#f2f0ec;padding:12px 14px;border-radius:8px;overflow:auto;font:13px/1.55 Consolas,Menlo,monospace}
hr{border:none;border-top:1px solid #e0dcd4;margin:2em 0}
@media (max-width:600px){section.chapter{padding:20px 18px}main{padding:20px 12px 60px}}`;

const PRINT_CSS = `@page{size:A4;margin:20mm 17mm}
body{margin:0;color:#111;font:12pt/1.8 Georgia,'Times New Roman','Songti SC','SimSun',serif}
main{max-width:none;padding:0}
.cover{page-break-after:always;text-align:center;padding-top:28vh;margin:0}
.cover h1{font-size:26pt;margin:0 0 .3em}
.cover p{color:#555;font-style:italic;font-size:13pt}
.cover img{max-width:70%;max-height:45vh;margin:0 auto 24px}
section.chapter{page-break-before:always}
section.chapter.first{page-break-before:auto}
h1.chapter-title{font-size:17pt;border-bottom:.5pt solid #ccc;padding-bottom:.3em}
img{max-width:100%;height:auto}
blockquote{margin:1em 0;padding-left:1em;border-left:2pt solid #ccc;color:#444;font-style:italic}
pre{font:9.5pt/1.5 Consolas,monospace;white-space:pre-wrap;background:#f5f5f5;padding:8pt 10pt}
hr{border:none;border-top:.5pt solid #ccc;margin:1.5em 0}`;

function blocksToHtml(blocks, dataUrls, print) {
  const out = [];
  let listOpen = false;
  for (const b of blocks) {
    if (b.t !== 'li' && listOpen) {
      out.push('</ul>');
      listOpen = false;
    }
    if (b.t === 'h') {
      const lvl = Math.min(6, Math.max(1, b.lvl));
      out.push(`<h${lvl + 1}>${esc(b.text)}</h${lvl + 1}>`);
    } else if (b.t === 'p') {
      out.push(`<p>${esc(b.text)}</p>`);
    } else if (b.t === 'quote') {
      out.push(`<blockquote><p>${esc(b.text).replace(/\n{2,}/g, '</p><p>')}</p></blockquote>`);
    } else if (b.t === 'li') {
      if (!listOpen) {
        out.push('<ul>');
        listOpen = true;
      }
      out.push(`<li>${esc(b.text)}</li>`);
    } else if (b.t === 'pre') {
      out.push(`<pre>${esc(b.text)}</pre>`);
    } else if (b.t === 'hr') {
      out.push('<hr />');
    } else if (b.t === 'img') {
      const url = dataUrls.get(b.path);
      if (url) out.push(`<img src="${url}" alt="${esc(b.alt || '')}" />`);
    }
  }
  if (listOpen) out.push('</ul>');
  return out.join('\n');
}

export async function buildHtml(ir, opts = {}) {
  const print = !!opts.print;
  const dataUrls = new Map();
  await Promise.all(
    [...ir.resources].map(async ([key, res]) => {
      try {
        dataUrls.set(key, await blobToDataUrl(res.blob));
      } catch (err) {
        // skip broken image
      }
    })
  );

  const chapters = ir.chapters.filter((ch) => ch.blocks.length || ch.title);
  const tocHtml = print
    ? ''
    : `<nav class="toc"><h2>${esc(ir.title)}</h2><ol>${chapters
        .map((ch, i) => `<li><a href="#ch-${i}">${esc(ch.title)}</a></li>`)
        .join('')}</ol></nav>`;
  const coverHtml = print
    ? `<div class="cover">${ir.cover && dataUrls.get(ir.cover.key) ? `<img src="${dataUrls.get(ir.cover.key)}" alt="" />` : ''}<h1>${esc(ir.title)}</h1>${ir.author ? `<p>${esc(ir.author)}</p>` : ''}</div>`
    : '';
  const body = chapters
    .map(
      (ch, i) =>
        `<section class="chapter${i === 0 ? ' first' : ''}" id="ch-${i}">${ch.title ? `<h1 class="chapter-title">${esc(ch.title)}</h1>` : ''}${blocksToHtml(ch.blocks, dataUrls, print)}</section>`
    )
    .join('\n');
  const printScript = print
    ? '<script>setTimeout(function(){try{window.focus();window.print();}catch(e){}},350);</script>'
    : '';
  return `<!doctype html>
<html lang="${esc(ir.lang)}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(ir.title)}</title>
<style>
${print ? PRINT_CSS : READ_CSS}
</style>
</head>
<body>
<main>
${print ? coverHtml : `<header class="book-head"><h1 class="book-title">${esc(ir.title)}</h1>${ir.author ? `<p class="book-author">${esc(ir.author)}</p>` : ''}</header>`}
${tocHtml}
${body}
</main>
${printScript}
</body>
</html>`;
}

export function buildTxt(ir) {
  const out = [];
  out.push(ir.title);
  if (ir.author) out.push(ir.author);
  out.push('='.repeat(42));
  ir.chapters.forEach((ch, i) => {
    if (!ch.blocks.length && !ch.title) return;
    out.push('');
    out.push('');
    out.push(ch.title ? `[ ${ch.title} ]` : `[ ${i + 1} ]`);
    out.push('-'.repeat(24));
    for (const b of ch.blocks) {
      if (b.t === 'h') out.push('', b.text);
      else if (b.t === 'p' || b.t === 'quote') out.push('', b.text);
      else if (b.t === 'li') out.push(`  - ${b.text}`);
      else if (b.t === 'pre') out.push(b.text);
      else if (b.t === 'hr') out.push('', '- - - - - - - - - -');
      else if (b.t === 'img') out.push('', '[image]');
    }
  });
  return new Blob(['\uFEFF' + out.join('\n')], { type: 'text/plain;charset=utf-8' });
}
