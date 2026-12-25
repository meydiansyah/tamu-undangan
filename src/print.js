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
  nameFontPt: 10.5,
  addressFontPt: 9,
};

// Combo undangan label No. 103, the brand in use: 12 per landscape sheet (3 x 4). The
// label size, 63 x 23.2 mm, is the user's own measurement. The row pitch (height + gapY)
// stays at 33.8 mm, corrected against a photo of a test print: change the two together.
const COMBO103_CONFIG = {
  ...DEFAULT_LABEL_CONFIG,
  pageWidthMm: 200,
  pageHeightMm: 137,
  cols: 3,
  rows: 4,
  labelWidthMm: 63,
  labelHeightMm: 23.2,
  gapXMm: 1,
  gapYMm: 10.6,
  marginTopMm: 2,
  marginLeftMm: 2,
};

export const PRESETS = {
  combo103: { name: 'Combo No. 103 (63 × 23,2)', config: COMBO103_CONFIG },
  a4: { name: 'A4 biasa', config: DEFAULT_LABEL_CONFIG },
};

const DEFAULT_PRESET = 'combo103';

const DEFAULT_ALAMAT = '-Di Tempat';
const CONFIG_KEY = 'tamu.labelConfig';
const A4 = { width: 210, height: 297 };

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

// A label sheet is smaller than A4, and many printer drivers cannot be told its exact
// size. 'left', 'center' and 'right' print on an A4 page instead and shift the labels
// to where the sheet lies in the tray.
export function pageLayout(config) {
  const spare = Math.max(0, A4.width - config.pageWidthMm);
  const offset = { left: 0, center: spare / 2, right: spare }[config.feed];
  return offset === undefined
    ? { pageWidthMm: config.pageWidthMm, pageHeightMm: config.pageHeightMm, marginLeftMm: config.marginLeftMm }
    : { pageWidthMm: A4.width, pageHeightMm: A4.height, marginLeftMm: config.marginLeftMm + offset };
}

// Puts the block of labels in the middle of the sheet.
export function centerLabels(config) {
  const half = (page, size, count, gap) => Math.max(0, Math.round((page - count * size - (count - 1) * gap) * 5) / 10);
  config.marginLeftMm = half(config.pageWidthMm, config.labelWidthMm, config.cols, config.gapXMm);
  config.marginTopMm = half(config.pageHeightMm, config.labelHeightMm, config.rows, config.gapYMm);
}

// Sheet cells can come back as numbers, hence String().
export function labelText(guest) {
  const jumlah = guest.JumlahTamu > 1 ? ` + ${guest.JumlahTamu - 1}` : '';
  return {
    name: `${guest.Nama ?? ''}${jumlah}`,
    address: String(guest.Alamat ?? '').trim() || DEFAULT_ALAMAT,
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
    @media print { .label-sheet { width: ${page.pageWidthMm}mm !important; padding-left: ${page.marginLeftMm}mm !important; } }
  </style>`;

  return pageRule + sheets
    .map((sheetGuests) => `
      <div class="label-sheet" style="
        width:${config.pageWidthMm}mm;
        min-height:${config.pageHeightMm}mm;
        grid-template-columns: repeat(${config.cols}, ${config.labelWidthMm}mm);
        grid-auto-rows: ${config.labelHeightMm}mm;
        gap: ${config.gapYMm}mm ${config.gapXMm}mm;
        padding: ${config.marginTopMm}mm 0 0 ${config.marginLeftMm}mm;
        --name-size: ${config.nameFontPt}pt;
        --address-size: ${config.addressFontPt}pt;
      ">
        ${sheetGuests.map(labelCellHTML).join('')}
      </div>
    `)
    .join('');
}

function labelCellHTML(guest) {
  const { name, address } = labelText(guest);
  return `
    <div class="label-cell">
      <b>${escapeCell(name)}</b>
      <small>${escapeCell(address)}</small>
    </div>
  `;
}

function escapeCell(str) {
  return String(str ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}
