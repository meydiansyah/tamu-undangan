import { api } from '../api.js';
import { recognizeImage } from '../ocr.js';
import { toast } from '../util.js';

export async function renderScan(container) {
  container.innerHTML = `
    <h2 style="margin-bottom:18px;">Scan Dokumen Tulisan Tangan</h2>
    <div class="scan-layout">
      <div class="scan-photo" id="photo-box">
        <div class="scan-photo__placeholder">
          <p>Ambil foto dokumen tamu (form isian, kartu tamu, dsb).</p>
          <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <label class="btn" for="photo-camera">📷 Kamera</label>
            <label class="btn btn--ghost" for="photo-gallery" style="border: 1px solid var(--gold);">📁 Galeri</label>
          </div>
        </div>
        <input id="photo-camera" class="photo-input" type="file" accept="image/*" capture="environment" hidden />
        <input id="photo-gallery" class="photo-input" type="file" accept="image/*" hidden />
        <p class="ocr-status" id="ocr-status"></p>
      </div>
      <form class="card" id="scan-form">
        <p class="ocr-hint">Hasil pemindaian otomatis bisa meleset, terutama untuk tulisan tangan. Periksa dan perbaiki sebelum disimpan.</p>
        <div style="overflow-x:auto; margin-bottom:16px;">
          <table style="width:100%; border-collapse:collapse; text-align:left; font-size:0.85rem;">
            <thead>
              <tr style="border-bottom:1px solid var(--line);">
                <th style="padding:8px; width:35%; font-weight:500; color:var(--ink-soft);">Nama</th>
                <th style="padding:8px; width:20%; font-weight:500; color:var(--ink-soft);">Kategori</th>
                <th style="padding:8px; width:40%; font-weight:500; color:var(--ink-soft);">Alamat</th>
                <th style="padding:8px; width:5%; text-align:center;"></th>
              </tr>
            </thead>
            <tbody id="bulk-entries">
            </tbody>
          </table>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn--ghost" id="add-entry-btn" style="margin-right:auto;">+ Tambah Baris</button>
          <button type="submit" class="btn">Simpan Semua</button>
          <a class="btn btn--ghost" href="#/">Batal</a>
        </div>
      </form>
    </div>
  `;

  const photoBox = container.querySelector('#photo-box');
  const status = container.querySelector('#ocr-status');
  const inputs = container.querySelectorAll('.photo-input');
  const bulkEntries = container.querySelector('#bulk-entries');
  const addEntryBtn = container.querySelector('#add-entry-btn');
  let entryCount = 0;

  function createEntry(guest = { nama: '', alamat: '' }) {
    const tr = document.createElement('tr');
    tr.style.borderBottom = '1px solid #eee';
    tr.innerHTML = `
      <td style="padding:6px 4px;"><input name="Nama[]" value="${guest.nama}" required style="width:100%; padding:6px; border:1px solid var(--line); border-radius:4px; font-size:0.85rem;" /></td>
      <td style="padding:6px 4px;"><input name="Kategori[]" placeholder="Keluarga..." style="width:100%; padding:6px; border:1px solid var(--line); border-radius:4px; font-size:0.85rem;" /></td>
      <td style="padding:6px 4px;"><input name="Alamat[]" value="${guest.alamat}" style="width:100%; padding:6px; border:1px solid var(--line); border-radius:4px; font-size:0.85rem;" /></td>
      <td style="padding:6px 4px; text-align:center;"><button type="button" class="btn btn--ghost remove-btn" style="padding:4px 8px; font-size:14px; color:red; border:none;" title="Hapus Baris">✕</button></td>
    `;
    tr.querySelector('.remove-btn').addEventListener('click', () => tr.remove());
    return tr;
  }

  // Initial empty entry
  bulkEntries.appendChild(createEntry());

  addEntryBtn.addEventListener('click', () => {
    bulkEntries.appendChild(createEntry());
  });

  // Setup preview overlay
  photoBox.addEventListener('click', (e) => {
    if (e.target.tagName === 'IMG') {
      const overlay = document.createElement('div');
      overlay.className = 'img-preview-overlay';
      overlay.innerHTML = `<img src="${e.target.src}" />`;
      overlay.onclick = () => overlay.remove();
      document.body.appendChild(overlay);
    }
  });

  inputs.forEach(input => {
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      photoBox.querySelector('.scan-photo__placeholder')?.remove();
      const oldImg = photoBox.querySelector('img');
      if (oldImg) oldImg.remove();
      const img = document.createElement('img');
      img.src = url;
      photoBox.insertBefore(img, status);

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

    const rows = Array.from(bulkEntries.querySelectorAll('tr'))
      .filter((tr) => tr.querySelector('input[name="Nama[]"]').value.trim());

    if (rows.length === 0) {
      toast('Tidak ada data untuk disimpan');
      return;
    }

    btn.disabled = true;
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
      toast(`${successCount} tersimpan, ${failedRows.length} gagal — baris yang gagal tersisa di form, coba Simpan lagi`);
      btn.disabled = false;
      btn.textContent = originalText;
    } else {
      toast(`${successCount} tamu dari hasil scan ditambahkan`);
      location.hash = '#/';
    }
  });
}
