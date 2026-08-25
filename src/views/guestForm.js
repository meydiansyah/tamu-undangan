import { api } from '../api.js';
import { toast, escapeHtml, apiErrorMessage, errorCard } from '../util.js';

export async function renderGuestForm(container, { id } = {}) {
  container.innerHTML = '<div class="empty-state">Memuat…</div>';
  let rows;
  try {
    rows = await api().list();
  } catch (err) {
    container.innerHTML = errorCard(apiErrorMessage(err));
    return;
  }
  const categories = [...new Set(rows.map((r) => r.Kategori).filter(Boolean))];
  const existing = id ? rows.find((r) => r.ID === id) : null;

  container.innerHTML = `
    <h2 style="margin-bottom:18px;">${existing ? 'Ubah Tamu' : 'Tambah Tamu'}</h2>
    <form class="card" id="guest-form">
      <div class="field">
        <label for="nama">Nama</label>
        <input id="nama" name="Nama" required value="${escapeHtml(existing?.Nama || '')}" />
      </div>
      <div class="field-row">
        <div class="field">
          <label for="kategori">Kategori</label>
          <input id="kategori" name="Kategori" list="kategori-list" value="${escapeHtml(existing?.Kategori || '')}" placeholder="Keluarga, Kolega, VIP…" />
          <datalist id="kategori-list">${categories.map((c) => `<option value="${escapeHtml(c)}">`).join('')}</datalist>
        </div>
        <div class="field">
          <label for="jumlah">Jumlah Tamu</label>
          <input id="jumlah" name="JumlahTamu" type="number" min="1" value="${existing?.JumlahTamu || 1}" />
        </div>
      </div>
      <div class="field">
        <label for="alamat">Alamat</label>
        <textarea id="alamat" name="Alamat">${escapeHtml(existing?.Alamat || '')}</textarea>
      </div>
      <div class="field">
        <label for="catatan">Catatan (opsional)</label>
        <textarea id="catatan" name="Catatan">${escapeHtml(existing?.Catatan || '')}</textarea>
      </div>
      <div class="form-actions">
        <button type="submit" class="btn">Simpan</button>
        <a class="btn btn--ghost" href="#/">Batal</a>
      </div>
    </form>
  `;

  container.querySelector('#guest-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      Nama: fd.get('Nama').trim(),
      Kategori: fd.get('Kategori').trim(),
      Alamat: fd.get('Alamat').trim(),
      JumlahTamu: Number(fd.get('JumlahTamu')) || 1,
      Catatan: fd.get('Catatan').trim(),
    };
    try {
      if (existing) {
        await api().update(existing.ID, payload);
        toast('Perubahan disimpan');
      } else {
        await api().add(payload);
        toast('Tamu ditambahkan');
      }
      location.hash = '#/';
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  });
}
