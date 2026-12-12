import { api } from '../api.js';
import { recognizeImage } from '../ocr.js';
import { toast, escapeHtml, openModal } from '../util.js';

export function openScanModal({ onSaved }) {
  const modal = openModal({
    title: 'Pindai Dokumen Tulisan Tangan',
    wide: true,
    body: `
      <div class="scan-layout">
        <div class="scan-photo" id="photo-box">
          <div class="scan-photo__placeholder">
            <p>Ambil foto dokumen tamu (form isian, kartu tamu, dsb).</p>
            <div class="form-actions form-actions--center">
              <button type="button" class="btn" data-pick="photo-camera">Kamera</button>
              <button type="button" class="btn btn--ghost" data-pick="photo-gallery">Galeri</button>
            </div>
          </div>
          <input id="photo-camera" class="photo-input" type="file" accept="image/*" capture="environment" hidden />
          <input id="photo-gallery" class="photo-input" type="file" accept="image/*" hidden />
          <p class="ocr-status" id="ocr-status" role="status"></p>
        </div>
        <form id="scan-form">
          <p class="ocr-hint">Hasil pemindaian otomatis bisa meleset, terutama untuk tulisan tangan. Periksa dan perbaiki sebelum disimpan.</p>
          <div class="scan-entries-head" aria-hidden="true"><span>Nama</span><span>Kategori</span><span>Alamat</span></div>
          <div id="bulk-entries"></div>
          <div class="form-actions form-actions--wrap">
            <button type="button" class="btn btn--ghost" id="add-entry-btn" style="margin-right:auto;">+ Tambah Baris</button>
            <button type="submit" class="btn">Simpan Semua</button>
            <button type="button" class="btn btn--ghost" data-close>Batal</button>
          </div>
        </form>
      </div>
    `,
  });
  const container = modal.el;

  const photoBox = container.querySelector('#photo-box');
  const status = container.querySelector('#ocr-status');
  const inputs = container.querySelectorAll('.photo-input');
  const bulkEntries = container.querySelector('#bulk-entries');
  const addEntryBtn = container.querySelector('#add-entry-btn');
  let entryCount = 0;

  function createEntry(guest = { nama: '', alamat: '' }) {
    const row = document.createElement('div');
    row.className = 'scan-entry';
    // OCR output comes from a photo, so it is escaped like any other outside input.
    row.innerHTML = `
      <input name="Nama[]" value="${escapeHtml(guest.nama)}" placeholder="Nama" aria-label="Nama" required />
      <input name="Kategori[]" placeholder="Kategori" aria-label="Kategori" />
      <input name="Alamat[]" value="${escapeHtml(guest.alamat)}" placeholder="Alamat" aria-label="Alamat" />
      <button type="button" class="btn btn--ghost btn--sm scan-entry__remove" aria-label="Hapus baris">✕</button>
    `;
    row.querySelector('.scan-entry__remove').addEventListener('click', () => row.remove());
    return row;
  }

  // Initial empty entry
  bulkEntries.appendChild(createEntry());

  addEntryBtn.addEventListener('click', () => {
    bulkEntries.appendChild(createEntry());
  });

  container.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.addEventListener('click', () => container.querySelector(`#${btn.dataset.pick}`).click());
  });

  // Setup preview overlay
  photoBox.addEventListener('click', (e) => {
    const zoom = e.target.closest('.scan-zoom');
    if (!zoom) return;
    const overlay = document.createElement('button');
    overlay.type = 'button';
    overlay.className = 'img-preview-overlay';
    overlay.setAttribute('aria-label', 'Tutup foto');
    overlay.innerHTML = `<img src="${zoom.querySelector('img').src}" alt="Foto dokumen diperbesar" />`;
    const dismiss = () => { overlay.remove(); zoom.focus(); };
    overlay.addEventListener('click', dismiss);
    // Escape closes only the photo, not the dialog underneath.
    overlay.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); dismiss(); }
    });
    container.appendChild(overlay);
    overlay.focus();
  });

  inputs.forEach(input => {
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      photoBox.querySelector('.scan-photo__placeholder')?.remove();
      photoBox.querySelector('.scan-zoom')?.remove();
      const zoom = document.createElement('button');
      zoom.type = 'button';
      zoom.className = 'scan-zoom';
      zoom.setAttribute('aria-label', 'Perbesar foto');
      const img = document.createElement('img');
      img.src = url;
      img.alt = 'Foto dokumen';
      zoom.append(img);
      photoBox.insertBefore(zoom, status);

      status.textContent = 'Membaca tulisan… 0%';
      try {
        const result = await recognizeImage(file, (p) => {
          status.textContent = `Membaca tulisan… ${Math.round(p * 100)}%`;
        });
        status.textContent = `Selesai membaca. Ditemukan ${result.guests.length} nama.`;
        bulkEntries.innerHTML = '';
        if (result.guests.length === 0) {
          bulkEntries.appendChild(createEntry());
        } else {
          result.guests.forEach(g => bulkEntries.appendChild(createEntry(g)));
          modal.markDirty();
        }
      } catch (err) {
        console.error("OCR Error:", err);
        status.textContent = `Gagal: ${err.message}`;
      }
      
      // Reset input so the same file can be chosen again if needed
      input.value = '';
    });
  });

  container.querySelector('#scan-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.textContent;

    const rows = Array.from(bulkEntries.querySelectorAll('.scan-entry'))
      .filter((tr) => tr.querySelector('input[name="Nama[]"]').value.trim());

    if (rows.length === 0) {
      toast('Tidak ada data untuk disimpan');
      return;
    }

    modal.setBusy(true);
    let successCount = 0;
    const failedRows = [];

    // ponytail: sequential, not Promise.all — Apps Script can't handle many
    // concurrent writes to the same sheet, so firing them all at once drops
    // requests non-deterministically (was the cause of inconsistent save counts).
    for (let i = 0; i < rows.length; i++) {
      const tr = rows[i];
      btn.textContent = `Menyimpan… (${i + 1}/${rows.length})`;
      try {
        await api().add({
          Nama: tr.querySelector('input[name="Nama[]"]').value.trim(),
          Kategori: tr.querySelector('input[name="Kategori[]"]').value.trim(),
          Alamat: tr.querySelector('input[name="Alamat[]"]').value.trim(),
          Catatan: '',
        });
        successCount++;
      } catch (err) {
        failedRows.push(tr);
      }
    }

    if (failedRows.length) {
      bulkEntries.innerHTML = '';
      failedRows.forEach((tr) => bulkEntries.appendChild(tr));
      modal.setBusy(false);
      btn.textContent = originalText;
      toast(`${successCount} tersimpan, ${failedRows.length} gagal. Baris yang gagal masih ada di form, coba Simpan lagi.`);
    } else {
      modal.close();
      toast(`${successCount} tamu dari hasil pindaian ditambahkan`);
    }
    if (successCount) onSaved();
  });
}
