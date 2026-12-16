import { initLayout } from '../layout.js';
import { TOOLS_LIST } from '../tools-list.js';
import { t } from '../i18n.js';

const GROUPS = ['files', 'images', 'videos', 'audios', 'text', 'daily', 'dev'];
const file = location.pathname.split('/').pop() || '';
const m = file.match(/^c-(\w+)\.html$/);
const group = m && GROUPS.includes(m[1]) ? m[1] : 'files';

initLayout(null);

function renderGrid() {
  const el = document.getElementById('hub-grid');
  if (!el) return;
  el.innerHTML = '';
  for (const tool of TOOLS_LIST.filter((x) => x.group === group)) {
    const a = document.createElement('a');
    a.className = 'tool-tile';
    a.href = tool.href;
    a.innerHTML = `
      <span class="t-icon" aria-hidden="true">${tool.icon}</span>
      <span>
        <h3>${t(tool.nameKey)}</h3>
        <p>${t(tool.descKey)}</p>
      </span>`;
    el.appendChild(a);
  }
}

renderGrid();
window.addEventListener('langchange', renderGrid);