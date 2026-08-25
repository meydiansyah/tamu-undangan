import { api } from '../api.js';
import { DEFAULT_LABEL_CONFIG, renderLabelSheetsHTML } from '../print.js';
import { toast, apiErrorMessage, errorCard } from '../util.js';

const FIELDS = [
  ['cols', 'Kolom'],
  ['rows', 'Baris'],
  ['labelWidthMm', 'Lebar label (mm)'],
  ['labelHeightMm', 'Tinggi label (mm)'],
  ['gapXMm', 'Jarak horizontal (mm)'],
  ['gapYMm', 'Jarak vertikal (mm)'],
  ['marginTopMm', 'Margin atas (mm)'],
  ['marginLeftMm', 'Margin kiri (mm)'],
];

export async function renderGenerate(container) {
  container.innerHTML = '<div class="empty-state">Memuat data…</div>';
  let rows;
  try {
    rows = await api().list();
  } catch (err) {
    container.innerHTML = errorCard(apiErrorMessage(err));
    return;
  }
  const unprinted = rows.filter((r) => !r.SudahDicetak);
  let config = { ...DEFAULT_LABEL_CONFIG };

  container.innerHTML = `
    <h2 class="no-print">Cetak Label Undangan</h2>
    <p class="no-print" style="color:var(--ink-soft); margin:6px 0 20px;">
      ${unprinted.length} tamu belum dicetak dari total ${rows.length}. Label yang sudah pernah dicetak tidak akan dicetak ulang di sini.
    </p>

    <form class="label-config no-print" id="config-form">
      ${FIELDS.map(([key, label]) => `
        <div class="field">
          <label for="f-${key}">${label}</label>
          <input id="f-${key}" name="${key}" type="number" step="0.5" value="${config[key]}" />
        </div>
      `).join('')}
    </form>

    <div class="ledger-header__actions no-print" style="margin-bottom:16px;">
      <button class="btn btn--gold" id="print-btn" ${unprinted.length ? '' : 'disabled'}>🖨 Cetak ${unprinted.length} Label & Tandai Selesai</button>
    </div>

    <div class="label-preview-wrap" id="preview"></div>
  `;

  const preview = container.querySelector('#preview');
  const configForm = container.querySelector('#config-form');

  function repaint() {
    preview.innerHTML = renderLabelSheetsHTML(unprinted, config);
  }
  repaint();

  configForm.addEventListener('input', () => {
    const fd = new FormData(configForm);
    for (const [key] of FIELDS) config[key] = Number(fd.get(key)) || config[key];
    repaint();
  });

  container.querySelector('#print-btn')?.addEventListener('click', async () => {
    if (!confirm(`Cetak ${unprinted.length} label dan tandai sebagai sudah dicetak?`)) return;
    window.print();
    try {
      await api().markPrinted(unprinted.map((r) => r.ID));
      toast('Label dicetak, status diperbarui');
      renderGenerate(container);
    } catch (err) {
      toast(apiErrorMessage(err));
    }
  });
}
