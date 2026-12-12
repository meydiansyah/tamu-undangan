import { api, isDemoMode } from '../api.js';
import { escapeHtml, apiErrorMessage } from '../util.js';

export async function renderSettings(container) {
  let rows = [];
  let loadError = null;
  try {
    rows = await api().list();
  } catch (err) {
    loadError = err;
  }
  const categories = [...new Set(rows.map((r) => r.Kategori).filter(Boolean))];

  container.innerHTML = `
    <a class="btn btn--ghost btn--sm back-link" href="#/">Kembali ke daftar</a>
    <h2 style="margin-bottom:18px;">Pengaturan</h2>

    <div class="card" style="margin-bottom:20px;">
      <h3 style="margin-bottom:10px; font-size:1.05rem;">Sambungan Spreadsheet</h3>
      <p style="color:var(--ink-soft); font-size:0.85rem;">
        ${isDemoMode()
          ? 'Belum tersambung. Data saat ini tersimpan sementara di aplikasi (mode demo). Set <code>VITE_APPS_SCRIPT_URL</code> di berkas <code>.env</code> lalu jalankan ulang aplikasi untuk menyambung ke spreadsheet asli. Lihat <code>apps-script/README.md</code> untuk langkah deploy-nya.'
          : loadError
            ? `<span style="color:var(--maroon);">${escapeHtml(apiErrorMessage(loadError))}</span>`
            : 'Tersambung ke Google Apps Script Web App (diatur lewat <code>.env</code>).'}
      </p>
    </div>

    <div class="card">
      <h3 style="margin-bottom:10px; font-size:1.05rem;">Kategori yang Dipakai</h3>
      <p style="color:var(--ink-soft); font-size:0.85rem;">Kategori baru bisa langsung diketik saat menambah tamu, tidak perlu didaftarkan di sini terlebih dahulu.</p>
      <div class="chip-list">
        ${categories.length ? categories.map((c) => `<span class="chip">${escapeHtml(c)}</span>`).join('') : '<span style="color:var(--ink-soft); font-size:0.85rem;">Belum ada kategori.</span>'}
      </div>
    </div>
  `;
}
