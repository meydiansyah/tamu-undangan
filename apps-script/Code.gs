/**
 * Backend for Buku Tamu Undangan — bind this script to the target Google
 * Sheet (Extensions > Apps Script) and deploy as a Web App. See README.md
 * in this folder for the exact steps.
 */

const SHEET_NAME = 'TamuUndangan';
const HEADERS = ['ID', 'Nama', 'Kategori', 'Alamat', 'JumlahTamu', 'Catatan', 'SudahDicetak', 'DitambahkanPada', 'DicetakPada'];

// Isi ID spreadsheet di sini HANYA jika project Apps Script ini dibuat berdiri
// sendiri lewat script.google.com (bukan lewat Extensions > Apps Script dari
// dalam Sheet). Tanpa ini, SpreadsheetApp.getActiveSpreadsheet() akan
// bernilai null pada project berdiri sendiri dan setiap request akan gagal.
// ID diambil dari URL sheet: https://docs.google.com/spreadsheets/d/INI_ID_NYA/edit
const SPREADSHEET_ID = '';

function getSpreadsheet_() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error('Spreadsheet tidak ditemukan — isi SPREADSHEET_ID di Code.gs jika project ini dibuat lewat script.google.com (bukan lewat Extensions > Apps Script dari dalam Sheet).');
  }
  return ss;
}

function getSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
  }
  return sheet;
}

function jsonOut_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function rowToObject_(row) {
  const obj = {};
  HEADERS.forEach((h, i) => { obj[h] = row[i]; });
  obj.SudahDicetak = obj.SudahDicetak === true || obj.SudahDicetak === 'TRUE';
  return obj;
}

function findRowIndex_(sheet, id) {
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (values[i][0] === id) return i + 1; // 1-indexed sheet row
  }
  return -1;
}

function doGet(e) {
  try {
    const action = e && e.parameter && e.parameter.action;
    if (action === 'list') {
      const sheet = getSheet_();
      const values = sheet.getDataRange().getValues();
      const rows = values.slice(1).filter((r) => r[0] !== '').map(rowToObject_);
      return jsonOut_(rows);
    }
    return jsonOut_({ error: 'Aksi tidak dikenal' });
  } catch (err) {
    return jsonOut_({ error: String(err) });
  }
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonOut_({ error: 'Body tidak valid' });
  }
  try {
    const sheet = getSheet_();
    switch (body.action) {
      case 'add': return jsonOut_(addRow_(sheet, body));
      case 'update': return jsonOut_(updateRow_(sheet, body));
      case 'delete': return jsonOut_(deleteRow_(sheet, body));
      case 'markPrinted': return jsonOut_(markPrinted_(sheet, body));
      default: return jsonOut_({ error: 'Aksi tidak dikenal' });
    }
  } catch (err) {
    return jsonOut_({ error: String(err) });
  }
}

function addRow_(sheet, body) {
  const id = Utilities.getUuid();
  const now = new Date().toISOString();
  const row = [id, body.Nama || '', body.Kategori || '', body.Alamat || '', body.JumlahTamu || 1, body.Catatan || '', false, now, ''];
  sheet.appendRow(row);
  return rowToObject_(row);
}

function updateRow_(sheet, body) {
  const rowIndex = findRowIndex_(sheet, body.ID);
  if (rowIndex === -1) throw new Error('Tamu tidak ditemukan');
  HEADERS.forEach((h, i) => {
    if (h === 'ID' || body[h] === undefined) return;
    sheet.getRange(rowIndex, i + 1).setValue(body[h]);
  });
  const values = sheet.getRange(rowIndex, 1, 1, HEADERS.length).getValues()[0];
  return rowToObject_(values);
}

function deleteRow_(sheet, body) {
  const rowIndex = findRowIndex_(sheet, body.ID);
  if (rowIndex === -1) throw new Error('Tamu tidak ditemukan');
  sheet.deleteRow(rowIndex);
  return { ok: true };
}

function markPrinted_(sheet, body) {
  const values = sheet.getDataRange().getValues();
  const now = new Date().toISOString();
  const ids = body.ids === 'all-unprinted'
    ? values.slice(1).filter((r) => r[0] && r[6] !== true && r[6] !== 'TRUE').map((r) => r[0])
    : (body.ids || []);
  const idSet = new Set(ids);
  const updated = [];
  for (let i = 1; i < values.length; i++) {
    if (idSet.has(values[i][0])) {
      sheet.getRange(i + 1, 7).setValue(true);
      sheet.getRange(i + 1, 9).setValue(now);
      updated.push(values[i][0]);
    }
  }
  return { updated };
}
