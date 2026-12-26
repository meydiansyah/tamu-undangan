export function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = msg;
  // An open <dialog> sits in the top layer; a toast on <body> would be hidden behind it.
  (document.querySelector('dialog[open]') || document.body).appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

// Native <dialog>: focus trap, Escape, and focus return come with the browser.
export function openModal({ title, body, wide = false }) {
  const dlg = document.createElement('dialog');
  dlg.className = wide ? 'modal modal--wide' : 'modal';
  dlg.setAttribute('aria-labelledby', 'modal-title');
  dlg.innerHTML = `
    <div class="modal__head">
      <h2 id="modal-title">${escapeHtml(title)}</h2>
      <button type="button" class="modal__close" data-close aria-label="Tutup">✕</button>
    </div>
    ${body}
  `;

  let dirty = false;
  let busy = false;
  const close = () => {
    if (dlg.open) dlg.close();
    dlg.remove();
  };
  const tryClose = () => {
    if (busy) return;
    if (dirty && !confirm('Buang isian yang belum disimpan?')) return;
    close();
  };

  dlg.addEventListener('input', () => { dirty = true; });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); tryClose(); });
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) tryClose(); });

  document.body.appendChild(dlg);
  dlg.showModal();

  return {
    el: dlg,
    close,
    tryClose,
    markDirty: () => { dirty = true; },
    setBusy(value) {
      busy = value;
      dlg.querySelectorAll('button').forEach((b) => { b.disabled = value; });
    },
  };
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

export const ALL = 'Semua';
const NONE = 'Tanpa kategori';

// The chosen category is shared, so the print page opens on the tab picked in the list.
export const filter = { category: ALL };

// Sheet cells can come back as numbers, hence String().
export const categoryOf = (row) => String(row.Kategori ?? '').trim() || NONE;

export const categoryOptions = (rows) => [ALL, ...new Set(rows.map(categoryOf))];

export const inCategory = (rows, category) => (category === ALL ? rows : rows.filter((r) => categoryOf(r) === category));

// "Tamu_Undangan_VIP_2026-01-31.xlsx", without characters Windows refuses in a file name.
export function exportName(base, category, ext) {
  const part = category === ALL ? '' : `_${category.replace(/[\\/:*?"<>|\s]+/g, '-')}`;
  return `${base}${part}_${new Date().toISOString().slice(0, 10)}.${ext}`;
}

export function saveFile(bytes, type, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
