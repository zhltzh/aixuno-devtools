import { initLayout } from '../layout.js';
import { t } from '../i18n.js';
import { toast, downloadBlob, makeDropzone } from '../ui.js';
import { parseEpub, parseMarkdown, parseHtmlFile } from './ebook-ir.js';
import { buildEpub, buildDocx, buildHtml, buildTxt } from './ebook-out.js';

initLayout('ebook-convert');

const dz = document.getElementById('dz');
const card = document.getElementById('eb-card');
const metaEl = document.getElementById('eb-meta');
const actionsEl = document.getElementById('eb-actions');
const statusEl = document.getElementById('eb-status');
const resetBtn = document.getElementById('btn-reset');

let state = null;

makeDropzone(dz, (files) => void handleFile(files[0]));
resetBtn.addEventListener('click', reset);

function reset() {
  state = null;
  card.hidden = true;
  dz.hidden = false;
  resetBtn.hidden = true;
}

function detectKind(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.epub')) return 'epub';
  if (name.endsWith('.md') || name.endsWith('.markdown') || name.endsWith('.txt')) return 'md';
  if (name.endsWith('.html') || name.endsWith('.htm')) return 'html';
  return null;
}

async function handleFile(file) {
  const kind = detectKind(file);
  if (!kind) {
    toast(t('eb_err_type'));
    return;
  }
  if (file.size > 300 * 1024 * 1024) {
    toast(t('eb_err_size'));
    return;
  }
  statusEl.textContent = t('eb_parsing');
  try {
    let ir;
    if (kind === 'epub') ir = await parseEpub(file);
    else if (kind === 'md') ir = await parseMarkdown(file);
    else ir = await parseHtmlFile(file);

    ir.chapters.forEach((ch, i) => {
      if (!ch.title) ch.title = t('eb_ch_fallback', { n: i + 1 });
    });
    state = { kind, file, ir };

    dz.hidden = true;
    card.hidden = false;
    resetBtn.hidden = false;
    document.getElementById('f-name').textContent = file.name;
    document.getElementById('f-size').textContent = `${(file.size / 1024).toFixed(1)} KB`;
    document.getElementById('eb-hint').hidden = kind !== 'epub';
    renderMeta(ir);
    renderActions(kind);
    statusEl.textContent = '';
    if (ir.skipped > 0) toast(t('eb_skip_img', { n: ir.skipped }));
  } catch (err) {
    console.error(err);
    statusEl.textContent = '';
    toast(err && err.message === 'bad-epub' ? t('eb_err_epub') : t('eb_err_fail'));
  }
}

function renderMeta(ir) {
  const imgCount = ir.chapters.reduce(
    (n, ch) => n + ch.blocks.filter((b) => b.t === 'img').length,
    0
  );
  const rows = [
    [t('eb_meta_title'), ir.title],
    ir.author ? [t('eb_meta_author'), ir.author] : null,
    [t('eb_meta_ch'), String(ir.chapters.length)],
    imgCount ? [t('eb_meta_img'), String(imgCount)] : null,
  ].filter(Boolean);
  metaEl.innerHTML = rows
    .map(([k, v]) => `<div class="eb-row"><span>${k}</span><strong>${v.replace(/</g, '&lt;')}</strong></div>`)
    .join('');
}

function renderActions(kind) {
  const sets = {
    epub: ['pdf', 'word', 'html', 'txt'],
    md: ['epub'],
    html: ['epub'],
  };
  const defs = {
    pdf: { key: 'eb_to_pdf', cls: 'btn-primary' },
    word: { key: 'eb_to_word', cls: 'btn-secondary' },
    html: { key: 'eb_to_html', cls: 'btn-secondary' },
    txt: { key: 'eb_to_txt', cls: 'btn-secondary' },
    epub: { key: 'eb_to_epub', cls: 'btn-primary' },
  };
  actionsEl.innerHTML = sets[kind]
    .map((id) => `<button id="act-${id}" class="btn ${defs[id].cls}" data-i18n="${defs[id].key}">${t(defs[id].key)}</button>`)
    .join('');
  for (const id of sets[kind]) {
    document.getElementById(`act-${id}`).addEventListener('click', () => void run(id));
  }
}

async function run(action) {
  if (!state) return;
  const { file, ir } = state;
  const base = file.name.replace(/\.[a-z0-9]+$/i, '') || 'ebook';
  const btns = [...actionsEl.querySelectorAll('.btn')];
  btns.forEach((b) => (b.disabled = true));

  try {
    if (action === 'pdf') {
      const w = window.open('', '_blank');
      if (!w) {
        toast(t('eb_popblock'));
        return;
      }
      const html = await buildHtml(ir, { print: true });
      openPrintWindowInto(w, html);
      statusEl.textContent = t('eb_done_pdf');
      return;
    }
    statusEl.textContent = t('eb_working');
    if (action === 'word') {
      downloadBlob(await buildDocx(ir), `${base}.docx`);
    } else if (action === 'html') {
      downloadBlob(new Blob([await buildHtml(ir)], { type: 'text/html;charset=utf-8' }), `${base}.html`);
    } else if (action === 'txt') {
      downloadBlob(buildTxt(ir), `${base}.txt`);
    } else if (action === 'epub') {
      downloadBlob(await buildEpub(ir), `${base}.epub`);
    }
    statusEl.textContent = '';
    toast(t('eb_done'));
  } catch (err) {
    console.error(err);
    statusEl.textContent = '';
    toast(t('eb_err_fail'));
  } finally {
    btns.forEach((b) => (b.disabled = false));
  }
}

function openPrintWindowInto(w, html) {
  try {
    w.document.open();
    w.document.write(html);
    w.document.close();
  } catch (err) {
    toast(t('eb_err_fail'));
  }
}

window.addEventListener('langchange', () => {
  if (state) {
    renderMeta(state.ir);
  }
});
