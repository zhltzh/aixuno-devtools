import { t, setLang, getLang, apply, LANGUAGES } from './i18n.js';
import { TOOLS_LIST } from './tools-list.js';

const SITE_NETWORK = [
  { key: 'net_md', href: 'https://md.aixuno.com/' },
  { key: 'net_img', href: 'https://image.aixuno.com/' },
  { key: 'net_zip', href: 'https://compress.aixuno.com/' },
  { key: 'net_pdf', href: 'https://pdf.aixuno.com/' },
  { key: 'net_scan', href: 'https://scan.aixuno.com/' },
  { key: 'net_bg', href: 'https://bg.aixuno.com/' },
  { key: 'net_idphoto', href: 'https://aixuno.com/' },
  { key: 'net_restore', href: 'https://restore.aixuno.com/' },
  { key: 'net_watermark', href: 'https://watermark.aixuno.com/' },
  { key: 'net_devtools', href: null },
];

const NAV_GROUPS = [
  { key: 'nav_home', href: './index.html' },
  { key: 'nav_files', href: './c-files.html' },
  { key: 'nav_images', href: './c-images.html' },
  { key: 'nav_videos', href: './c-videos.html' },
  { key: 'nav_audios', href: './c-audios.html' },
  { key: 'nav_text', href: './c-text.html' },
  { key: 'nav_daily', href: './c-daily.html' },
  { key: 'nav_dev', href: './c-dev.html' },
];

// 与页面可见 FAQ（home_faq_*）一致的英文 JSON-LD 注入由 scripts/ 注入 head；
// 此处渲染的可见区块负责满足"结构化数据须与页面内容一致"。
const FAQ_KEYS = ['q1', 'q2', 'q3', 'q4', 'q5'];

function buildExtraSections(current) {
  const wrap = document.createElement('div');
  wrap.className = 'wrap';

  // 相关工具（仅工具页：hub 页自身即分组列表，首页有自己的区块）
  if (current) {
    const related = TOOLS_LIST.filter((x) => x.group === current.group && x.id !== current.id).slice(0, 4);
    if (related.length) {
      const rel = document.createElement('section');
      rel.className = 'section';
      rel.id = 'sec-related';
      rel.innerHTML = `
        <span class="kicker" data-i18n="rel_title">Related tools</span>
        <h2 data-i18n="rel_subtitle">Keep going with these</h2>
        <div class="tool-grid" id="grid-related"></div>`;
      wrap.appendChild(rel);
      const grid = rel.querySelector('#grid-related');
      for (const tool of related) {
        const a = document.createElement('a');
        a.className = 'tool-tile';
        a.href = tool.href;
        a.innerHTML = `
          <span class="t-icon" aria-hidden="true">${tool.icon}</span>
          <span>
            <h3>${t(tool.nameKey)}</h3>
            <p>${t(tool.descKey)}</p>
          </span>`;
        grid.appendChild(a);
      }
    }
  }

  // 通用 FAQ（工具页 + hub 页；首页已有手写 FAQ 区，跳过）
  const path = location.pathname;
  if (!/(^|\/)index\.html?$/.test(path) && path !== '/') {
    const faq = document.createElement('section');
    faq.className = 'section';
    faq.id = 'sec-faq';
    faq.innerHTML = `
      <span class="kicker" data-i18n="home_faq_title">FAQ</span>
      <h2 data-i18n="home_faq_title">Frequently asked questions</h2>
      <div class="faq-list">
        ${FAQ_KEYS.map(
          (k) =>
            `<details class="faq-item"><summary data-i18n="home_faq_${k}"></summary><p data-i18n="home_faq_a${k.slice(1)}"></p></details>`
        ).join('')}
      </div>`;
    wrap.appendChild(faq);
  }

  return wrap.childElementCount ? wrap : null;
}

export function initLayout(activeTool) {
  const current = TOOLS_LIST.find((x) => x.id === activeTool);

  const network = document.createElement('div');
  network.className = 'site-network';
  network.innerHTML = SITE_NETWORK.map(
    (site) =>
      `<a href="${site.href || '#'}"${site.href ? '' : ' class="current" aria-current="page"'}>${t(site.key)}</a>`
  ).join('');

  const bar = document.createElement('header');
  bar.className = 'topbar';
  bar.innerHTML = `
    <a class="brand" href="https://aixuno.com/" title="Aixuno" aria-label="Aixuno home">Aixuno</a><span class="brand-sep">/</span><a class="brand brand-site" href="./index.html"><span class="grad">Devtools</span></a>
    <nav class="topnav">
      ${NAV_GROUPS.map((g) => `<a href="${g.href}" data-i18n="${g.key}">${t(g.key)}</a>`).join('')}
    </nav>
    <div class="topbar-right">
      <span class="privacy-badge">🔒 <span data-i18n="badge_privacy">Local processing · nothing is uploaded</span></span>
      <div class="lang-switch" role="group" aria-label="Language"></div>
    </div>`;

  const headerWrap = document.createElement('div');
  headerWrap.className = 'site-head';
  headerWrap.append(network, bar);
  document.body.prepend(headerWrap);

  // 相关工具 + 通用 FAQ 区（置于 footer 之前，apply() 之前完成 DOM 组装）
  const extras = buildExtraSections(current);
  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  footer.innerHTML = `
    <p class="footer-brand">Aixuno <span class="grad">Devtools</span></p>
    <p class="footer-tag" data-i18n="foot_tag">Free local utilities — files never leave your device.</p>
    <nav class="footer-nav">
      <a href="https://md.aixuno.com/">Markdown Converter</a>
      <a href="https://image.aixuno.com/">Image Tools</a>
      <a href="https://compress.aixuno.com/">File Compress</a>
      <a href="https://pdf.aixuno.com/">PDF Tools</a>
      <a href="https://scan.aixuno.com/">Document Scan</a>
      <a href="https://bg.aixuno.com/">AI Cutout</a>
      <a href="https://aixuno.com/">ID Photo</a>
      <a href="https://restore.aixuno.com/">Old Photo Restore</a>
      <a href="https://watermark.aixuno.com/">Video Watermark</a>
    </nav>
    <p class="footer-note" data-i18n="footer_note">100% local processing · no accounts · no uploads</p>`;
  if (extras) document.body.append(extras);
  document.body.append(footer);

  const langSwitch = bar.querySelector('.lang-switch');
  const renderNetwork = () => {
    network.innerHTML = SITE_NETWORK.map(
      (site) =>
        `<a href="${site.href || '#'}"${site.href ? '' : ' class="current" aria-current="page"'}>${t(site.key)}</a>`
    ).join('');
  };
  const ICON_GLOBE =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  const ICON_CHEVRON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const renderLang = () => {
    // 下拉式语言切换（对齐主站 aixuno.com：悬停/聚焦展开菜单）
    const current = LANGUAGES.find((l) => l.id === getLang()) || LANGUAGES[0];
    langSwitch.innerHTML = `
      <button class="lang-switch__btn" type="button" aria-haspopup="true">
        ${ICON_GLOBE}<span>${current.label}</span>${ICON_CHEVRON}
      </button>
      <div class="lang-switch__menu">
        ${LANGUAGES.map(
          (l) =>
            l.id === getLang()
              ? `<span class="lang-switch__item is-current" aria-current="true">${l.label}</span>`
              : `<button type="button" class="lang-switch__item" data-lang="${l.id}">${l.label}</button>`,
        ).join('')}
      </div>`;
    langSwitch.querySelectorAll('.lang-switch__item[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => setLang(btn.getAttribute('data-lang')));
    });
  };
  renderLang();
  apply();
  const syncTitle = () => {
    document.title = current ? `${t(current.nameKey)} — Aixuno Devtools` : t('home_page_title');
    renderNetwork();
  };
  window.addEventListener('langchange', () => {
    renderLang();
    apply();
    syncTitle();
  });
  syncTitle();
}
