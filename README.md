# Buku Tamu Undangan

PWA untuk mendata tamu undangan (dikelompokkan per kategori/alamat), memindai dokumen tulisan tangan jadi data tamu, dan mencetak label undangan sekaligus menandainya sebagai sudah dicetak — semuanya tersambung ke satu Google Sheet.

## Menjalankan

```
npm install
npm run dev
```

Buka URL yang ditampilkan. Tanpa konfigurasi apa pun, aplikasi berjalan dalam **mode demo**: data tersimpan di `localStorage` browser, cukup untuk mencoba semua fitur.

## Menyambung ke Google Sheets asli

Ikuti `apps-script/README.md` untuk deploy backend, lalu tempel URL Web App di halaman **Pengaturan**.

## Fitur

- **Buku Tamu** — daftar tamu dengan tab kategori, pencarian alamat/nama, tanda "Tercetak / Belum" bergaya cap tinta.
- **Tambah Tamu** — form manual.
- **Scan Dokumen** — foto dokumen → pembacaan otomatis (Tesseract.js) → form terisi untuk dikoreksi manual sebelum disimpan.
- **Cetak Label** — memilih kategori (atau semua), lalu mencetak tamu yang *belum* dicetak ke lembar label, tiap kategori mulai di lembar baru (grid label dapat disetel), lalu menandainya tercetak. Gunakan dialog cetak browser → "Simpan sebagai PDF" untuk hasil PDF.
- **Unduh Word / Excel** — dari daftar maupun halaman Cetak Label, berisi semua tamu di kategori yang dipilih.
- **Pengaturan** — sambungan spreadsheet, daftar kategori yang sedang dipakai.

## Diketahui belum sempurna (disengaja, lazy-by-design)

- Ukuran grid label di halaman Cetak Label adalah nilai standar sementara (`src/print.js`, `DEFAULT_LABEL_CONFIG`) — cetak uji ke kertas label 103 asli lalu sesuaikan angkanya di form Cetak Label.
- Ikon PWA masih SVG saja; belum ada ekspor PNG.
