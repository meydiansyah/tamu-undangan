import { renderDashboard } from './views/dashboard.js';
import { renderGuestForm } from './views/guestForm.js';
import { renderScan } from './views/scan.js';
import { renderGenerate } from './views/generate.js';
import { renderSettings } from './views/settings.js';

const STAMP_SVG = `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <circle cx="16" cy="16" r="13" stroke="currentColor" stroke-width="2.4"/>
  <path d="M10 17.5 14 21.5 22 11.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const NAV = [
  ['#/', 'Buku Tamu'],
  ['#/tambah', 'Tambah Tamu'],
  ['#/scan', 'Scan Dokumen'],
  ['#/generate', 'Cetak Label'],
  ['#/settings', 'Pengaturan'],
];

const routes = [
  { re: /^#\/$/, view: renderDashboard, params: () => ({}) },
  { re: /^#\/tambah$/, view: renderGuestForm, params: () => ({}) },
  { re: /^#\/edit\/([^/]+)$/, view: renderGuestForm, params: (m) => ({ id: decodeURIComponent(m[1]) }) },
  { re: /^#\/scan$/, view: renderScan, params: () => ({}) },
  { re: /^#\/generate$/, view: renderGenerate, params: () => ({}) },
  { re: /^#\/settings$/, view: renderSettings, params: () => ({}) },
];

function renderShell() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <header class="topbar">
      <div class="topbar__brand">${STAMP_SVG} Buku Tamu Undangan</div>
      <nav class="topbar__nav" id="nav"></nav>
    </header>
    <main id="main"></main>
  `;
  document.getElementById('nav').innerHTML = NAV
    .map(([href, label]) => `<a href="${href}" data-href="${href}"><span>${label}</span></a>`)
    .join('');
}

function updateActiveNav() {
  const hash = location.hash || '#/';
  document.querySelectorAll('#nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.href === hash);
  });
}

async function route() {
  const hash = location.hash || '#/';
  updateActiveNav();
  const main = document.getElementById('main');
  const matched = routes.find((r) => r.re.test(hash));
  if (!matched) {
    main.innerHTML = '<div class="empty-state"><h3>Halaman tidak ditemukan</h3></div>';
    return;
  }
  const m = hash.match(matched.re);
  main.innerHTML = '';
  await matched.view(main, matched.params(m));
}

renderShell();
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
