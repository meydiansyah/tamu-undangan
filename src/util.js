export function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function apiErrorMessage(err) {
  const msg = String(err?.message || err || '');
  if (msg.includes('Failed to fetch') || msg.toLowerCase().includes('cors')) {
    return 'Gagal terhubung ke spreadsheet. Periksa URL Apps Script di Pengaturan, dan pastikan deployment diatur "Who has access: Anyone" (bukan "Anyone with Google account").';
  }
  return `Gagal memuat data: ${msg}`;
}

export function errorCard(message) {
  return `
    <div class="empty-state">
      <h3>Gagal memuat data</h3>
      <p>${escapeHtml(message)}</p>
      <a class="btn btn--ghost" href="#/settings">Buka Pengaturan</a>
    </div>
  `;
}

export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}
