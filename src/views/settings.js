import { api, getAppsScriptUrl, setAppsScriptUrl, isDemoMode } from '../api.js';
import { toast, escapeHtml, apiErrorMessage } from '../util.js';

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
    <h2 style="margin-bottom:18px;">Pengaturan</h2>

    <div class="card" style="margin-bottom:20px;">
      <h3 style="margin-bottom:10px; font-size:1.05rem;">Sambungan Spreadsheet</h3>
      <p style="color:var(--ink-soft); font-size:0.85rem; margin-bottom:14px;">
        ${isDemoMode()
          ? 'Belum tersambung — data saat ini tersimpan di perangkat ini saja (mode demo). Deploy Google Apps Script lalu tempel URL-nya di sini untuk menyambung ke spreadsheet asli. Lihat <code>apps-script/README.md</code> untuk langkahnya.'
          : loadError
            ? `<span style="color:var(--maroon);">${escapeHtml(apiErrorMessage(loadError))}</span>`
            : 'Tersambung ke Google Apps Script Web App.'}
      </p>
      <form id="url-form">
        <div class="field">
          <label for="ags-url">URL Google Apps Script Web App</label>
          <input id="ags-url" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${escapeHtml(getAppsScriptUrl())}" />
        </div>
        <div class="form-actions">
          <button type="submit" class="btn">Simpan Sambungan</button>
          ${getAppsScriptUrl() ? '<button type="button" class="btn btn--ghost" id="clear-url">Lepas Sambungan (mode demo)</button>' : ''}
        </div>
      </form>
    </div>

    <div class="card">
      <h3 style="margin-bottom:10px; font-size:1.05rem;">Kategori yang Dipakai</h3>
      <p style="color:var(--ink-soft); font-size:0.85rem;">Kategori baru bisa langsung diketik saat menambah tamu — tidak perlu didaftarkan di sini terlebih dahulu.</p>
      <div class="chip-list">
        ${categories.length ? categories.map((c) => `<span class="chip">${escapeHtml(c)}</span>`).join('') : '<span style="color:var(--ink-soft); font-size:0.85rem;">Belum ada kategori.</span>'}
      </div>
    </div>
  `;

  container.querySelector('#url-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const url = container.querySelector('#ags-url').value.trim();
    setAppsScriptUrl(url);
    toast(url ? 'Tersambung ke spreadsheet' : 'Sambungan dilepas — kembali ke mode demo');
    renderSettings(container);
  });

  container.querySelector('#clear-url')?.addEventListener('click', () => {
    setAppsScriptUrl('');
    toast('Sambungan dilepas — kembali ke mode demo');
    renderSettings(container);
  });
}
