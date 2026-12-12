import { api } from '../api.js';
import { toast, escapeHtml, apiErrorMessage, openModal } from '../util.js';
import { openScanModal } from './scan.js';

export function openGuestForm({ rows, guest, onSaved }) {
  const categories = [...new Set(rows.map((r) => r.Kategori).filter(Boolean))];

  const modal = openModal({
    title: guest ? 'Ubah Tamu' : 'Tambah Tamu',
    body: `
      ${guest ? '' : '<button type="button" class="btn btn--ghost btn--sm" id="open-scan" style="margin-bottom:16px;">Pindai dari dokumen</button>'}
      <form>
        <div class="field">
          <label for="nama">Nama</label>
          <input id="nama" name="Nama" required autofocus value="${escapeHtml(guest?.Nama)}" />
        </div>
        <div class="field">
          <label for="kategori">Kategori</label>
          <input id="kategori" name="Kategori" list="kategori-list" value="${escapeHtml(guest?.Kategori)}" placeholder="Keluarga, Kolega, VIP…" />
          <datalist id="kategori-list">${categories.map((c) => `<option value="${escapeHtml(c)}">`).join('')}</datalist>
        </div>
        <div class="field">
          <label for="alamat">Alamat</label>
          <textarea id="alamat" name="Alamat">${escapeHtml(guest?.Alamat)}</textarea>
        </div>
        <div class="field">
          <label for="catatan">Catatan (opsional)</label>
          <textarea id="catatan" name="Catatan">${escapeHtml(guest?.Catatan)}</textarea>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn">Simpan</button>
          <button type="button" class="btn btn--ghost" data-close>Batal</button>
        </div>
      </form>
    `,
  });

  modal.el.querySelector('#open-scan')?.addEventListener('click', () => {
    modal.tryClose();
    if (!modal.el.isConnected) openScanModal({ onSaved });
  });

  modal.el.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(
      ['Nama', 'Kategori', 'Alamat', 'Catatan'].map((key) => [key, fd.get(key).trim()]),
    );
    if (!payload.Nama) return toast('Nama wajib diisi');

    modal.setBusy(true);
    try {
      if (guest) await api().update(guest.ID, payload);
      else await api().add(payload);
      modal.close();
      toast(guest ? 'Perubahan disimpan' : 'Tamu ditambahkan');
      onSaved();
    } catch (err) {
      modal.setBusy(false);
      toast(apiErrorMessage(err));
    }
  });
}
