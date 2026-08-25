import { api } from '../api.js';
import { recognizeImage } from '../ocr.js';
import { toast, apiErrorMessage } from '../util.js';

export async function renderScan(container) {
  container.innerHTML = `
    <h2 style="margin-bottom:18px;">Scan Dokumen Tulisan Tangan</h2>
    <div class="scan-layout">
      <div class="scan-photo" id="photo-box">
        <div class="scan-photo__placeholder">
          <p>Ambil foto dokumen tamu (form isian, kartu tamu, dsb).</p>
          <label class="btn" for="photo-input">📷 Pilih / Ambil Foto</label>
        </div>
        <input id="photo-input" type="file" accept="image/*" capture="environment" hidden />
        <p class="ocr-status" id="ocr-status"></p>
      </div>
      <form class="card" id="scan-form">
        <p class="ocr-hint">Hasil pemindaian otomatis bisa meleset, terutama untuk tulisan tangan. Periksa dan perbaiki sebelum disimpan.</p>
        <div class="field">
          <label for="s-nama">Nama</label>
          <input id="s-nama" name="Nama" required />
        </div>
        <div class="field-row">
          <div class="field">
            <label for="s-kategori">Kategori</label>
            <input id="s-kategori" name="Kategori" placeholder="Keluarga, Kolega, VIP…" />
          </div>
          <div class="field">
            <label for="s-jumlah">Jumlah Tamu</label>
            <input id="s-jumlah" name="JumlahTamu" type="number" min="1" value="1" />
          </div>
        </div>
        <div class="field">
          <label for="s-alamat">Alamat</label>
          <textarea id="s-alamat" name="Alamat"></textarea>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn">Simpan ke Daftar</button>
          <a class="btn btn--ghost" href="#/">Batal</a>
        </div>
      </form>
    </div>
  `;

  const photoBox = container.querySelector('#photo-box');
  const status = container.querySelector('#ocr-status');
  const input = container.querySelector('#photo-input');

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
      status.textContent = 'Selesai membaca. Periksa hasil di form →';
      container.querySelector('#s-nama').value = result.nama;
      container.querySelector('#s-alamat').value = result.alamat;
    } catch (err) {
      status.textContent = 'Gagal membaca otomatis — isi manual di form →';
    }
  });

  container.querySelector('#scan-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api().add({
        Nama: fd.get('Nama').trim(),
        Kategori: fd.get('Kategori').trim(),
        Alamat: fd.get('Alamat').trim(),
        JumlahTamu: Number(fd.get('JumlahTamu')) || 1,
        Catatan: '',
      });
      toast('Tamu dari hasil scan ditambahkan');
      location.hash = '#/';
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  });
}
