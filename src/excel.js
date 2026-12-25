import * as XLSX from 'xlsx';
import { exportName } from './util.js';

export function exportExcel(rows, category) {
  // Define columns to export
  const exportData = rows.map(r => ({
    'ID (Jangan Diubah)': r.ID,
    'Nama': r.Nama,
    'Alamat': r.Alamat || '',
    'Kategori': r.Kategori || '',
    'Catatan': r.Catatan || '',
    'Tercetak?': r.SudahDicetak ? 'Ya' : 'Belum'
  }));

  const worksheet = XLSX.utils.json_to_sheet(exportData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Daftar Tamu");

  // Generate file and trigger download
  XLSX.writeFile(workbook, exportName('Tamu_Undangan', category, 'xlsx'));
}

export async function importExcel(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        
        // Take the first sheet
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        
        // Convert to JSON
        const rawJson = XLSX.utils.sheet_to_json(worksheet);
        
        // Map to our database format
        const parsedGuests = rawJson.map(row => {
          return {
            ID: row['ID (Jangan Diubah)'], // Will be undefined for new rows, which is fine
            Nama: row['Nama'] || row['nama'] || row['NAMA'] || '',
            Alamat: row['Alamat'] || row['alamat'] || row['ALAMAT'] || '',
            Kategori: row['Kategori'] || row['kategori'] || row['KATEGORI'] || '',
            Catatan: row['Catatan'] || row['catatan'] || row['CATATAN'] || ''
          };
        }).filter(g => g.Nama); // Nama is required

        resolve(parsedGuests);
      } catch (err) {
        reject(new Error("Gagal membaca file Excel. Pastikan formatnya benar."));
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca file"));
    reader.readAsArrayBuffer(file);
  });
}
