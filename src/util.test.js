// Run: node --test src/
import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryOptions, inCategory, exportName } from './util.js';
import { splitSheets, labelText, pageLayout, nudge, fitProblem, PRESETS } from './print.js';
import { NO_FILTER, applyFilters, placeOptions } from './filters.js';
import { buildPdf } from './pdf.js';
import { CFB } from 'xlsx/xlsx.mjs';
import { buildDocx } from './word.js';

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

test('label 103 rows sit where the real sheet has them', () => {
  const page = pageLayout(PRESETS.sheet195x133.config);
  assert.deepEqual(page, { pageWidthMm: 210, pageHeightMm: 297, marginLeftMm: 9.5 });
  const c = PRESETS.sheet195x133.config;
  assert.equal(c.marginTopMm + c.labelHeightMm / 2, 15.25); // middle of the first row
  assert.equal(c.labelHeightMm + c.gapYMm, 32.7); // row to row
  assert.equal(fitProblem(c), '');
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

test('the label PDF has one page per sheet and a valid object table', () => {
  const guests = Array.from({ length: 13 }, (_, i) => ({ Nama: i ? `Tamu ${i}` : 'Budi (Ketua) ’A’ 中' }));
  const pdf = Buffer.from(buildPdf(guests, PRESETS.sheet195x133.config)).toString('latin1');
  assert.match(pdf, /^%PDF-1\.4/);
  assert.match(pdf, /\/Count 2 /);
  assert.ok(pdf.includes("(Budi \\(Ketua\\) 'A' ?)"));
  const xref = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref, xref + 4), 'xref');
  [...pdf.slice(xref).matchAll(/(\d{10}) 00000 n/g)].forEach(([, offset], i) => {
    assert.ok(pdf.slice(Number(offset)).startsWith(`${i + 1} 0 obj`));
  });
});

test('the arrows can shift the print as far as the edge of the paper', () => {
  const config = { ...PRESETS.sheet195x133.config };
  for (let i = 0; i < 40; i++) nudge(config, 'marginLeftMm', -0.5);
  assert.equal(pageLayout(config).marginLeftMm, 0);
  nudge(config, 'marginTopMm', -50);
  assert.equal(config.marginTopMm, -5);
});

test('the Word file keeps the boxes of the sample file', () => {
  const guests = Array.from({ length: 13 }, (_, i) => ({ Nama: i ? `Tamu ${i}` : 'Drs. H. Muhammad Abdurrahman Siregar, M.Pd & Keluarga' }));
  const zip = CFB.read(buildDocx(guests), { type: 'array' });
  const doc = Buffer.from(CFB.find(zip, '/word/document.xml').content).toString('utf8');
  const boxes = doc.split('<v:shape ').slice(1);
  assert.equal(boxes.length, 13);
  assert.equal(doc.match(/<w:pageBreakBefore/g).length, 1);
  assert.match(boxes[5], /margin-left:366\.45pt;margin-top:92\.7pt;width:178\.55pt;height:91\.45pt/);
  assert.ok(boxes[1].indexOf('Tamu 1<') < boxes[1].indexOf('dan Keluarga<'));
  // A two-line name gives up the blank first line.
  const empty = (box) => box.split('<w:txbxContent>')[1].startsWith('<w:p><w:pPr><w:jc');
  assert.ok(!empty(boxes[0]));
  assert.ok(empty(boxes[1]));
});
