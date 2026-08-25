# Menyambungkan ke Google Sheets

1. Buka atau buat Google Sheet yang akan jadi sumber data tamu undangan.
2. Menu **Ekstensi → Apps Script**.
3. Hapus isi `Code.gs` bawaan, tempel isi `apps-script/Code.gs` dari folder ini.
4. Simpan project (nama bebas, mis. "Buku Tamu Backend").
5. Klik **Deploy → New deployment**.
   - Pilih tipe **Web app**.
   - **Execute as**: Me.
   - **Who has access**: Anyone.
   - Klik **Deploy**, izinkan akses saat diminta.
6. Salin URL Web App yang muncul (diakhiri `/exec`).
7. Buka aplikasi Buku Tamu → **Pengaturan** → tempel URL tersebut → **Simpan Sambungan**.

Sheet tab bernama `TamuUndangan` akan dibuat otomatis (beserta header kolom) saat pertama kali diakses jika belum ada.

## Update kode nanti
Kalau `Code.gs` diubah lagi, ulangi dari langkah 5 tapi pilih **Manage deployments → Edit → New version** supaya URL yang sama tetap berlaku (deployment baru menghasilkan URL baru).

## Error "blocked by CORS policy" di browser
Ini hampir selalu berarti **Who has access** deployment bukan **Anyone** (mis. masih "Anyone with Google account" atau "Only myself") — Google lalu mengarahkan request ke halaman login yang tidak mengirim header CORS, sehingga browser memblokirnya. Perbaikannya:

1. Apps Script editor → **Deploy → Manage deployments**.
2. Klik ikon pensil pada deployment aktif → ubah **Who has access** jadi **Anyone** → **Deploy** (pilih **New version**).
3. URL `/exec` biasanya tetap sama; kalau berubah, tempel ulang di halaman **Pengaturan** aplikasi.
