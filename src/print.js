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
};

const DEFAULT_ALAMAT = '-Di Tempat';
const CONFIG_KEY = 'tamu.labelConfig';

// Sizes tuned on the print page are kept, so print and Word download stay identical.
export function loadLabelConfig() {
  try {
    return { ...DEFAULT_LABEL_CONFIG, ...JSON.parse(localStorage.getItem(CONFIG_KEY)) };
  } catch {
    return { ...DEFAULT_LABEL_CONFIG };
  }
}

export function saveLabelConfig(config) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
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

export function renderLabelSheetsHTML(guests, config) {
  const perSheet = config.cols * config.rows;
  const sheets = chunk(guests, perSheet);
  if (!sheets.length) return '<p class="empty-state">Tidak ada tamu untuk dicetak.</p>';

  // Without @page the print dialog stays on its own default orientation.
  const pageRule = `<style>@page { size: ${config.pageWidthMm}mm ${config.pageHeightMm}mm; margin: 0; }</style>`;

  return pageRule + sheets
    .map((sheetGuests) => `
      <div class="label-sheet" style="
        width:${config.pageWidthMm}mm;
        min-height:${config.pageHeightMm}mm;
        grid-template-columns: repeat(${config.cols}, ${config.labelWidthMm}mm);
        grid-auto-rows: ${config.labelHeightMm}mm;
        gap: ${config.gapYMm}mm ${config.gapXMm}mm;
        padding: ${config.marginTopMm}mm 0 0 ${config.marginLeftMm}mm;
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
