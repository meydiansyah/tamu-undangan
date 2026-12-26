// Run: node --test src/
import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryOptions, inCategory, exportName } from './util.js';
import { splitSheets, labelText, pageLayout, PRESETS } from './print.js';
import { NO_FILTER, applyFilters, placeOptions } from './filters.js';

test('guests are grouped by category', () => {
  const rows = [{ Kategori: 'VIP' }, { Kategori: 'VIP ' }, { Kategori: 2024 }, { Kategori: '' }, {}];
  assert.deepEqual(categoryOptions(rows), ['Semua', 'VIP', '2024', 'Tanpa kategori']);
  assert.equal(inCategory(rows, 'Semua').length, 5);
  assert.equal(inCategory(rows, 'VIP').length, 2);
  assert.equal(inCategory(rows, '2024').length, 1);
  assert.equal(inCategory(rows, 'Tanpa kategori').length, 2);
});

test('file names carry the category', () => {
  assert.match(exportName('Label', 'Semua', 'docx'), /^Label_\d{4}-\d\d-\d\d\.docx$/);
  assert.match(exportName('Label', 'RT 01/RW 02', 'docx'), /^Label_RT-01-RW-02_\d{4}-\d\d-\d\d\.docx$/);
});

test('every category starts on a new sheet', () => {
  const guests = ['A', 'B', 'A', 'A', 'Semua', ''].map((Kategori, i) => ({ Nama: i, Kategori }));
  const sheets = splitSheets(guests, { cols: 2, rows: 1 });
  assert.deepEqual(sheets.map((s) => s.map((g) => g.Nama)), [[0, 2], [3], [1], [4], [5]]);
});

test('labels follow the wording of the Word file', () => {
  assert.deepEqual(labelText({ Nama: 'Hamdani', Alamat: '-Di Pariaman' }), { names: ['Hamdani'], rest: ['dan Keluarga', 'di-', 'Pariaman'] });
  assert.deepEqual(labelText({ Nama: 'Poni Warman & Keluarga', Alamat: 'Di Tempat' }), { names: ['Poni Warman'], rest: ['dan Keluarga', 'di-', 'Tempat'] });
  assert.deepEqual(labelText({ Nama: 'Keluarga Besar Perangkat Nagari' }).rest, ['di-', 'Tempat']);
  assert.deepEqual(labelText({ Nama: 'Dipo', Alamat: 'Dipo Negoro' }).rest, ['dan Keluarga', 'di-', 'Dipo Negoro']);
  assert.deepEqual(labelText({ Nama: 'Majelis Guru SDN 02' }), { names: ['Bapak /Ibu', 'Majelis Guru SDN 02'], rest: ['di-', 'Tempat'] });
  assert.deepEqual(labelText({ Nama: 'Merysa dan Partner', Alamat: '-Di Tempat' }).rest, ['di-', 'Tempat']);
});

test('label 103 lands where the Word file prints it', () => {
  const page = pageLayout(PRESETS.label103.config);
  assert.deepEqual(page, { pageWidthMm: 213, pageHeightMm: 330, marginLeftMm: 11 });
});

test('list filters combine, sort and find duplicates', () => {
  const rows = [
    { Nama: 'Widia', Alamat: 'Di tempat', Kategori: 'A', SudahDicetak: true },
    { Nama: 'Arni & Keluarga', Alamat: 'Padang', Kategori: 'A', SudahDicetak: false },
    { Nama: 'arni', Alamat: '', Kategori: 'B', SudahDicetak: false },
  ];
  const names = (f, category = 'Semua') => applyFilters(rows, category, { ...NO_FILTER, ...f }).map((r) => r.Nama);
  assert.deepEqual(names({ status: 'belum', place: 'tempat' }), ['arni']);
  assert.deepEqual(names({ sort: 'za' }, 'A'), ['Widia', 'Arni & Keluarga']);
  assert.deepEqual(names({ dupes: true }, 'A'), ['Arni & Keluarga']);
  assert.deepEqual(placeOptions(rows).map((p) => [p.label, p.count]), [['Padang', 1], ['Tempat', 2]]);
  assert.equal(labelText({ Alamat: 'Di tempat' }).rest.at(-1), 'Tempat');
});
