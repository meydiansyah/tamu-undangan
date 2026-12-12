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
    throw new Error('Spreadsheet tidak ditemukan. Isi SPREADSHEET_ID di Code.gs jika project ini dibuat lewat script.google.com (bukan lewat Extensions > Apps Script dari dalam Sheet).');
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
  // One writer at a time: the batch actions read row numbers first and write after,
  // so rows must not shift in between.
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    const sheet = getSheet_();
    switch (body.action) {
      case 'add': return jsonOut_(addRow_(sheet, body));
      case 'update': return jsonOut_(updateRow_(sheet, body));
      case 'delete': return jsonOut_(deleteRow_(sheet, body));
      case 'markPrinted': return jsonOut_(markPrinted_(sheet, body));
      case 'bulkUpdate': return jsonOut_(bulkUpdate_(sheet, body.ids, body.patch));
      case 'bulkDelete': return jsonOut_(bulkDelete_(sheet, body.ids));
      default: return jsonOut_({ error: 'Aksi tidak dikenal' });
    }
  } catch (err) {
    return jsonOut_({ error: String(err) });
  } finally {
    lock.releaseLock();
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
  const ids = body.ids === 'all-unprinted'
    ? sheet.getDataRange().getValues().slice(1)
      .filter((r) => r[0] && r[6] !== true && r[6] !== 'TRUE').map((r) => r[0])
    : (body.ids || []);
  return bulkUpdate_(sheet, ids, { SudahDicetak: true, DicetakPada: new Date().toISOString() });
}

// Sheet row numbers (1-indexed, header is row 1) of the given IDs, top to bottom.
function findRows_(sheet, ids) {
  const wanted = new Set(ids || []);
  const values = sheet.getDataRange().getValues();
  const found = [];
  for (let i = 1; i < values.length; i++) {
    if (wanted.has(values[i][0])) found.push({ row: i + 1, id: values[i][0] });
  }
  return found;
}

// Puts the same values on many rows with one write per column, not one per cell.
function bulkUpdate_(sheet, ids, patch) {
  const found = findRows_(sheet, ids);
  if (found.length) {
    HEADERS.forEach((h, i) => {
      if (h === 'ID' || !patch || patch[h] === undefined) return;
      const column = String.fromCharCode(65 + i);
      sheet.getRangeList(found.map((f) => column + f.row)).setValue(patch[h]);
    });
  }
  return { updated: found.map((f) => f.id) };
}

// Deletes neighbouring rows together, working from the bottom so numbers above stay valid.
function bulkDelete_(sheet, ids) {
  const rows = findRows_(sheet, ids).map((f) => f.row);
  // Sheets refuses to delete every non-frozen row, so keep a spare one.
  if (rows.length && rows.length >= sheet.getMaxRows() - 1) sheet.insertRowAfter(sheet.getMaxRows());
  let end = rows.length - 1;
  while (end >= 0) {
    let start = end;
    while (start > 0 && rows[start - 1] === rows[start] - 1) start--;
    sheet.deleteRows(rows[start], end - start + 1);
    end = start - 1;
  }
  return { deleted: rows.length };
}
