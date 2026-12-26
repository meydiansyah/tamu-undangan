// Label PDF with the same geometry as the print sheet (src/print.js). Text only, so it is
// written by hand like the .docx: Helvetica-Bold is built into every PDF reader and has
// the same letter widths as Arial Bold.
import {
  labelText, loadLabelConfig, pageLayout, splitSheets,
} from './print.js';
import { exportName, saveFile } from './util.js';

const pt = (mm) => (mm * 72) / 25.4;
const num = (n) => Number(n.toFixed(2));
const CELL_PAD = pt(2.6);
const LINE = 1.38; // Word's 1.2 line spacing in Arial

// Helvetica-Bold advance widths for characters 32 to 126, in 1/1000 of the font size.
const WIDTHS = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

const widthOf = (text, size) => [...text]
  .reduce((sum, c) => sum + (WIDTHS[c.charCodeAt(0) - 32] ?? 611), 0) * (size / 1000);

// The built-in fonts only know Latin-1; phone keyboards like to type curly quotes.
const latin1 = (text) => String(text)
  .normalize('NFC')
  .replace(/[‘’]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/[–—]/g, '-')
  .replace(/\s+/g, ' ')
  .replace(/[^\x20-\x7E\xA0-\xFF]/gu, '?');

// Breaks between words; a single word wider than the label is left to be clipped.
export function wrap(text, size, width) {
  const lines = [];
  for (const word of latin1(text).split(' ')) {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && widthOf(joined, size) <= width) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

function labelOps(guest, x, top, width, height, config) {
  const { names, rest } = labelText(guest);
  const lines = [
    ...names.flatMap((text) => wrap(text, config.nameFontPt, width - 2 * CELL_PAD).map((line) => [line, config.nameFontPt])),
    ...rest.flatMap((text) => wrap(text, config.addressFontPt, width - 2 * CELL_PAD).map((line) => [line, config.addressFontPt])),
  ];
  const block = lines.reduce((sum, [, size]) => sum + size * LINE, 0);
  // PDF counts from the bottom of the page, so lines go downwards by subtracting.
  let y = top - Math.max(0, (height - block) / 2);
  const text = lines.map(([line, size]) => {
    const baseline = y - size * ((LINE - 1) / 2 + 0.8);
    y -= size * LINE;
    const escaped = line.replace(/[\\()]/g, '\\$&');
    return `BT /F1 ${size} Tf ${num(x + (width - widthOf(line, size)) / 2)} ${num(baseline)} Td (${escaped}) Tj ET`;
  });
  // Clipped to the label, like the print sheet.
  return `q ${num(x)} ${num(top - height)} ${num(width)} ${num(height)} re W n\n${text.join('\n')}\nQ`;
}

export function buildPdf(guests, config) {
  const page = pageLayout(config);
  const size = `[0 0 ${num(pt(page.pageWidthMm))} ${num(pt(page.pageHeightMm))}]`;
  const width = pt(config.labelWidthMm);
  const height = pt(config.labelHeightMm);

  const contents = splitSheets(guests, config).map((sheet) => sheet.map((guest, i) => labelOps(
    guest,
    pt(page.marginLeftMm) + (i % config.cols) * (width + pt(config.gapXMm)),
    pt(page.pageHeightMm - config.marginTopMm) - Math.floor(i / config.cols) * (height + pt(config.gapYMm)),
    width,
    height,
    config,
  )).join('\n'));

  // Object 1 is the catalog, 2 the page list, 3 the font, then a page and its content.
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${contents.length} /Kids [${contents.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    ...contents.flatMap((stream, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox ${size} /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    ]),
  ];

  // Every character is one byte here, so string lengths are the byte offsets a PDF needs.
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}

export function downloadPdf(guests, category) {
  saveFile(buildPdf(guests, loadLabelConfig()), 'application/pdf', exportName('Label_Tamu', category, 'pdf'));
}
