// The label .docx, laid out exactly like the Word file the user already prints with
// ("Label Nama Undangan (Label Biasa)"): the same paper, margins, floating text boxes
// and Arial Bold 11. Only the wording in the boxes comes from the app. A .docx is a zip
// of XML files, and the zip writer already ships inside the xlsx package.
import { CFB } from 'xlsx/xlsx.mjs'; // same file Vite picks for 'xlsx', and Node can run it too
import { labelText, splitSheets } from './print.js';
import { wrap } from './pdf.js';
import { exportName, saveFile } from './util.js';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w10="urn:schemas-microsoft-com:office:word"';

// Positions and sizes in points, copied from that file. Do not tidy the numbers.
const LEFT = [2.8, 184.9, 366.45];
const TOP = [-2.25, 92.7, 187.65, 282.6];
const BOX_WIDTH = 178.55;
const BOX_HEIGHT = 91.45;
const TEXT_WIDTH = BOX_WIDTH - 14.4; // Word keeps 0.1" free on both sides of a text box
const SECTION = '<w:sectPr><w:pgSz w:w="12077" w:h="18722" w:code="5"/><w:pgMar w:top="142" w:right="567" w:bottom="567" w:left="567" w:header="709" w:footer="709" w:gutter="0"/><w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr>';

const xml = (str) => String(str)
  .replace(/\s+/g, ' ')
  .replace(/[\u0000-\u001F]/g, '') // control characters make Word reject the file
  .replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const FONT = '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:b/><w:szCs w:val="20"/></w:rPr>';
const paragraph = (text, spaced) => `<w:p><w:pPr>${spaced ? '<w:spacing w:line="288" w:lineRule="auto"/>' : ''}<w:jc w:val="center"/>${FONT}</w:pPr>${text ? `<w:r>${FONT}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>` : ''}</w:p>`;

function boxContent(guest) {
  const { names, rest } = labelText(guest);
  const lines = [...names, ...rest];
  // A long name takes more lines: the blank first line goes, then the extra spacing,
  // so that the last line stays inside the box.
  const height = lines.reduce((sum, line) => sum + wrap(line, 11, TEXT_WIDTH).length, 0);
  const blank = height <= 4 ? paragraph('') : '';
  return blank + lines.map((line, i) => paragraph(line, height <= 5 && i < lines.length - 1)).join('');
}

const SHAPETYPE = '<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>';

function textBox(guest, i, n) {
  const style = `position:absolute;margin-left:${LEFT[i % 3]}pt;margin-top:${TOP[Math.floor(i / 3)]}pt;width:${BOX_WIDTH}pt;height:${BOX_HEIGHT}pt;z-index:${251660000 + n}`;
  return `<w:r><w:pict>${n ? '' : SHAPETYPE}<v:shape id="_x0000_s${1026 + n}" type="#_x0000_t202" style="${style}" stroked="f"><v:textbox><w:txbxContent>${boxContent(guest)}</w:txbxContent></v:textbox></v:shape></w:pict></w:r>`;
}

export function buildDocx(guests) {
  // One paragraph per sheet carries its 12 boxes; every category starts a new one.
  const body = splitSheets(guests, { cols: LEFT.length, rows: TOP.length })
    .map((sheet, page) => `<w:p>${page ? '<w:pPr><w:pageBreakBefore/></w:pPr>' : ''}${sheet.map((guest, i) => textBox(guest, i, page * 12 + i)).join('')}</w:p>`)
    .join('');

  const files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>',
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>',
    // The file's defaults: Calibri 11 and no paragraph spacing, in Word 2007 layout.
    'word/styles.xml': `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Times New Roman"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults></w:styles>`,
    'word/settings.xml': `<w:settings ${NS}><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat/></w:settings>`,
    'word/document.xml': `<w:document ${NS}><w:body>${body}${SECTION}</w:body></w:document>`,
  };

  const zip = CFB.utils.cfb_new();
  const encoder = new TextEncoder();
  for (const [path, content] of Object.entries(files)) {
    CFB.utils.cfb_add(zip, `/${path}`, encoder.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`));
  }
  return new Uint8Array(CFB.write(zip, { fileType: 'zip', type: 'array' }));
}

export function downloadWord(guests, category) {
  saveFile(
    buildDocx(guests),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    exportName('Label_Tamu', category, 'docx'),
  );
}
