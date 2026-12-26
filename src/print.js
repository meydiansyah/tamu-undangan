import { categoryOf } from './util.js';

// ponytail: matches the 3-column x 4-row layout from the user's reference
// template (template.png) — centered, bold name + smaller detail line per
// cell. Exact millimeter sizing is still a tunable placeholder since no
// precise spec was given; print-test on real label paper and adjust the
// numbers below — every dimension that matters for physical alignment lives
// in this one object (and is also editable live on the Generate page).
export const DEFAULT_LABEL_CONFIG = {
  pageWidthMm: 210,
  pageHeightMm: 297,
  cols: 3,
  rows: 4,
  labelWidthMm: 64,
  labelHeightMm: 38,
  gapXMm: 3,
  gapYMm: 3,
  marginTopMm: 12,
  marginLeftMm: 8,
  nameFontPt: 11,
  addressFontPt: 11,
};

// Combo undangan label No. 103, the brand in use: 12 per sheet (3 x 4). Label and sheet
// sizes are the user's own measurements; the gaps and the top offset come from a photo of
// a real print. The printer has no F4 paper, so the sheet goes in the middle of an A4 page.
const LABEL103_CONFIG = {
  ...DEFAULT_LABEL_CONFIG,
  pageWidthMm: 195,
  pageHeightMm: 133,
  labelWidthMm: 63,
  labelHeightMm: 32,
  gapXMm: 1.1,
  gapYMm: 0.7,
  marginTopMm: -0.75, // this printer starts about 2 mm low
  marginLeftMm: 2,
  feed: 'center',
};

export const PRESETS = {
  sheet195x133: { name: 'Combo No. 103 (63 × 32)', config: LABEL103_CONFIG },
  a4: { name: 'A4 biasa', config: DEFAULT_LABEL_CONFIG },
};

// A new key leaves behind the calibration saved for earlier, wrong sizes.
const DEFAULT_PRESET = 'sheet195x133';

const DEFAULT_TEMPAT = 'Tempat';
// Groups and institutions are not addressed with "dan Keluarga".
const GROUP_NAME = /^(bapak|majelis|komisioner|pengurus|perangkat|staf|alumni|kel\w*ga besar)\b|\s(dan|&)\s/i;
const CONFIG_KEY = 'tamu.labelConfig';
const A4 = { width: 210, height: 297 };
const F4 = { width: 213, height: 330 }; // the paper size set in the user's Word file
// Paper the printer is told to use, and where across it the sheet lies (0 left, 1 right).
const FEED_PAPER = { folio: [F4, 0.5], left: [A4, 0], center: [A4, 0.5], right: [A4, 1] };

function readStore() {
  try {
    const stored = JSON.parse(localStorage.getItem(CONFIG_KEY)) || {};
    // Before presets existed the A4 settings were stored flat.
    return stored.configs ? stored : { active: DEFAULT_PRESET, configs: { a4: stored } };
  } catch {
    return { active: DEFAULT_PRESET, configs: {} };
  }
}

// Each paper type keeps its own calibration, so print and Word download stay identical.
export function loadLabelConfig(preset) {
  const store = readStore();
  const key = PRESETS[preset || store.active] ? preset || store.active : DEFAULT_PRESET;
  // feed: how the sheet sits in the printer, see pageLayout.
  return { feed: 'exact', ...PRESETS[key].config, ...store.configs[key], preset: key };
}

export function saveLabelConfig(config) {
  const store = readStore();
  store.active = config.preset || DEFAULT_PRESET;
  store.configs[store.active] = config;
  localStorage.setItem(CONFIG_KEY, JSON.stringify(store));
}

// A label sheet is smaller than the paper sizes many printer drivers offer. Every feed
// but 'exact' prints on a standard page and shifts the labels to where the sheet lies.
export function pageLayout(config) {
  const [paper, position] = FEED_PAPER[config.feed] || [];
  if (!paper) return { pageWidthMm: config.pageWidthMm, pageHeightMm: config.pageHeightMm, marginLeftMm: config.marginLeftMm };
  const offset = Math.max(0, paper.width - config.pageWidthMm) * position;
  return { pageWidthMm: paper.width, pageHeightMm: paper.height, marginLeftMm: config.marginLeftMm + offset };
}

// The arrows may push past the sheet's own margin, down to the edge of the paper the
// printer is told to use: some printers lay the sheet further left than expected.
export function nudge(config, key, delta) {
  // Upwards there is no paper edge to measure from, so 5 mm is simply enough.
  const offset = key === 'marginLeftMm' ? pageLayout(config).marginLeftMm - config.marginLeftMm : 5;
  config[key] = Math.max(0 - offset, config[key] + delta); // "0 -" avoids -0
}

// Puts the block of labels in the middle of the sheet.
export function centerLabels(config) {
  const half = (page, size, count, gap) => Math.max(0, Math.round((page - count * size - (count - 1) * gap) * 5) / 10);
  config.marginLeftMm = half(config.pageWidthMm, config.labelWidthMm, config.cols, config.gapXMm);
  config.marginTopMm = half(config.pageHeightMm, config.labelHeightMm, config.rows, config.gapYMm);
}

// Sheet cells can come back as numbers, hence String().
export function labelText(guest) {
  // Many names were typed with "& Keluarga" already; it gets its own line below.
  const name = String(guest.Nama ?? '').trim().replace(/\s*(&|\bdan)\s*kel\w*ga$/i, '');
  // "di-" is its own line, so a "-Di " typed into the address is dropped.
  const typed = String(guest.Alamat ?? '').trim().replace(/^[-\s]*(di\b[-\s]*)?/i, '');
  const place = typed ? typed[0].toUpperCase() + typed.slice(1) : DEFAULT_TEMPAT;
  return {
    names: /^majelis\b/i.test(name) ? ['Bapak /Ibu', name] : [name],
    rest: [...(GROUP_NAME.test(name) ? [] : ['dan Keluarga']), 'di-', place],
  };
}

// Orientation is just which page side is wider, so no extra setting is stored.
// A landscape A4 has room for one more column.
export function setOrientation(config, landscape) {
  const [short, long] = [config.pageWidthMm, config.pageHeightMm].sort((a, b) => a - b);
  config.pageWidthMm = landscape ? long : short;
  config.pageHeightMm = landscape ? short : long;
  config.cols = landscape ? 4 : 3;
}

// Says which way the labels spill off the page, or '' when they fit.
export function fitProblem(c) {
  const width = c.marginLeftMm + c.cols * c.labelWidthMm + (c.cols - 1) * c.gapXMm;
  const height = c.marginTopMm + c.rows * c.labelHeightMm + (c.rows - 1) * c.gapYMm;
  const over = [];
  if (width > c.pageWidthMm) over.push(`lebar ${Math.ceil(width - c.pageWidthMm)} mm`);
  if (height > c.pageHeightMm) over.push(`tinggi ${Math.ceil(height - c.pageHeightMm)} mm`);
  return over.length
    ? `Label melewati tepi kertas (${over.join(', ')}). Kurangi kolom, baris, ukuran, atau jarak.`
    : '';
}

export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// The guests on each sheet. Every category starts on a new one, so sheets never mix them.
export function splitSheets(guests, config) {
  const groups = new Map();
  for (const guest of guests) {
    const category = categoryOf(guest);
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(guest);
  }
  return [...groups.values()].flatMap((group) => chunk(group, config.cols * config.rows));
}

export function renderLabelSheetsHTML(guests, config) {
  const sheets = splitSheets(guests, config);
  if (!sheets.length) return '<p class="empty-state">Tidak ada tamu untuk dicetak.</p>';

  // Without @page the print dialog stays on its own default orientation. The preview
  // shows the sheet itself; only the printout is moved to where the printer expects it.
  const page = pageLayout(config);
  const pageRule = `<style>
    @page { size: ${page.pageWidthMm}mm ${page.pageHeightMm}mm; margin: 0; }
    @media print { .label-sheet { width: ${page.pageWidthMm}mm !important; padding-left: ${page.marginLeftMm}mm !important; position: relative; top: ${Math.min(0, config.marginTopMm)}mm; clip-path: inset(${Math.max(0, -config.marginTopMm)}mm 0 0 0); } }
  </style>`;

  return pageRule + sheets
    .map((sheetGuests) => `
      <div class="label-sheet" style="
        width:${config.pageWidthMm}mm;
        min-height:${config.pageHeightMm}mm;
        grid-template-columns: repeat(${config.cols}, ${config.labelWidthMm}mm);
        grid-auto-rows: ${config.labelHeightMm}mm;
        gap: ${config.gapYMm}mm ${config.gapXMm}mm;
        padding: ${Math.max(0, config.marginTopMm)}mm 0 0 ${Math.max(0, config.marginLeftMm)}mm;
        --name-size: ${config.nameFontPt}pt;
        --address-size: ${config.addressFontPt}pt;
      ">
        ${sheetGuests.map(labelCellHTML).join('')}
      </div>
    `)
    .join('');
}

function labelCellHTML(guest) {
  const { names, rest } = labelText(guest);
  return `
    <div class="label-cell">
      ${names.map((line) => `<b>${escapeCell(line)}</b>`).join('')}
      ${rest.map((line) => `<span>${escapeCell(line)}</span>`).join('')}
    </div>
  `;
}

function escapeCell(str) {
  return String(str ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}
