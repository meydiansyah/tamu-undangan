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
    <header class="app-header">
      <div class="app-header__brand">${STAMP_SVG} Buku Tamu</div>
    </header>
    <main id="main"></main>
    <nav class="bottom-nav" id="nav"></nav>
  `;
  
  // Mobile app icons for navigation
  const navIcons = {
    '#/': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/></svg>`,
    '#/tambah': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14m-7-7h14"/></svg>`,
    '#/scan': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7v2a2 2 0 002 2h14a2 2 0 002-2V7m-9 5v8m-4-8v8m8-8v8"/></svg>`, // Note: simple scan icon
    '#/generate': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2m-4-4H8v8h8v-8z"/></svg>`,
    '#/settings': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z"/></svg>`
  };

  document.getElementById('nav').innerHTML = NAV
    .map(([href, label]) => `<a href="${href}" data-href="${href}">
      ${navIcons[href] || ''}
      <span>${label}</span>
    </a>`)
    .join('');
}

function updateActiveNav() {
  let hash = location.hash || '#/';
  // Treat /edit/... as active for / (Buku Tamu) or keep it untoggled.
  // We can just strip edit/tambah specific active toggles since they aren't in nav anymore.
  if (hash.startsWith('#/edit/') || hash === '#/tambah' || hash === '#/scan') {
    // Keep 'Buku Tamu' active when we are deep in forms.
    hash = '#/';
  }
  document.querySelectorAll('#nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.href === hash);
  });
}

async function route() {
  const appPassword = import.meta.env.VITE_APP_PASSWORD;
  if (appPassword && localStorage.getItem('tamu.session') !== appPassword) {
    document.getElementById('nav').style.display = 'none';
    const main = document.getElementById('main');
    main.innerHTML = `
      <div class="card" style="margin: 40px auto; text-align:center;">
        <h2 style="margin-bottom: 8px;">Aplikasi Terkunci</h2>
        <p style="color:var(--ink-soft); margin-bottom: 24px; font-size: 0.9rem;">Masukkan kata sandi untuk mengakses buku tamu.</p>
        <form id="login-form">
          <div class="field">
            <input type="password" id="login-pass" placeholder="Kata sandi..." required autofocus />
          </div>
          <button type="submit" class="btn" style="width:100%">Buka Akses</button>
        </form>
      </div>
    `;
    
    document.getElementById('login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const pass = document.getElementById('login-pass').value;
      if (pass === appPassword) {
        localStorage.setItem('tamu.session', pass);
        document.getElementById('nav').style.display = '';
        route();
      } else {
        alert('Kata sandi salah!');
      }
    });
    return;
  }

  document.getElementById('nav').style.display = '';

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
