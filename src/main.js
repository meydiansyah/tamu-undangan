import { renderDashboard } from './views/dashboard.js';
import { renderGuestForm } from './views/guestForm.js';
import { renderScan } from './views/scan.js';
import { renderGenerate } from './views/generate.js';
import { renderSettings } from './views/settings.js';

const STAMP_SVG = `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <circle cx="16" cy="16" r="13" stroke="currentColor" stroke-width="2.4"/>
  <path d="M10 17.5 14 21.5 22 11.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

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
  `;
}

async function route() {
  const appPassword = import.meta.env.VITE_APP_PASSWORD;
  const main = document.getElementById('main');

  if (appPassword && localStorage.getItem('tamu.session') !== appPassword) {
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
        route();
      } else {
        alert('Kata sandi salah!');
      }
    });
    return;
  }

  const hash = location.hash || '#/';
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
