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

export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function renderLabelSheetsHTML(guests, config) {
  const perSheet = config.cols * config.rows;
  const sheets = chunk(guests, perSheet);
  if (!sheets.length) return '<p class="empty-state">Tidak ada tamu untuk dicetak.</p>';

  return sheets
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
  const jumlah = guest.JumlahTamu > 1 ? ` + ${guest.JumlahTamu - 1}` : '';
  const alamat = guest.Alamat && guest.Alamat.trim() ? guest.Alamat.trim() : DEFAULT_ALAMAT;
  return `
    <div class="label-cell">
      <b>${escapeCell(guest.Nama)}${jumlah}</b>
      <small>${escapeCell(alamat)}</small>
    </div>
  `;
}

function escapeCell(str) {
  return String(str ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}
