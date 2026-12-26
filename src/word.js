// Real .docx with the same geometry as the print sheet (src/print.js). A .docx is
// a zip of XML files, and the zip writer already ships inside the xlsx package.
import { CFB } from 'xlsx/xlsx.mjs'; // same file Vite picks for 'xlsx', and Node can run it too
import {
  chunk, labelText, loadLabelConfig, pageLayout, splitSheets,
} from './print.js';
import { exportName } from './util.js';

const twips = (mm) => Math.round((mm * 1440) / 25.4);
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const CELL_PAD = twips(2.6); // .label-cell has 10px side padding

const xml = (str) => String(str)
  .replace(/\s+/g, ' ')
  .replace(/[\u0000-\u001F]/g, '') // control characters make Word reject the file
  .replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// Word measures type in half points. 288 is 1.2 line spacing.
const paragraph = (text, fontPt) => `<w:p><w:pPr><w:spacing w:line="288" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="${Math.round(fontPt * 2)}"/></w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;

const EMPTY = '<w:p><w:pPr><w:spacing w:line="20" w:lineRule="exact"/></w:pPr></w:p>';

function cell(width, guest, isGap, config) {
  const margins = isGap ? '<w:tcMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar>' : '';
  let content = EMPTY;
  if (guest) {
    const { names, rest } = labelText(guest);
    content = [
      ...names.map((line) => paragraph(line, config.nameFontPt)),
      ...rest.map((line) => paragraph(line, config.addressFontPt)),
    ].join('');
  }
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${margins}<w:vAlign w:val="center"/></w:tcPr>${content}</w:tc>`;
}

const row = (height, cells) => `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${height}" w:hRule="exact"/></w:trPr>${cells}</w:tr>`;

// Gaps between labels are real narrow columns and short rows.
function sheetTable(guests, config) {
  const labelW = twips(config.labelWidthMm);
  const gapW = twips(config.gapXMm);
  const widths = [];
  for (let c = 0; c < config.cols; c++) {
    if (c) widths.push(gapW);
    widths.push(labelW);
  }

  const rows = chunk(guests, config.cols).map((line) => row(
    twips(config.labelHeightMm),
    widths.map((w, i) => (i % 2 ? cell(w, null, true) : cell(w, line[i / 2], false, config))).join(''),
  ));
  const gapRow = row(twips(config.gapYMm), widths.map((w) => cell(w, null, true)).join(''));

  return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblInd w:w="0" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${CELL_PAD}" w:type="dxa"/><w:right w:w="${CELL_PAD}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join(gapRow)}</w:tbl>`;
}

export function buildDocx(guests, config) {
  const page = pageLayout(config);
  const orient = page.pageWidthMm > page.pageHeightMm ? ' w:orient="landscape"' : '';
  const section = `<w:sectPr><w:pgSz w:w="${twips(page.pageWidthMm)}" w:h="${twips(page.pageHeightMm)}"${orient}/><w:pgMar w:top="${twips(config.marginTopMm)}" w:right="0" w:bottom="0" w:left="${twips(page.marginLeftMm)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
  const tail = (sectPr) => `<w:p><w:pPr><w:spacing w:line="20" w:lineRule="exact"/>${sectPr}</w:pPr></w:p>`;

  // One section per sheet: each starts on a new page without a stray blank line.
  const sheets = splitSheets(guests, config);
  const body = sheets
    .map((list, i) => sheetTable(list, config) + tail(i < sheets.length - 1 ? section : ''))
    .join('');

  const files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>',
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>',
    'word/styles.xml': `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="000000"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>`,
    'word/settings.xml': `<w:settings ${NS}><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    'word/document.xml': `<w:document ${NS}><w:body>${body}${section}</w:body></w:document>`,
  };

  const zip = CFB.utils.cfb_new();
  const encoder = new TextEncoder();
  for (const [path, content] of Object.entries(files)) {
    CFB.utils.cfb_add(zip, `/${path}`, encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`));
  }
  return new Uint8Array(CFB.write(zip, { fileType: 'zip', type: 'array' }));
}

export function downloadWord(guests, category) {
  const blob = new Blob([buildDocx(guests, loadLabelConfig())], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = exportName('Label_Tamu', category, 'docx');
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
